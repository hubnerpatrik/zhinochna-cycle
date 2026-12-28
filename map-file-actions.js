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

const BACKUP_RESTORED = 'Backup restored ✓';

/**
 * readImport(file) → { kind: 'account' | 'map', state } (map-transfer.js readImportBackup); a caller
 * that only reads single maps may pass readMapImport(file) → state instead.
 */
export function createMapFileActions({ store, exportMap, readMapImport, readImport, downloadFile }) {
  const read = readImport ?? (async file => ({ kind: 'map', state: await readMapImport(file) }));
  return {
    /**
     * Downloads one map as PDF, XLSX, JSON or CSV. → { ok, message, cancelled? }
     * share({ contents, mimeType, filename }) → 'shared' | 'cancelled' hands the file to the
     * phone's share sheet instead (garden/spring/phone.js); without it the file downloads.
     */
    async exportToFile(mapId, format = 'json', { share } = {}) {
      const map = store.getMap(mapId);
      if (!map) return { ok: false, message: EXPORT_FAILED };
      try {
        const { contents, mimeType, filename } = await exportMap(map, format, {
          accountProfile: store.getProfile(), active: store.getActiveMapId() === mapId,
          // The account's maps, so the exported cycle summary counts the same history as the screen.
          cycleHistory: buildCycleHistory(store.getPersistentState?.().maps ?? { [mapId]: map }, mapId),
        });
        if (share) {
          const outcome = await share({ contents, mimeType, filename });
          if (outcome === 'cancelled') return { ok: true, cancelled: true, message: '' };
          return { ok: true, message: `“${map.name || 'Untitled map'}” shared ✓` };
        }
        downloadFile(contents, mimeType, filename, format === 'json' ? { urlLifetimeMs: BACKUP_URL_LIFETIME_MS } : undefined);
      } catch {
        return { ok: false, message: EXPORT_FAILED };
      }
      return { ok: true, message: `“${map.name || 'Untitled map'}” exported ✓` };
    },

    /**
     * Adds the map from an exported file as a new map; the profile and other maps stay as they are.
     * A whole-account backup is restored into the account instead (store.restoreAccountBackup):
     * its maps and days come back and nothing is deleted.
     * confirmImport(kind) runs once the file is known to be readable.
     * → { ok: true, map, message } | { ok: false, message } | { ok: false, cancelled: true }
     */
    async importFromFile(file, { confirmImport = () => true } = {}) {
      let kind; let state;
      try {
        ({ kind, state } = await read(file));
      } catch (error) {
        return { ok: false, message: error?.message || UNREADABLE };
      }
      if (!(await confirmImport(kind))) return { ok: false, cancelled: true };
      try {
        if (kind === 'account') {
          const restored = store.restoreAccountBackup(state);
          const mapId = restored.activeMapId ?? Object.keys(state.maps)[0];
          return { ok: true, kind, map: mapId ? store.getMap(mapId) : null, message: BACKUP_RESTORED };
        }
        const map = store.importMapState(state);
        return { ok: true, map, message: `“${map.name || 'Untitled map'}” imported ✓` };
      } catch (error) {
        return { ok: false, message: error?.message || IMPORT_FAILED };
      }
    },
  };
}
