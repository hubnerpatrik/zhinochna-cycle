// Fixed sample data for Variant D work in the local development mode (?demo=garden).
// Never used in production builds. It tells the shared d-spec story: seven cycles from
// June to December 2026; today, Tuesday 15. 12. 2026, is cycle 7, day 14.

import { formatDateKey } from "../date-utils.js";

export const GARDEN_TODAY_KEY = "2026-12-15";
export const GARDEN_MAP_NAME = "Demo garden";
export const GARDEN_PROFILE = Object.freeze({
  name: "Demo garden",
  usualMeasurementTime: "07:00",
  measurementMethod: "oral",
});

const CYCLE_STARTS = ["2026-06-07", "2026-07-06", "2026-08-06", "2026-09-02", "2026-10-02", "2026-10-30", "2026-12-02"];
const BLEEDING = ["heavy", "heavy", "medium", "light", "spotting"];
// The user's own mark on cycle days 10–16 (11.–17. 12. in the last cycle).
const MARK_DAYS = { first: 10, last: 16 };
// December temperatures 1.–15. 12.; the 8th has no reading.
const DECEMBER_TEMPS = [36.75, 36.45, 36.4, 36.5, 36.45, 36.4, 36.35, null, 36.4, 36.45, 36.35, 36.4, 36.3, 36.45, 36.55];
const LOW_TEMPS = [36.4, 36.45, 36.35, 36.4, 36.3, 36.45, 36.4, 36.35];
const HIGH_TEMPS = [36.7, 36.75, 36.8, 36.7, 36.75, 36.85];

const addDays = (key, days) => {
  const [year, month, day] = key.split("-").map(Number);
  return formatDateKey(new Date(year, month - 1, day + days));
};
const dayCount = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

function bleedingFor(cycleDay) {
  const intensity = BLEEDING[cycleDay - 1];
  if (!intensity) return {};
  return { bleeding: intensity === "spotting" ? "spotting" : "menstruation", bleedingIntensity: intensity };
}

function mucusFor(cycleDay) {
  if (cycleDay <= 7) return { sensation: "dry" };
  if (cycleDay <= 9) return { sensation: "moist", visible: true, consistency: "creamy", color: "white" };
  if (cycleDay <= 14) return { sensation: "wet", stretch: true, visible: true, consistency: "stretchy", color: "translucent" };
  return { sensation: "dry", consistency: "creamy", color: "white" };
}

// Earlier cycles: low readings, a rise two days after the last marked day, one gap a month.
function earlierTemperature(cycleDay) {
  if (cycleDay === 8) return null;
  return cycleDay <= MARK_DAYS.last + 1
    ? LOW_TEMPS[cycleDay % LOW_TEMPS.length]
    : HIGH_TEMPS[cycleDay % HIGH_TEMPS.length];
}

function entryFor(key, cycleDay) {
  const entry = { ...bleedingFor(cycleDay), ...(bleedingFor(cycleDay).bleeding ? {} : mucusFor(cycleDay)) };
  const temp = key >= "2026-12-01" ? DECEMBER_TEMPS[Number(key.slice(8)) - 1] : earlierTemperature(cycleDay);
  if (temp != null) Object.assign(entry, { temp, measurementTime: "07:00" });
  if (cycleDay >= MARK_DAYS.first && cycleDay <= MARK_DAYS.last) entry.isFertile = true;
  return entry;
}

/** Date-keyed entries from the first cycle start to today, plus the marked days just after today. */
export function createGardenEntries() {
  const entries = {};
  for (let key = CYCLE_STARTS[0]; key <= GARDEN_TODAY_KEY; key = addDays(key, 1)) {
    const start = CYCLE_STARTS.findLast(cycleStart => cycleStart <= key);
    entries[key] = entryFor(key, dayCount(start, key) + 1);
  }
  Object.assign(entries[GARDEN_TODAY_KEY], {
    temp: 36.55, measurementTime: "06:30", sensation: "wet", stretch: true, visible: true,
    consistency: "stretchy", color: "translucent", cervixFirmness: "soft", cervixHeight: "high", cervixOpenness: "open",
    markers: { mucus: { value: "P", pointType: "temp" } }, other: "Málo spánku",
  });
  // The mark runs to 17. 12.: only the user's own mark exists on days that have not happened yet.
  entries["2026-12-16"] = { isFertile: true };
  entries["2026-12-17"] = { isFertile: true };
  return entries;
}

/** Adds the garden profile and map only when this development storage is still empty. */
export function seedGardenDemo(store) {
  if (store.hasProfile() || store.listMaps().length > 0) return false;
  store.saveProfile(GARDEN_PROFILE);
  store.createMap(GARDEN_MAP_NAME);
  Object.entries(createGardenEntries()).forEach(([key, entry]) => store.updateEntry(key, entry));
  store.coverlines.default = { horizontalTemp: 36.5 };
  store.save();
  return true;
}
