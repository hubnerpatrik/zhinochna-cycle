import { LocalStorageAdapter } from "./local-storage-adapter.js";
import { isPlainObject, normalizeApplicationData } from "../data-validation.js";
import { mergeAccountStates, sameData } from "./state-merge.js";
import { repairForSync } from "./state-repair.js";

const REQUEST_TIMEOUT_MS = 20_000;
const SAVE_DEBOUNCE_MS = 600;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const HTTP_PAYLOAD_TOO_LARGE = 413;
// A write refused because another device saved first is merged and retried this many times.
const MAX_CONFLICT_MERGES = 3;
const ACCOUNT_CHANGED = "ACCOUNT_CHANGED";
/** Fired on `window` (by bootstrap.js) when refused temperatures were moved into day notes. */
export const DATA_REPAIRED_EVENT = "cycle:data-repaired";
export const DATA_REPAIRED_MESSAGE = "Temperatures outside 36–43 °C could not be saved to your account, so they were moved into that day's note.";

const createBlankState = () => normalizeApplicationData({ profile: { setupCompleted: false }, maps: {}, activeMapId: null }, { strict: true });
const cloneJsonData = value => JSON.parse(JSON.stringify(value));
// The last synced state, kept beside unsynced edits as the base of a merge. It counts only while
// `baseVersion` is the envelope's version (an older app version leaves both behind unchanged).
const withBase = (envelope, base, version) => {
  const { base: previous, baseVersion, ...rest } = envelope;
  void previous; void baseVersion;
  return base ? { ...rest, base, baseVersion: version } : rest;
};
const syncedBase = envelope => (envelope.base && envelope.baseVersion === envelope.version ? envelope.base : null);

// The account a JWT was issued for (its `sub`), or null when the token cannot be read.
function tokenSubject(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload?.sub === "string" && payload.sub ? payload.sub : null;
  } catch { return null; }
}

// Every request is bound to the account of the first token. If another tab has since signed
// in to a different account, the shared session cookie yields that account's token: nothing
// is sent with it, so one account's queued edits can never land in another account.
export function createCloudTransport(auth, fetcher = fetch, { onAccountChanged = () => {} } = {}) {
  let boundSubject = null;
  return async (method, body) => {
    const token = await auth.token();
    const subject = tokenSubject(token);
    if (subject) {
      boundSubject ??= subject;
      if (subject !== boundSubject) {
        onAccountChanged();
        throw Object.assign(new Error("The signed-in account changed"), { code: ACCOUNT_CHANGED });
      }
    }
    const response = await fetcher("/api/state", {
      // Protected previews also need the hosting provider's same-origin cookie.
      // The API still authenticates the account exclusively through the JWT.
      method, cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw Object.assign(new Error("Cloud request failed"), { status: response.status });
    const result = await response.json();
    if (!Number.isSafeInteger(result.version) || result.version < 0) throw new Error("Invalid cloud response");
    return result;
  };
}

// One atomic local envelope contains both the latest data and an unacknowledged
// request. Reload/retry reuses its mutation ID, including after a lost response.
export class CloudStorageAdapter {
  constructor({ userId, storage = globalThis.localStorage, request, onStatus = () => {},
    schedule = (callback, delay) => globalThis.setTimeout(callback, delay) }) {
    this.storage = storage;
    this.key = `cycle-account:${encodeURIComponent(userId)}:cloud-v1`;
    this.legacy = new LocalStorageAdapter(storage, `cycle-account:${encodeURIComponent(userId)}:`);
    this.request = request;
    this.onStatus = onStatus;
    this.schedule = schedule;
    this.recoveryKey = `${this.key}:recovery`;
    this.repaired = 0;
    this.removeLegacyRecoveryCopies();
    this.raw = storage.getItem(this.key);
    this.envelope = this.raw ? this.readEnvelope(this.raw) : null;
    this.stopped = false;
    this.blocked = false;
    this.running = null;
  }

  // A cached envelope that no longer validates must never keep the account
  // from opening: keep the original as the recovery copy, salvage what still
  // validates as an unsynced edit, or fall back to the cloud version.
  readEnvelope(raw) {
    let envelope = null;
    try { envelope = JSON.parse(raw); } catch { /* Unreadable cache. */ }
    if (!isPlainObject(envelope) || !Number.isSafeInteger(envelope.version) || envelope.version < 0) {
      this.retainRecoveryCopy(raw);
      return null;
    }
    try {
      normalizeApplicationData(envelope.data, { strict: true });
      return envelope;
    } catch {
      this.retainRecoveryCopy(raw);
      try {
        const salvage = value => repairForSync(value).data;
        const { data, moved } = repairForSync(envelope.data);
        this.repaired += moved;
        // A write already sent keeps its mutation ID: if the cloud applied it before the answer
        // was lost, the replay is acknowledged instead of being refused as a conflict.
        const optional = read => { try { return read(); } catch { return null; } };
        const sent = envelope.pending;
        const pending = isPlainObject(sent) && sent.version === envelope.version && typeof sent.mutationId === "string"
          ? optional(() => ({ version: sent.version, mutationId: sent.mutationId, data: salvage(sent.data) })) : null;
        const base = syncedBase(envelope) && optional(() => salvage(envelope.base));
        return withBase({ version: envelope.version, dirty: true, pending, data }, base, envelope.version);
      } catch { return null; }
    }
  }

  // Older versions kept one recovery copy per conflict under random keys; each
  // can be as large as the account state, so they could fill browser storage.
  removeLegacyRecoveryCopies() {
    const legacyPrefix = `${this.recoveryKey}:`;
    const legacyKeys = [];
    for (let index = 0; index < (this.storage.length ?? 0); index++) {
      const key = this.storage.key(index);
      if (key?.startsWith(legacyPrefix)) legacyKeys.push(key);
    }
    legacyKeys.forEach(key => this.storage.removeItem(key));
  }

  // Only the latest recovery copy is kept.
  retainRecoveryCopy(raw) {
    this.removeLegacyRecoveryCopies();
    try { this.storage.setItem(this.recoveryKey, raw); }
    catch { /* The user is offered a backup download before data is replaced. */ }
  }

  status(value) { this.statusValue = value; this.onStatus(value); }

  /**
   * `listener(count)` hears how many temperatures were moved into day notes so that the account
   * could sync again (state-repair.js); a repair made before the listener came is told at once.
   */
  setRepairListener(listener) {
    this.onRepaired = listener;
    this.reportRepairs();
  }

  reportRepairs() {
    if (!this.repaired || !this.onRepaired) return;
    const count = this.repaired;
    this.repaired = 0;
    this.onRepaired(count);
  }

  // Data the cloud would refuse (and so block every later upload) is repaired before it is sent.
  // The original stays under the recovery key; moved temperatures are reported to the user.
  repairBeforeUpload() {
    const pending = this.envelope.pending;
    const valid = value => { try { normalizeApplicationData(value, { strict: true }); return true; } catch { return false; } };
    if (valid(this.envelope.data) && (!pending || valid(pending.data))) return;
    let repair;
    try { repair = repairForSync(this.envelope.data); } catch { return; /* The cloud's answer reports it. */ }
    this.retainRecoveryCopy(this.raw);
    // A request the cloud would refuse never reached it, so it is simply replaced; a valid one
    // keeps its mutation ID (its answer may only have been lost).
    this.commit({ ...this.envelope, data: repair.data, pending: pending && valid(pending.data) ? pending : null, dirty: true });
    this.announce(repair.data);
    this.repaired += repair.moved;
    this.reportRepairs();
  }

  /** `listener(data)` runs whenever cloud data replaces or merges into this device's state. */
  setExternalDataListener(listener) { this.onExternalData = listener; }

  announce(data) { this.onExternalData?.(cloneJsonData(data)); }

  // A request made with another account's session: stop without touching the queued edits,
  // which stay on this device for this account (the page then restarts for the new account).
  isAccountChange(error) {
    if (error?.code !== ACCOUNT_CHANGED) return false;
    this.stop();
    return true;
  }

  commit(envelope) {
    if (this.storage.getItem(this.key) !== this.raw) {
      this.blocked = true;
      this.status("local-conflict");
      throw new Error("Maps changed in another tab. Reload before editing.");
    }
    const raw = JSON.stringify(envelope);
    this.storage.setItem(this.key, raw);
    this.raw = raw;
    this.envelope = envelope;
  }

  async initialize() {
    this.status("loading");
    if (!this.envelope) {
      const profile = this.legacy.read("profile");
      const maps = this.legacy.read("maps");
      if (profile || maps) {
        this.commit({ version: 0, dirty: true, pending: null, data: normalizeApplicationData({
          profile: profile ? JSON.parse(profile) : { setupCompleted: false },
          maps: maps ? JSON.parse(maps) : {}, activeMapId: this.legacy.read("activeMapId"),
        }, { strict: true }) });
      }
    }
    try {
      const remote = await this.request("GET");
      if (this.envelope?.dirty || this.envelope?.pending) await this.flush();
      else {
        if (this.envelope && remote.version < this.envelope.version) { this.blocked = true; this.status("conflict"); return; }
        this.commit({ version: remote.version, dirty: false, pending: null,
          data: remote.data ? normalizeApplicationData(remote.data, { strict: true }) : createBlankState() });
        this.status("saved");
      }
    } catch (error) {
      if (this.isAccountChange(error)) return;
      if (!this.envelope) throw error;
      if (!this.blocked) this.status("error");
    }
  }

  read(key) {
    if (key === "activeMapId") return this.envelope.data.activeMapId;
    if (["profile", "maps"].includes(key)) return JSON.stringify(this.envelope.data[key]);
    return null;
  }

  remove() { /* Legacy migration keys are never used by this adapter. */ }

  saveState(data) {
    if (this.stopped || this.blocked) throw new Error("Reload cloud data before editing.");
    // The first unsynced edit keeps the synced state as the base of a later merge.
    const base = this.hasPending() ? syncedBase(this.envelope) : this.envelope.data;
    this.commit(withBase({ ...this.envelope, data: cloneJsonData(data), dirty: true }, base, this.envelope.version));
    this.status("pending");
    clearTimeout(this.timer);
    this.timer = this.schedule(() => { void this.flush(); }, SAVE_DEBOUNCE_MS);
  }

  clear() { this.saveState(createBlankState()); }
  hasPending() { return Boolean(this.envelope?.dirty || this.envelope?.pending); }
  snapshot() { return cloneJsonData(this.envelope.data); }

  flush() {
    if (this.running) return this.running;
    this.running = this.drain().finally(() => { this.running = null; });
    return this.running;
  }

  async drain() {
    let merges = 0;
    try {
      while (!this.stopped && !this.blocked && this.hasPending()) {
        this.repairBeforeUpload();
        if (!this.envelope.pending) {
          this.commit({ ...this.envelope, pending: {
            version: this.envelope.version, mutationId: crypto.randomUUID(), data: cloneJsonData(this.envelope.data),
          } });
        }
        const sent = this.envelope.pending;
        this.status("saving");
        let acknowledgement;
        try { acknowledgement = await this.request("PUT", sent); }
        catch (error) {
          if (error.status !== HTTP_CONFLICT || merges >= MAX_CONFLICT_MERGES) throw error;
          merges++;
          await this.mergeWithCloud();
          continue;
        }
        if (this.stopped) return;
        if (acknowledgement.mutationId !== sent.mutationId || acknowledgement.version !== sent.version + 1) throw new Error("Invalid acknowledgement");
        const dirty = JSON.stringify(this.envelope.data) !== JSON.stringify(sent.data);
        this.commit(withBase({ ...this.envelope, version: acknowledgement.version, pending: null, dirty },
          dirty ? sent.data : null, acknowledgement.version));
      }
      if (!this.stopped && !this.blocked) this.status("saved");
    } catch (error) {
      if (this.isAccountChange(error)) return;
      if (error.status === HTTP_CONFLICT || error.code === "MERGE_FAILED") { this.blocked = true; this.status("conflict"); }
      else if (!this.stopped && !this.blocked) {
        const rejected = error.status === HTTP_PAYLOAD_TOO_LARGE || error.status === HTTP_BAD_REQUEST;
        if (rejected) {
          // A rejected request was not committed. Let a later edit replace it;
          // ambiguous network failures must retain the original ID.
          try { this.commit({ ...this.envelope, pending: null, dirty: true }); }
          catch { if (!this.blocked) this.status("error"); return; }
        }
        this.status(error.status === HTTP_PAYLOAD_TOO_LARGE ? "too-large"
          : error.status === HTTP_BAD_REQUEST ? "invalid" : "error");
      }
    }
  }

  // Another device saved first. Merge this device's edits (since the last synced base) with
  // the cloud's version, day by day, and queue the result on top of the cloud's version.
  async mergeWithCloud() {
    const remote = await this.request("GET");
    if (this.stopped || this.blocked) return;
    // A cloud older than this device's last sync was reset or restored: merging would read
    // everything missing there as deleted, so this stays a conflict for the user to resolve.
    if (remote.version < this.envelope.version) throw Object.assign(new Error("Cloud went back"), { code: "MERGE_FAILED" });
    let theirs; let merged;
    try {
      theirs = remote.data ? normalizeApplicationData(remote.data, { strict: true }) : createBlankState();
      merged = normalizeApplicationData(mergeAccountStates(syncedBase(this.envelope), this.envelope.data, theirs), { strict: true });
    } catch { throw Object.assign(new Error("Cloud data could not be merged"), { code: "MERGE_FAILED" }); }
    const dirty = !sameData(merged, theirs);
    this.commit(withBase({ version: remote.version, dirty, pending: null, data: merged }, dirty ? theirs : null, remote.version));
    this.announce(merged);
  }

  async check() {
    if (this.stopped || this.blocked || this.running) return;
    if (this.hasPending()) { await this.flush(); return; }
    const checkedRaw = this.raw;
    const checkedVersion = this.envelope.version;
    try {
      const remote = await this.request("GET");
      // This tab saved while the request was in flight, so the response may be stale.
      if (this.stopped || this.blocked || this.hasPending() || this.running || this.raw !== checkedRaw) return;
      if (this.storage.getItem(this.key) !== checkedRaw) { this.blocked = true; this.status("local-conflict"); }
      else if (remote.version > checkedVersion) this.adoptCloud(remote);
      else if (remote.version !== checkedVersion) { this.blocked = true; this.status("conflict"); }
      else this.status("saved");
    } catch (error) {
      if (this.isAccountChange(error)) return;
      if (!this.stopped && !this.blocked) this.status("error");
    }
  }

  // Nothing here is waiting to sync, so another device's newer version simply replaces it.
  adoptCloud(remote) {
    let data;
    try { data = remote.data ? normalizeApplicationData(remote.data, { strict: true }) : createBlankState(); }
    catch { this.blocked = true; this.status("conflict"); return; }
    this.commit({ version: remote.version, dirty: false, pending: null, data });
    this.announce(data);
    this.status("saved");
  }

  async loadCloud() {
    if (this.running) await this.running;
    // A second tab may have queued newer local changes. Reload it without erasing them.
    if (this.storage.getItem(this.key) !== this.raw) return;
    const remote = await this.request("GET");
    // Retain a recovery copy before the explicit switch to the cloud version.
    this.retainRecoveryCopy(this.raw);
    this.commit({ version: remote.version, dirty: false, pending: null,
      data: remote.data ? normalizeApplicationData(remote.data, { strict: true }) : createBlankState() });
  }

  stop() { this.stopped = true; clearTimeout(this.timer); }
}
