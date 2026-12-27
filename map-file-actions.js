// map-file-actions.js — Exporting a map to a file and importing a map from a file
// ─────────────────────────────────────────────
// Shared by My Maps (classic) and the garden (Variant D). Each caller shows the
// returned message in its own toast; the messages are English i18n keys.

import { buildCycleHistory } from './cycle-summary.js';

/** A JSON backup holds every record: its download link is revoked right after the click. */
const BACKUP_URL_LIFETIME_MS = 0;
const EXPORT_FAILED = 'Map export failed. Your data was not changed.';
const IMPORT_FAILED = 'Import failed. Your existing data was preserved.';
const UNREADABLE = 'The map backup could not be read.';

export function createMapFileActions({ store, exportMap, readMapImport, downloadFile }) {
  return {
    /** Downloads one map as PDF, XLSX, JSON or CSV. → { ok, message } */
    async exportToFile(mapId, format = 'json') {
      const map = store.getMap(mapId);
      if (!map) return { ok: false, message: EXPORT_FAILED };
      try {
        const { contents, mimeType, filename } = await exportMap(map, format, {
          accountProfile: store.getProfile(), active: store.getActiveMapId() === mapId,
          // The account's maps, so the exported cycle summary counts the same history as the screen.
          cycleHistory: buildCycleHistory(store.getPersistentState?.().maps ?? { [mapId]: map }, mapId),
        });
        downloadFile(contents, mimeType, filename, format === 'json' ? { urlLifetimeMs: BACKUP_URL_LIFETIME_MS } : undefined);
      } catch {
        return { ok: false, message: EXPORT_FAILED };
      }
      return { ok: true, message: `“${map.name || 'Untitled map'}” exported ✓` };
    },

    /**
     * Adds the map from an exported file as a new map; the profile and other maps stay as they are.
     * confirmImport runs once the file is known to be readable.
     * → { ok: true, map, message } | { ok: false, message } | { ok: false, cancelled: true }
     */
    async importFromFile(file, { confirmImport = () => true } = {}) {
      let state;
      try {
        state = await readMapImport(file);
      } catch (error) {
        return { ok: false, message: error?.message || UNREADABLE };
      }
      if (!(await confirmImport())) return { ok: false, cancelled: true };
      try {
        const map = store.importMapState(state);
        return { ok: true, map, message: `“${map.name || 'Untitled map'}” imported ✓` };
      } catch (error) {
        return { ok: false, message: error?.message || IMPORT_FAILED };
      }
    },
  };
}
