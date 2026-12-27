import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./setup.js";
import { CloudStorageAdapter } from "../storage/cloud-storage-adapter.js";
import { serializeBackup, serializeAccountBackup } from "../backup.js";

globalThis.localStorage = new MemoryStorage();
const { Store } = await import("../store.js");
const { readImportBackup } = await import("../map-transfer.js");

const clone = value => JSON.parse(JSON.stringify(value));
const map = (id, days, extra = {}) => ({
  id, name: id, entries: Object.fromEntries(days.map(day => [day, { temp: 36.5 }])), ...extra,
});
const account = (maps, activeMapId = maps[0]?.id ?? null) => ({
  profile: { name: "Ann", setupCompleted: true }, maps: Object.fromEntries(maps.map(item => [item.id, item])), activeMapId,
});
function server(initial) {
  let remote = { version: 1, mutationId: crypto.randomUUID(), data: clone(initial) };
  return {
    set(data) { remote = { version: remote.version + 1, mutationId: crypto.randomUUID(), data: clone(data) }; },
    request: async (method, body) => {
      if (method === "GET") return clone(remote);
      if (body.mutationId === remote.mutationId) return { version: remote.version, mutationId: remote.mutationId };
      if (body.version !== remote.version) throw Object.assign(new Error("Conflict"), { status: 409 });
      remote = { version: body.version + 1, mutationId: body.mutationId, data: clone(body.data) };
      return { version: remote.version, mutationId: remote.mutationId };
    },
  };
}
async function signedIn(remote) {
  const cloud = new CloudStorageAdapter({ userId: "a", storage: new MemoryStorage(), request: remote.request, schedule: () => 0 });
  await cloud.initialize();
  return { cloud, store: new Store(cloud) };
}

test("another device's newer data reaches the open store, which keeps the shown map", async () => {
  const remote = server(account([map("a", ["2026-12-01"]), map("b", [])], "a"));
  const { cloud, store } = await signedIn(remote);
  store.setActiveMapId("b");
  remote.set(account([map("a", ["2026-12-01", "2026-12-02"]), map("b", ["2026-12-05"])], "a"));
  const events = [];
  const listener = () => events.push("replaced");
  globalThis.addEventListener?.("cycle:data-replaced", listener);
  await cloud.check();
  globalThis.removeEventListener?.("cycle:data-replaced", listener);
  assert.equal(store.getActiveMapId(), "b");
  assert.deepEqual(Object.keys(store.entries), ["2026-12-05"]);
  assert.ok(store.getMap("a").entries["2026-12-02"]);
});

test("an edit made after a merge keeps the other device's days", async () => {
  const remote = server(account([map("a", ["2026-12-01"])]));
  const { cloud, store } = await signedIn(remote);
  remote.set(account([map("a", ["2026-12-01", "2026-12-02"])]));
  store.entries["2026-12-03"] = { temp: 36.7 };
  store.save(); await cloud.flush();
  assert.deepEqual(Object.keys(store.entries).sort(), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  store.entries["2026-12-04"] = { temp: 36.8 };
  store.save(); await cloud.flush();
  const saved = (await remote.request("GET")).data.maps.a.entries;
  assert.deepEqual(Object.keys(saved).sort(), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
});

test("a whole-account backup imports back into the account without deleting anything", async () => {
  const remote = server(account([map("a", ["2026-12-01"]), map("b", ["2026-12-10"])]));
  const { store } = await signedIn(remote);
  const backup = serializeAccountBackup(account([map("a", ["2026-12-01", "2026-12-02"]), map("c", ["2026-11-01"])]));
  const { kind, state } = await readImportBackup({ name: "backup.json", text: async () => backup });
  assert.equal(kind, "account");
  store.restoreAccountBackup(state);
  assert.deepEqual(Object.keys(store.getMap("a").entries).sort(), ["2026-12-01", "2026-12-02"]);
  assert.ok(store.getMap("b").entries["2026-12-10"]);
  assert.equal(store.getMap("c").status, "open");
  assert.equal(store.getMap("c").profileSnapshotLocked, false);
});

test("an older whole-account backup with several maps is recognised as one", async () => {
  const older = serializeBackup(account([map("a", ["2026-12-01"]), map("b", [])]));
  assert.equal((await readImportBackup({ name: "old.json", text: async () => older })).kind, "account");
  const single = serializeBackup(account([map("a", ["2026-12-01"])]));
  assert.equal((await readImportBackup({ name: "map.json", text: async () => single })).kind, "map");
});
