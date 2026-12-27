import test from "node:test";
import assert from "node:assert/strict";
import { CloudStorageAdapter, createCloudTransport } from "../storage/cloud-storage-adapter.js";
import { MemoryStorage } from "./setup.js";
import { normalizeStateInput } from "../server/state-input.js";

const clone = value => JSON.parse(JSON.stringify(value));
const state = name => ({ profile: { name, setupCompleted: true }, maps: {}, activeMapId: null });
function server() {
  let remote = { version: 0, mutationId: null, data: null };
  return { request: async (method, body) => {
    if (method === "GET") return clone(remote);
    if (body.mutationId === remote.mutationId) return { version: remote.version, mutationId: remote.mutationId };
    if (body.version !== remote.version) throw Object.assign(new Error("Conflict"), { status: 409 });
    remote = { version: body.version + 1, mutationId: body.mutationId, data: clone(body.data) };
    return { version: remote.version, mutationId: remote.mutationId };
  } };
}
const adapter = (remote, storage = new MemoryStorage(), extra = {}) => new CloudStorageAdapter({
  userId: "account-a", storage, request: remote.request, schedule: () => 0, ...extra,
});

test("a saved profile and maps load on a second device", async () => {
  const remote = server(); const first = adapter(remote); await first.initialize();
  first.saveState(state("First device")); await first.flush();
  assert.equal(first.statusValue, "saved");
  const second = adapter(remote); await second.initialize();
  assert.equal(JSON.parse(second.read("profile")).name, "First device");
  assert.equal(second.hasPending(), false);
});

test("default scheduling preserves the browser timer receiver after a durable save", async () => {
  const originalTimer = globalThis.setTimeout;
  let scheduled;
  globalThis.setTimeout = function (callback, delay) {
    assert.equal(this, globalThis, "Window.setTimeout rejects a storage adapter as its receiver");
    assert.equal(delay, 600);
    scheduled = callback;
    return 0;
  };
  try {
    const remote = server();
    const client = adapter(remote, undefined, { schedule: undefined });
    await client.initialize();
    assert.doesNotThrow(() => client.saveState(state("Scheduled save")));
    assert.equal(client.statusValue, "pending");
    assert.equal(typeof scheduled, "function");
    scheduled();
    await client.flush();
    assert.equal(client.statusValue, "saved");
    assert.equal((await remote.request("GET")).data.profile.name, "Scheduled save");
  } finally { globalThis.setTimeout = originalTimer; }
});

test("lost acknowledgement and reload replay the same write without losing newer edits", async () => {
  const remote = server(); const storage = new MemoryStorage(); let loseResponse = true;
  const first = adapter(remote, storage, { request: async (method, body) => {
    const result = await remote.request(method, body);
    if (method === "PUT" && loseResponse) { loseResponse = false; throw new Error("Offline"); }
    return result;
  } });
  await first.initialize(); first.saveState(state("Original")); await first.flush();
  assert.equal(first.statusValue, "error");
  first.saveState(state("Newer edit")); first.stop();
  const reloaded = adapter(remote, storage); await reloaded.initialize();
  assert.equal(reloaded.hasPending(), false);
  const result = await remote.request("GET");
  assert.equal(result.version, 2); assert.equal(result.data.profile.name, "Newer edit");
});

test("a save during an in-flight write queues the newer state", async () => {
  const remote = server(); let release; let started;
  const ready = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  let firstWrite = true;
  const client = adapter(remote, undefined, { request: async (method, body) => {
    if (method === "PUT" && firstWrite) { firstWrite = false; started(); await gate; }
    return remote.request(method, body);
  } });
  await client.initialize(); client.saveState(state("First")); const saving = client.flush();
  await ready; client.saveState(state("Second")); release(); await saving;
  assert.equal((await remote.request("GET")).data.profile.name, "Second");
  assert.equal(client.hasPending(), false);
});

const withDays = (name, days) => ({
  profile: { name, setupCompleted: true },
  maps: { m: { id: "m", name: "Map", entries: Object.fromEntries(days.map(day => [day, { temp: 36.5 }])) } },
  activeMapId: "m",
});

test("a stale device merges its days with the cloud instead of overwriting or blocking", async () => {
  const remote = server(); const first = adapter(remote); const second = adapter(remote);
  const seen = [];
  second.setExternalDataListener(data => seen.push(data));
  await first.initialize(); await second.initialize();
  first.saveState(withDays("Ann", ["2026-12-01"])); await first.flush();
  second.saveState(withDays("Ann", ["2026-12-02"]));
  await second.flush();
  assert.equal(second.statusValue, "saved");
  assert.equal(second.blocked, false);
  const cloud = await remote.request("GET");
  assert.deepEqual(Object.keys(cloud.data.maps.m.entries).sort(), ["2026-12-01", "2026-12-02"]);
  assert.deepEqual(Object.keys(second.snapshot().maps.m.entries).sort(), ["2026-12-01", "2026-12-02"]);
  assert.equal(seen.length, 1, "the app is told about the merged data");
  assert.deepEqual(Object.keys(seen[0].maps.m.entries).sort(), ["2026-12-01", "2026-12-02"]);
});

test("a day deleted here while another device added one is merged from the last synced base", async () => {
  const remote = server(); const first = adapter(remote); const second = adapter(remote);
  await first.initialize(); first.saveState(withDays("Ann", ["2026-12-01", "2026-12-02"])); await first.flush();
  await second.initialize();
  first.saveState(withDays("Ann", ["2026-12-01", "2026-12-02", "2026-12-03"])); await first.flush();
  second.saveState(withDays("Ann", ["2026-12-01"])); await second.flush();
  assert.deepEqual(Object.keys((await remote.request("GET")).data.maps.m.entries).sort(), ["2026-12-01", "2026-12-03"]);
});

test("the synced base survives a reload while edits wait", async () => {
  const remote = server(); const storage = new MemoryStorage(); const first = adapter(remote);
  await first.initialize(); first.saveState(withDays("Ann", ["2026-12-01", "2026-12-02"])); await first.flush();
  const offline = adapter(remote, storage, { request: async (method, body) => {
    if (method === "PUT") throw new Error("Offline");
    return remote.request(method, body);
  } });
  await offline.initialize(); offline.saveState(withDays("Ann", ["2026-12-02"])); await offline.flush();
  assert.equal(offline.statusValue, "error"); offline.stop();
  first.saveState(withDays("Ann", ["2026-12-01", "2026-12-02", "2026-12-04"])); await first.flush();
  const reloaded = adapter(remote, storage); await reloaded.initialize();
  assert.equal(reloaded.statusValue, "saved");
  assert.deepEqual(Object.keys((await remote.request("GET")).data.maps.m.entries).sort(), ["2026-12-02", "2026-12-04"]);
});

test("a device that keeps losing the race ends in the conflict state", async () => {
  const remote = server(); let puts = 0;
  const client = adapter(remote, undefined, { request: async (method, body) => {
    if (method === "PUT") { puts++; throw Object.assign(new Error("Conflict"), { status: 409 }); }
    return remote.request(method, body);
  } });
  await client.initialize(); client.saveState(state("Never")); await client.flush();
  assert.equal(client.statusValue, "conflict");
  assert.equal(client.blocked, true);
  assert.ok(puts <= 4);
});

test("loading the cloud version retains the local copy for recovery", async () => {
  const remote = server(); const first = adapter(remote); const storage = new MemoryStorage(); const second = adapter(remote, storage);
  await first.initialize(); await second.initialize();
  first.saveState(state("Cloud winner")); await first.flush();
  second.saveState(state("Local draft"));
  await second.loadCloud();
  assert.equal(second.snapshot().profile.name, "Cloud winner");
  assert.equal(JSON.parse(storage.getItem("cycle-account:account-a:cloud-v1:recovery")).data.profile.name, "Local draft");
});

test("another tab's pending envelope is never overwritten", async () => {
  const remote = server(); const storage = new MemoryStorage(); const first = adapter(remote, storage);
  await first.initialize(); const second = adapter(remote, storage); await second.initialize();
  first.saveState(state("Keep me"));
  assert.throws(() => second.saveState(state("Stale tab")));
  assert.equal(second.statusValue, "local-conflict");
  assert.equal(JSON.parse(storage.getItem(first.key)).data.profile.name, "Keep me");
});

test("local storage failure never reports a change as durable", async () => {
  const remote = server(); const storage = new MemoryStorage(); const client = adapter(remote, storage); await client.initialize();
  storage.setItem = () => { throw new Error("Quota exceeded"); };
  assert.throws(() => client.saveState(state("Not durable")));
  assert.notEqual(client.snapshot().profile.name, "Not durable");
});

test("an oversized rejected write can be replaced with a smaller edit", async () => {
  const remote = server();
  const client = adapter(remote, undefined, { request: async (method, body) => {
    if (method === "PUT" && body.data.profile.name === "Too big") throw Object.assign(new Error("Size"), { status: 413 });
    return remote.request(method, body);
  } });
  await client.initialize(); client.saveState(state("Too big")); await client.flush();
  assert.equal(client.statusValue, "too-large");
  client.saveState(state("Smaller")); await client.flush();
  assert.equal(client.statusValue, "saved");
  assert.equal((await remote.request("GET")).data.profile.name, "Smaller");
});

test("only data already assigned to this account migrates into its cloud queue", async () => {
  const remote = server();
  const storage = new MemoryStorage({
    profile: JSON.stringify({ name: "Unassigned legacy profile" }),
    "cycle-account:account-b:profile": JSON.stringify({ name: "Another account" }),
    "cycle-account:account-a:profile": JSON.stringify({ name: "My local profile", setupCompleted: true }),
    "cycle-account:account-a:maps": "{}",
  });
  const client = adapter(remote, storage); await client.initialize();
  assert.equal((await remote.request("GET")).data.profile.name, "My local profile");
  assert.equal(JSON.parse(storage.getItem("profile")).name, "Unassigned legacy profile");
  assert.equal(JSON.parse(storage.getItem("cycle-account:account-b:profile")).name, "Another account");
});

test("cloud transport fetches an in-memory JWT and never trusts an owner supplied by the browser", async () => {
  const calls = [];
  const request = createCloudTransport({ token: async () => "test-jwt" }, async (...args) => {
    calls.push(args); return { ok: true, json: async () => ({ version: 0, data: null }) };
  });
  await request("GET");
  assert.equal(calls[0][0], "/api/state");
  assert.equal(calls[0][1].headers.Authorization, "Bearer test-jwt");
  assert.equal(calls[0][1].credentials, "same-origin");
});

const jwtFor = sub => `e30.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.sig`;

test("cloud requests stop when the browser's session now belongs to another account", async () => {
  let token = jwtFor("account-a"); const calls = []; let changed = 0;
  const request = createCloudTransport({ token: async () => token }, async (url, init) => {
    calls.push(init); return { ok: true, json: async () => ({ version: 0, data: null }) };
  }, { onAccountChanged: () => { changed++; } });
  await request("GET");
  token = jwtFor("account-b");
  await assert.rejects(request("PUT", { version: 0 }), error => error.code === "ACCOUNT_CHANGED");
  assert.equal(calls.length, 1, "nothing is sent with the other account's token");
  assert.equal(changed, 1);
});

test("an adapter whose account changed stops and keeps its edits on this device", async () => {
  const remote = server(); const storage = new MemoryStorage();
  let other = false;
  const client = adapter(remote, storage, { request: async (method, body) => {
    if (other) throw Object.assign(new Error("Account changed"), { code: "ACCOUNT_CHANGED" });
    return remote.request(method, body);
  } });
  await client.initialize(); client.saveState(state("Mine")); other = true;
  await client.flush();
  assert.equal(client.stopped, true);
  assert.equal(client.hasPending(), true);
  assert.equal(JSON.parse(storage.getItem(client.key)).data.profile.name, "Mine");
  assert.equal((await remote.request("GET")).data, null);
});

test("loading the cloud version keeps a single recovery copy and removes older ones", async () => {
  const remote = server(); const storage = new MemoryStorage({
    "cycle-account:account-a:cloud-v1:recovery:old-1": "x".repeat(10),
    "cycle-account:account-a:cloud-v1:recovery:old-2": "x".repeat(10),
  });
  const client = adapter(remote, storage); await client.initialize();
  await client.loadCloud(); await client.loadCloud();
  const recoveryKeys = [...storage.values.keys()].filter(key => key.includes(":recovery"));
  assert.deepEqual(recoveryKeys, ["cycle-account:account-a:cloud-v1:recovery"]);
});

test("an unreadable cached envelope is kept aside and the account opens from the cloud", async () => {
  const remote = server(); const seed = adapter(remote); await seed.initialize();
  seed.saveState(state("Cloud copy")); await seed.flush();
  const storage = new MemoryStorage({ "cycle-account:account-a:cloud-v1": "{not json" });
  const client = adapter(remote, storage); await client.initialize();
  assert.equal(client.snapshot().profile.name, "Cloud copy");
  assert.equal(storage.getItem("cycle-account:account-a:cloud-v1:recovery"), "{not json");
});

test("a cached envelope that fails validation is salvaged as an unsynced edit", async () => {
  const remote = server(); const seed = adapter(remote); await seed.initialize();
  const cached = { version: 0, dirty: true, pending: null, data: {
    profile: { name: "Salvaged", setupCompleted: true, consultantName: 7 }, maps: {}, activeMapId: null,
  } };
  const storage = new MemoryStorage({ "cycle-account:account-a:cloud-v1": JSON.stringify(cached) });
  const client = adapter(remote, storage); await client.initialize();
  assert.equal(client.statusValue, "saved");
  assert.equal((await remote.request("GET")).data.profile.name, "Salvaged");
  assert.equal(JSON.parse(storage.getItem("cycle-account:account-a:cloud-v1:recovery")).data.profile.consultantName, 7);
});

test("a write the server rejects as invalid is reported and can be replaced", async () => {
  const remote = server();
  const client = adapter(remote, undefined, { request: async (method, body) => {
    if (method === "PUT" && body.data.profile.name === "Rejected") throw Object.assign(new Error("Invalid"), { status: 400 });
    return remote.request(method, body);
  } });
  await client.initialize(); client.saveState(state("Rejected")); await client.flush();
  assert.equal(client.statusValue, "invalid");
  assert.equal(client.envelope.pending, null);
  client.saveState(state("Accepted")); await client.flush();
  assert.equal(client.statusValue, "saved");
});

test("opening the account removes recovery copies left by older versions", async () => {
  const remote = server(); const seed = adapter(remote); await seed.initialize();
  seed.saveState(state("Cloud copy")); await seed.flush();
  const storage = new MemoryStorage({
    "cycle-account:account-a:cloud-v1": seed.storage.getItem("cycle-account:account-a:cloud-v1"),
    "cycle-account:account-a:cloud-v1:recovery": "latest",
    "cycle-account:account-a:cloud-v1:recovery:old-1": "x",
    "cycle-account:account-a:cloud-v1:recovery:old-2": "x",
    "cycle-account:account-b:cloud-v1:recovery:other": "kept",
  });
  const client = adapter(remote, storage); await client.initialize();
  assert.deepEqual([...storage.values.keys()].filter(key => key.includes(":recovery")).sort(), [
    "cycle-account:account-a:cloud-v1:recovery",
    "cycle-account:account-b:cloud-v1:recovery:other",
  ]);
  assert.equal(client.snapshot().profile.name, "Cloud copy");
});

test("a periodic check that overlaps this tab's own upload is not a conflict", async () => {
  const remote = server(); let holdGet = null;
  const client = adapter(remote, undefined, { request: async (method, body) => {
    const result = await remote.request(method, body);
    if (method === "GET" && holdGet) { const gate = holdGet; holdGet = null; await gate; }
    return result;
  } });
  await client.initialize(); client.saveState(state("One")); await client.flush();
  let release; holdGet = new Promise(resolve => { release = resolve; });
  const checking = client.check();
  client.saveState(state("Two")); await client.flush();
  release(); await checking;
  assert.equal(client.blocked, false);
  assert.equal(client.statusValue, "saved");
  assert.doesNotThrow(() => client.saveState(state("Three")));
});

test("a check after another tab synced reports the local conflict, not another device", async () => {
  const remote = server(); const storage = new MemoryStorage(); const first = adapter(remote, storage);
  await first.initialize(); const second = adapter(remote, storage); await second.initialize();
  first.saveState(state("Other tab")); await first.flush();
  await second.check();
  assert.equal(second.statusValue, "local-conflict");
  assert.equal(JSON.parse(storage.getItem(first.key)).data.profile.name, "Other tab");
});

test("a check on a device without local changes quietly takes another device's newer data", async () => {
  const remote = server(); const first = adapter(remote); const second = adapter(remote);
  const seen = [];
  second.setExternalDataListener(data => seen.push(data));
  await first.initialize(); await second.initialize();
  first.saveState(state("Other device")); await first.flush();
  await second.check();
  assert.equal(second.statusValue, "saved");
  assert.equal(second.blocked, false);
  assert.equal(second.snapshot().profile.name, "Other device");
  assert.equal(seen.at(-1).profile.name, "Other device");
  assert.doesNotThrow(() => second.saveState(state("Edit after refresh")));
  await second.flush();
  assert.equal((await remote.request("GET")).data.profile.name, "Edit after refresh");
});

test("a check still reports a cloud that went back to an older version", async () => {
  const remote = server(); const client = adapter(remote);
  await client.initialize(); client.saveState(state("Two")); await client.flush();
  client.request = async () => ({ version: 0, mutationId: null, data: null });
  await client.check();
  assert.equal(client.statusValue, "conflict");
  assert.equal(client.blocked, true);
});

test("a salvaged cache keeps its unacknowledged write, so the replay is not a conflict", async () => {
  const remote = server(); const seed = adapter(remote); await seed.initialize();
  const mutationId = crypto.randomUUID();
  await remote.request("PUT", { version: 0, mutationId, data: state("Applied") });
  // The write reached the cloud but its answer was lost, and the cache no longer validates.
  const data = { profile: { name: "Applied", setupCompleted: true, consultantName: 7 }, maps: {}, activeMapId: null };
  const cached = { version: 0, dirty: false, pending: { version: 0, mutationId, data }, data };
  const storage = new MemoryStorage({ "cycle-account:account-a:cloud-v1": JSON.stringify(cached) });
  const client = adapter(remote, storage); await client.initialize();
  assert.equal(client.statusValue, "saved");
  assert.equal(client.blocked, false);
  assert.equal((await remote.request("GET")).version, 1);
});

const lowReading = (other) => ({
  profile: { name: "Ann", setupCompleted: true },
  maps: { m: { id: "m", name: "Map", entries: {
    "2026-12-01": { temp: 35.2, measurementTime: "06:30", ...(other ? { other } : {}) },
    "2026-12-02": { temp: 36.5 },
  } } },
  activeMapId: "m",
});
// Like the API: the state must pass strict validation.
function validatingServer() {
  const remote = server();
  return { request: async (method, body) => {
    if (method === "PUT") {
      try { normalizeStateInput(body); } catch { throw Object.assign(new Error("Invalid"), { status: 400 }); }
    }
    return remote.request(method, body);
  } };
}

test("a temperature the cloud refuses moves into the day's note instead of blocking sync", async () => {
  const remote = validatingServer(); const storage = new MemoryStorage(); const client = adapter(remote, storage);
  const repairs = []; const seen = [];
  client.setRepairListener(count => repairs.push(count));
  client.setExternalDataListener(data => seen.push(data));
  await client.initialize();
  client.saveState(lowReading("Felt cold")); await client.flush();
  assert.equal(client.statusValue, "saved");
  const day = (await remote.request("GET")).data.maps.m.entries["2026-12-01"];
  assert.equal(day.temp, undefined);
  assert.equal(day.other, "Felt cold · 35.20 °C");
  assert.equal(day.measurementTime, "06:30");
  assert.deepEqual(repairs, [1]);
  assert.equal(seen.at(-1).maps.m.entries["2026-12-01"].other, "Felt cold · 35.20 °C");
  assert.equal(JSON.parse(storage.getItem(client.recoveryKey)).data.maps.m.entries["2026-12-01"].temp, 35.2);
});

test("a cached low reading survives a reload as a note and the user is told", async () => {
  const remote = validatingServer();
  const cached = { version: 0, dirty: true, pending: null, data: lowReading() };
  const storage = new MemoryStorage({ "cycle-account:account-a:cloud-v1": JSON.stringify(cached) });
  const client = adapter(remote, storage); await client.initialize();
  assert.equal(client.statusValue, "saved");
  assert.equal(client.snapshot().maps.m.entries["2026-12-01"].other, "35.20 °C");
  const repairs = [];
  client.setRepairListener(count => repairs.push(count));
  assert.deepEqual(repairs, [1], "a repair made before the app started is reported once it listens");
  assert.equal(JSON.parse(storage.getItem(client.recoveryKey)).data.maps.m.entries["2026-12-01"].temp, 35.2);
});

test("a cloud reset to an older version is a conflict, never a merge that deletes maps", async () => {
  const remote = server(); const client = adapter(remote);
  await client.initialize(); client.saveState(withDays("Ann", ["2026-12-01"])); await client.flush();
  client.saveState(withDays("Ann", ["2026-12-01", "2026-12-02"]));
  const emptied = server(); client.request = emptied.request; // version 0, no data
  await client.flush();
  assert.equal(client.statusValue, "conflict");
  assert.equal((await emptied.request("GET")).data, null);
  assert.ok(client.snapshot().maps.m.entries["2026-12-02"]);
});
