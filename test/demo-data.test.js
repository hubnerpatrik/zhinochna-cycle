import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./setup.js";

globalThis.localStorage = new MemoryStorage();
const { Store } = await import("../store.js");
const { LocalStorageAdapter } = await import("../storage/local-storage-adapter.js");
const { createDemoEntries, seedDemoData, DEMO_DAY_COUNT, DEMO_MAP_NAME } = await import("../dev/demo-data.js");

const TODAY = new Date(2026, 2, 3); // Crosses a month boundary.

function createStore() {
  return new Store(new LocalStorageAdapter(new MemoryStorage(), "test:"));
}

test("demo entries cover consecutive days ending today", () => {
  const keys = Object.keys(createDemoEntries(TODAY)).sort();
  assert.equal(keys.length, DEMO_DAY_COUNT);
  assert.equal(keys.at(-1), "2026-03-03");
  assert.equal(keys[0], "2026-02-10");
});

test("demo data fills an empty store and passes strict backup validation", () => {
  const store = createStore();
  assert.equal(seedDemoData(store, TODAY), true);
  assert.equal(store.hasProfile(), true);
  assert.equal(store.getActiveMap().name, DEMO_MAP_NAME);
  assert.equal(Object.keys(store.entries).length, DEMO_DAY_COUNT);
  const restored = store.validateBackup(store.createBackup("2026-03-03T08:00:00.000Z"));
  assert.equal(Object.keys(Object.values(restored.maps)[0].entries).length, DEMO_DAY_COUNT);
});

test("demo data never overwrites existing development data", () => {
  const store = createStore();
  store.saveProfile({ name: "Existing", usualMeasurementTime: "06:30", measurementMethod: "oral" });
  assert.equal(seedDemoData(store, TODAY), false);
  assert.equal(store.listMaps().length, 0);
  assert.equal(store.getProfile().name, "Existing");
});

const garden = await import("../dev/demo-garden.js");
const { cycleModel } = await import("../cycle-model.js");
const { demoChoice, demoNamespace } = await import("../dev/local-preview.js");

const GARDEN_TODAY = new Date(2026, 11, 15);

test("the garden demo is selected with ?demo=garden and keeps its own storage", () => {
  assert.equal(demoChoice(""), "default");
  assert.equal(demoChoice("?demo=garden"), "garden");
  assert.equal(demoChoice("?ui=d&demo=garden"), "garden");
  assert.equal(demoChoice("?demo=other"), "default");
  assert.notEqual(demoNamespace("garden"), demoNamespace("default"));
  assert.equal(demoNamespace("default"), "cycle-development:");
});

test("?demo=new opens a fresh account in its own storage, for the first run", () => {
  assert.equal(demoChoice("?ui=d&demo=new"), "new");
  const namespaces = new Set(["default", "garden", "new"].map(demoNamespace));
  assert.equal(namespaces.size, 3);
});

test("the garden demo spans June to December 2026 and never records data after today", () => {
  const entries = garden.createGardenEntries();
  const keys = Object.keys(entries).sort();
  assert.equal(keys[0], "2026-06-07");
  const future = keys.filter(key => key > "2026-12-15");
  assert.deepEqual(future, ["2026-12-16", "2026-12-17"], "only the user's own mark reaches past today");
  for (const key of future) assert.deepEqual(entries[key], { isFertile: true });
  assert.equal(garden.GARDEN_TODAY_KEY, "2026-12-15");
});

test("the garden demo matches the shared story: 15. 12. is cycle 7, day 14", () => {
  const entries = garden.createGardenEntries();
  const model = cycleModel({ entries });
  assert.deepEqual(model.starts, ["2026-06-07", "2026-07-06", "2026-08-06", "2026-09-02", "2026-10-02", "2026-10-30", "2026-12-02"]);
  assert.equal(model.cycleId("2026-12-15"), "cycle-7");
  assert.equal(model.cycleDay("2026-12-15"), 14);
  assert.equal(model.cycleId("2026-12-01"), "cycle-6");
  assert.equal(model.cycleDay("2026-12-01"), 33);
  const december = day => entries[`2026-12-${String(day).padStart(2, "0")}`];
  assert.deepEqual([2, 3, 4, 5, 6].map(day => december(day).bleedingIntensity), ["heavy", "heavy", "medium", "light", "spotting"]);
  assert.equal(december(6).bleeding, "spotting");
  assert.deepEqual([10, 11, 12, 17, 18].map(day => model.isFertile(`2026-12-${day}`)), [false, true, true, true, false]);
  const temps = Array.from({ length: 15 }, (_, index) => december(index + 1).temp ?? null);
  assert.deepEqual(temps, [36.75, 36.45, 36.4, 36.5, 36.45, 36.4, 36.35, null, 36.4, 36.45, 36.35, 36.4, 36.3, 36.45, 36.55]);
  assert.deepEqual(
    { ...december(15), markers: undefined },
    {
      temp: 36.55, measurementTime: "06:30", sensation: "wet", stretch: true, visible: true,
      consistency: "stretchy", color: "translucent", cervixFirmness: "soft", cervixHeight: "high", cervixOpenness: "open",
      isFertile: true, other: "Málo spánku", markers: undefined,
    },
  );
  assert.deepEqual(december(15).markers, { mucus: { value: "P", pointType: "temp" } });
  assert.equal(garden.GARDEN_PROFILE.usualMeasurementTime, "07:00", "6:30 adjusts to 36,60 °C at the usual 7:00");
});

test("the garden demo seeds an empty store with a user-drawn coverline and passes strict backup validation", () => {
  const store = createStore();
  assert.equal(garden.seedGardenDemo(store), true);
  assert.equal(store.getActiveMap().name, garden.GARDEN_MAP_NAME);
  assert.deepEqual(store.coverlines.default, { horizontalTemp: 36.5 });
  const restored = store.validateBackup(store.createBackup("2026-12-15T08:00:00.000Z"));
  const map = Object.values(restored.maps)[0];
  assert.equal(Object.keys(map.entries).length, Object.keys(garden.createGardenEntries()).length);
  assert.equal(map.coverlines.default.horizontalTemp, 36.5);
  assert.equal(garden.seedGardenDemo(store), false, "an existing garden demo is never overwritten");
});
