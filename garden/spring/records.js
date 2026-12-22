// garden/spring/records.js — the garden's view of the active map's day records.
// ─────────────────────────────────────────────
// Reads store.entries (with the legacy fertile range folded into `isFertile`, as the
// classic calendar shows it) and writes through the classic save path: store.updateEntry
// semantics, applyFertileDays for the hand-set fertile mark, and persistStore() (version CAS,
// mutation_id, validation). Fields the garden does not edit (crossed cells, the Markers
// editor's last type) are kept untouched. Writes happen only on Save, on Clear after confirmation, or on Undo.

import { store } from '../../store.js';
import { persistStore } from '../../ui/modal-shared.js';
import { applyFertileDays, collectFertileDays } from '../../ui/fertile-range-modal.js';

/** Fired on `window` after a successful write, so the stage redraws with fresh records. */
export const RECORDS_CHANGED = 'garden:records';

/** Fields the day page edits; everything else on an entry is kept as it is. */
export const GARDEN_FIELDS = Object.freeze([
  'temp', 'measurementTime', 'tempFactors', 'tempFactorsOther',
  'bleeding', 'bleedingIntensity',
  'sensation', 'stretch', 'visible', 'sediment', 'consistency', 'color', 'colorOther',
  'cervixFirmness', 'cervixHeight', 'cervixOpenness',
  'sex', 'isFertile', 'isPeak', 'other',
  'markers', 'marker', 'markerPointType', // the legacy single marker is folded into `markers`
]);

/** All day records of the active map, each with `isFertile` as the calendar shows it. */
export function readEntries() {
  const fertile = collectFertileDays();
  const entries = {};
  for (const [key, entry] of Object.entries(store.entries || {})) entries[key] = { ...entry };
  fertile.forEach(key => { entries[key] = { ...(entries[key] || {}), isFertile: true }; });
  return entries;
}

export function readEntry(key) {
  return readEntries()[key];
}

function writeEntry(key, built) {
  const kept = {};
  for (const [field, value] of Object.entries(store.entries[key] || {})) {
    if (!GARDEN_FIELDS.includes(field)) kept[field] = value;
  }
  const { isFertile, ...fields } = built || {};
  const next = { ...kept, ...fields };
  if (Object.keys(next).length) store.entries[key] = next;
  else delete store.entries[key];
  const marked = collectFertileDays();
  if (isFertile === true) marked.add(key);
  else marked.delete(key);
  applyFertileDays(marked);
}

/**
 * Replaces the garden fields of day `key` with `built` (an entry from the day page's
 * buildEntry, empty fields already dropped) and persists. Returns true on success.
 */
export function saveEntry(key, built) {
  if (!key) return false;
  const before = structuredClone(store.entries[key]);
  writeEntry(key, built);
  if (persistStore()) {
    globalThis.dispatchEvent?.(new Event(RECORDS_CHANGED));
    return true;
  }
  if (before) store.entries[key] = before;
  else delete store.entries[key];
  return false;
}

/** Removes what the day page shows (crossed cells stay). Returns true on success. */
export function clearEntry(key) {
  return saveEntry(key, {});
}
