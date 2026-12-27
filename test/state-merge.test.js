import test from "node:test";
import assert from "node:assert/strict";
import { mergeAccountStates, sameData } from "../storage/state-merge.js";

const map = (id, entries = {}, extra = {}) => ({ id, name: id, status: "open", entries, coverlines: {}, ...extra });
const account = (maps, extra = {}) => ({
  profile: { name: "Ann", setupCompleted: true }, maps: Object.fromEntries(maps.map(item => [item.id, item])),
  activeMapId: maps[0]?.id ?? null, ...extra,
});

test("days edited on two devices are both kept", () => {
  const base = account([map("m", { "2026-12-01": { temp: 36.5 } })]);
  const ours = account([map("m", { "2026-12-01": { temp: 36.5 }, "2026-12-02": { temp: 36.6 } })]);
  const theirs = account([map("m", { "2026-12-01": { temp: 36.5 }, "2026-12-03": { temp: 36.7 } })]);
  const merged = mergeAccountStates(base, ours, theirs);
  assert.deepEqual(Object.keys(merged.maps.m.entries).sort(), ["2026-12-01", "2026-12-02", "2026-12-03"]);
});

test("the same day changed on both devices keeps this device's version", () => {
  const base = account([map("m", { "2026-12-01": { temp: 36.5 } })]);
  const ours = account([map("m", { "2026-12-01": { temp: 36.6 } })]);
  const theirs = account([map("m", { "2026-12-01": { temp: 36.4, sex: true } })]);
  assert.deepEqual(mergeAccountStates(base, ours, theirs).maps.m.entries["2026-12-01"], { temp: 36.6 });
});

test("a day changed only on the other device is taken from it", () => {
  const base = account([map("m", { "2026-12-01": { temp: 36.5 } })]);
  const theirs = account([map("m", { "2026-12-01": { temp: 36.4 } })]);
  assert.equal(mergeAccountStates(base, base, theirs).maps.m.entries["2026-12-01"].temp, 36.4);
});

test("a day cleared on one device stays cleared unless the other device changed it", () => {
  const base = account([map("m", { "2026-12-01": { temp: 36.5 }, "2026-12-02": { temp: 36.6 } })]);
  const ours = account([map("m", {})]);
  const theirs = account([map("m", { "2026-12-01": { temp: 36.5 }, "2026-12-02": { temp: 36.9 } })]);
  const merged = mergeAccountStates(base, ours, theirs);
  assert.equal(merged.maps.m.entries["2026-12-01"], undefined);
  assert.equal(merged.maps.m.entries["2026-12-02"].temp, 36.9);
});

test("maps created or deleted on either device", () => {
  const base = account([map("a"), map("b", { "2026-12-01": { temp: 36.5 } }), map("c")]);
  const ours = account([map("a"), map("b", { "2026-12-01": { temp: 36.5 } }), map("new-here")]);
  const theirs = account([map("a"), map("c"), map("new-there")]);
  const merged = mergeAccountStates(base, ours, theirs);
  assert.deepEqual(Object.keys(merged.maps).sort(), ["a", "new-here", "new-there"]);
});

test("a map edited on one device survives its deletion on the other", () => {
  const base = account([map("a"), map("b", { "2026-12-01": { temp: 36.5 } })]);
  const ours = account([map("a")]);
  const theirs = account([map("a"), map("b", { "2026-12-01": { temp: 36.5 }, "2026-12-02": { temp: 36.6 } })]);
  assert.ok(mergeAccountStates(base, ours, theirs).maps.b.entries["2026-12-02"]);
});

test("map settings and profile fields merge field by field", () => {
  const base = account([map("m")]);
  const ours = account([map("m", {}, { name: "Renamed here" })], { profile: { name: "Ann", setupCompleted: true, consultantName: "Eva" } });
  const theirs = account([map("m", {}, { status: "closed" })], { profile: { name: "Anna", setupCompleted: true } });
  const merged = mergeAccountStates(base, ours, theirs);
  assert.equal(merged.maps.m.name, "Renamed here");
  assert.equal(merged.maps.m.status, "closed");
  assert.deepEqual(merged.profile, { name: "Anna", setupCompleted: true, consultantName: "Eva" });
});

test("without a known base nothing is deleted and this side wins differing days", () => {
  const ours = account([map("m", { "2026-12-01": { temp: 36.6 } })]);
  const theirs = account([map("m", { "2026-12-01": { temp: 36.4 }, "2026-12-02": { temp: 36.5 } }), map("x")]);
  const merged = mergeAccountStates(null, ours, theirs);
  assert.equal(merged.maps.m.entries["2026-12-01"].temp, 36.6);
  assert.equal(merged.maps.m.entries["2026-12-02"].temp, 36.5);
  assert.ok(merged.maps.x);
});

test("the active map falls back to one that still exists", () => {
  const base = account([map("a"), map("b")], { activeMapId: "a" });
  const ours = account([map("a"), map("b")], { activeMapId: "b" });
  const theirs = account([map("a"), map("b")], { activeMapId: "a" });
  assert.equal(mergeAccountStates(base, ours, theirs).activeMapId, "b");
  const gone = mergeAccountStates(account([map("a"), map("b")], { activeMapId: "b" }), account([map("a"), map("b")], { activeMapId: "b" }), account([map("a")], { activeMapId: "b" }));
  assert.equal(gone.activeMapId, "a");
});

test("sameData ignores key order", () => {
  assert.equal(sameData({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 }), true);
  assert.equal(sameData({ a: 1 }, { a: 2 }), false);
});
