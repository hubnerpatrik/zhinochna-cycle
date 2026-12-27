// storage/state-repair.js — makes cached account data acceptable to the cloud again. Pure.
// ─────────────────────────────────────────────
// Earlier app versions could store values the cloud now refuses, above all temperatures below
// the measurement range (the new look once accepted 34–35.99 °C). Such a value would block every
// upload of the account. Instead of dropping it silently, a temperature outside the range moves
// into the day's note ("35.20 °C"), so the reading stays visible and the day can sync; any
// other value that cannot be kept is dropped, as the normal validation does.

import { normalizeApplicationData, isPlainObject } from "../data-validation.js";
import { MEASUREMENT_TEMPERATURE_RANGE } from "../core.js";

const TEMPERATURE_DIGITS = 2;

const outOfRange = temp => typeof temp === "number" && Number.isFinite(temp)
  && (temp < MEASUREMENT_TEMPERATURE_RANGE.min || temp > MEASUREMENT_TEMPERATURE_RANGE.max);

/** → { data, moved }: strictly valid data and how many temperatures moved into notes. Throws if beyond repair. */
export function repairForSync(value) {
  const copy = JSON.parse(JSON.stringify(value ?? null));
  let moved = 0;
  Object.values(isPlainObject(copy?.maps) ? copy.maps : {}).forEach(map => {
    Object.values(isPlainObject(map?.entries) ? map.entries : {}).forEach(entry => {
      if (!isPlainObject(entry) || !outOfRange(entry.temp)) return;
      const note = `${entry.temp.toFixed(TEMPERATURE_DIGITS)} °C`;
      entry.other = typeof entry.other === "string" && entry.other.trim() ? `${entry.other} · ${note}` : note;
      delete entry.temp;
      moved++;
    });
  });
  const data = normalizeApplicationData(copy);
  normalizeApplicationData(data, { strict: true });
  return { data, moved };
}
