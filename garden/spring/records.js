// garden/spring/records.js — the garden's view of the active map's day records.
// ─────────────────────────────────────────────
// Reads store.entries (with the legacy fertile range folded into `isFertile`, as the
// classic calendar shows it) and writes through the classic save path: store.updateEntry
// semantics, applyFertileDays for the hand-set fertile mark, and persistStore() (version CAS,
// mutation_id, validation). Fields the garden does not edit (chart markers, crossed rows)
// are kept untouched. Writes happen only on Save, on Clear after confirmation, or on Undo.

import { store } from '../../store.js';
import { persistStore } from '../../ui/modal-shared.js';
import { applyFertileDays, collectFertileDays } from '../../ui/fertile-range-modal.js';
import { addDays } from './dates.js';

/** Fired on `window` after a successful write, so the stage redraws with fresh records. */
export const RECORDS_CHANGED = 'garden:records';

/** Fields the day page edits; everything else on an entry is kept as it is. */
export const GARDEN_FIELDS = Object.freeze([
  'temp', 'measurementTime', 'tempFactors', 'tempFactorsOther',
  'bleeding', 'bleedingIntensity',
  'sensation', 'stretch', 'visible', 'sediment', 'consistency', 'color', 'colorOther',
  'cervixFirmness', 'cervixHeight', 'cervixOpenness',
  'sex', 'isFertile', 'isPeak', 'other',
]);

/**
 * What the stage draws from, as one string: the same string means nothing on screen can change.
 * A classic render (router, resize) asks the stage to refresh; comparing this first spared a
 * whole stage render per scene change on phones.
 */
export function recordsSignature(maps, locale) {
  return JSON.stringify([locale, store.getActiveMapId(), store.profile, maps]);
}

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

/** Removes the day's observations (chart-only fields stay). Returns true on success. */
export function clearEntry(key) {
  return saveEntry(key, {});
}

// ── maps ──────────────────────────────────────────────────────────────────
// The garden line shows every map; creating, renaming, closing and deleting go through the
// classic store (store.createMap / renameMap / closeActiveMap / deleteMap: same validation,
// persistence and conflict model).

/** Id of the map the app has open (the garden's records belong to it). */
export const activeMapId = () => store.getActiveMapId() ?? null;

/** Day records of a stored map with its legacy fertile range folded into `isFertile`. */
function foldedEntries(map) {
  const entries = {};
  for (const [key, entry] of Object.entries(map.entries || {})) entries[key] = { ...entry };
  const { start, end } = map.fertileRange || {};
  if (start && end) {
    for (let key = start; key <= end; key = addDays(key, 1)) entries[key] = { ...(entries[key] || {}), isFertile: true };
  }
  return entries;
}

/** Every map as { id, name, status, createdAt, entries }, oldest first; the active one is live. */
export function readMaps() {
  const activeId = store.getActiveMapId();
  const order = Object.keys(store.maps);
  const byAge = (a, b) => a.createdAt.localeCompare(b.createdAt) || order.indexOf(a.id) - order.indexOf(b.id);
  return store.listMaps().sort(byAge).map(map => ({
    id: map.id,
    name: map.name,
    status: map.status,
    createdAt: map.createdAt,
    entries: map.id === activeId ? readEntries() : foldedEntries(map),
  }));
}

/** Creates a map (it becomes the active one, as in the classic app). Returns it, or null. */
export function createGardenMap(name, settings) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return null;
  try {
    return settings ? store.createMap(trimmed, settings) : store.createMap(trimmed);
  } catch {
    return null;
  }
}

/** Renames a map. Returns true on success (an empty name is refused). */
export function renameGardenMap(mapId, name) {
  try {
    return store.renameMap(mapId, name);
  } catch {
    return false;
  }
}

/**
 * Closes the map the garden has open (store.closeActiveMap: saved first, then no longer active).
 * Its records stay; Undo or opening its flower reopens it. Returns true on success.
 */
export function closeGardenMap(mapId) {
  if (!mapId || store.getActiveMapId() !== mapId) return false;
  try {
    return Boolean(store.closeActiveMap());
  } catch {
    return false;
  }
}

/** Reopens a map as the active one (classic My Maps' "Reopen"). Returns true on success. */
export function reopenGardenMap(mapId) {
  try {
    return store.setActiveMapId(mapId);
  } catch {
    return false;
  }
}

/** Deletes a map. Returns the snapshot that restoreGardenMap() brings it back from, or null. */
export function deleteGardenMap(mapId) {
  const snapshot = store.snapshotMap(mapId);
  if (!snapshot) return null;
  try {
    return store.deleteMap(mapId) ? snapshot : null;
  } catch {
    return null;
  }
}

/** Puts a deleted map back (Undo). Returns true on success. */
export function restoreGardenMap(snapshot) {
  try {
    return store.restoreMap(snapshot);
  } catch {
    return false;
  }
}
