// store.js — Application state and persistence coordination
// ─────────────────────────────────────────────
// Owns the Store class and the singleton store instance.
// Active-map data is exposed through store.entries for compatibility.

import {
  ACTIVE_MAP_ID_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  createPersistence,
  MAPS_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
} from "./storage/local-storage-adapter.js";
import {
  CROSSABLE_ROW_IDS,
  MARKER_TYPES,
  emptyProfile,
  isPlainObject,
  normalizeApplicationData,
  normalizeCrossedChartTemps,
  normalizeCrossedRows,
  normalizeDayMarkers,
  normalizeMap,
  normalizeProfile,
  normalizeCycleSummaries,
} from "./data-validation.js";
import { parseBackup, parseMapBackup, serializeBackup, serializeMapBackup } from "./backup.js";
import { PROFILE_IDENTITY_FIELDS, pickMapSettings } from "./profile-options.js";
import { mergeAccountStates } from "./storage/state-merge.js";

/** Fired on `window` after cloud data from another device replaced or merged into the store. */
export const DATA_REPLACED_EVENT = "cycle:data-replaced";

const MAP_ID_RADIX = 36;
const RANDOM_FRACTION_PREFIX_LENGTH = 2;
const RANDOM_ID_SLICE_END = 8;

function clonePersistentState(state) {
  return JSON.parse(JSON.stringify(state));
}

export {
  ACTIVE_MAP_ID_STORAGE_KEY,
  CROSSABLE_ROW_IDS,
  LEGACY_STORAGE_KEY,
  MAPS_STORAGE_KEY,
  MARKER_TYPES,
  PROFILE_STORAGE_KEY,
  isPlainObject,
  normalizeCrossedChartTemps,
  normalizeCrossedRows,
  normalizeDayMarkers,
};

/* ─── store ───────────────────────────────── */

const sameName = (first, second) => {
  const left = String(first ?? "").trim().toLocaleLowerCase();
  return left !== "" && left === String(second ?? "").trim().toLocaleLowerCase();
};

/** True when an imported map was the exporter's own map and the exporter's name is this profile's. */
function isOwnExportedMap(sourceMap, profileSnapshot, profile) {
  return sourceMap.profileSnapshotLocked !== true && sameName(profileSnapshot?.name, profile?.name);
}

export class Store {
  constructor(persistence = createPersistence()) {
    this.persistence = persistence;
    this.selectedKey = null;
    this.selectedPointType = "temp";
    this.hoveredKey = null;

    this.month = new Date().getMonth();
    this.year = new Date().getFullYear();

    this.modal = this._emptyModal();

    this.horizontalCoverlineMode = false;
    this.verticalCoverlineMode = false;
    this.markerSelectionMode = false;
    this.crossCellSelectionMode = false;
    this.crossCellDraft = null;

  // visual guides only
    this.coverlines = {};

  // manually picked fertile window — one active range at a time
    this.fertileRange = { start: null, end: null };

  // person-level info, not tied to any single day
    this.profile = this._emptyProfile();

    this.activeMapId = null;
    this.maps = {};
    this.entries = {};

    this._load();
    this._durableState = clonePersistentState(this.getPersistentState());
    persistence.setExternalDataListener?.(data => this.adoptExternalState(data));
  }

  /**
   * Takes over data that the cloud adapter already holds (another device's newer version,
   * or a merge with it). Nothing is saved; the map on screen stays if it still exists.
   */
  adoptExternalState(data) {
    const next = clonePersistentState(data);
    const shown = this.activeMapId;
    if (shown && Object.hasOwn(next.maps, shown)) next.activeMapId = shown;
    this._applyRestoredState(next, { clearTransient: next.activeMapId !== shown });
    this._durableState = clonePersistentState(this.getPersistentState());
    if (typeof globalThis.dispatchEvent === "function") globalThis.dispatchEvent(new Event(DATA_REPLACED_EVENT));
  }

  /** Returns a blank profile state object. */
  _emptyProfile() {
    return emptyProfile();
  }

  /** Returns a blank modal state object. */
  _emptyModal() {
    return {
      temp: null,
      tempFactors: "",
      tempFactorsOther: "",
      measurementTime: "",
      measurementTimeEnabled: false,
      bleeding: "none",
      bleedingIntensity: "",
      sensation: "",

      stretch: false,
      visible: false,

      consistency: "",
      color: "",
      colorOther: "",

      sediment: false,
      marker: "",
      markers: normalizeDayMarkers(),
      isPeak: false,

      cervixFirmness: "",
      cervixHeight: "",
      cervixOpenness: "",

      markerColor: "blue",
      sex: false,
      other: "",
    };
  }

  _emptyMap(id, name = "") {
    return {
      id,
      name,
      createdAt: new Date().toISOString(),
      status: "open",
      closedAt: null,
      entries: {},
      coverlines: {},
      fertileRange: { start: null, end: null },
      profileSnapshot: { ...this.profile },
      profileSnapshotLocked: false,
    };
  }

  _safeParse(raw, fallback) {
    try {
      const parsed = raw ? JSON.parse(raw) : fallback;
      return isPlainObject(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  _normalizeProfile(profile) {
    return normalizeProfile(profile);
  }

  _isProfileComplete(profile = this.profile) {
    return profile?.setupCompleted === true;
  }

  _normalizeMap(map, fallbackId, fallbackName = "") {
    return normalizeMap(map, fallbackId, fallbackName);
  }

  _generateMapId() {
    return `map-${Date.now()}-${Math.random().toString(MAP_ID_RADIX).slice(RANDOM_FRACTION_PREFIX_LENGTH, RANDOM_ID_SLICE_END)}`;
  }

  _persistAll() {
    const nextState = this.getPersistentState();
    try {
      this.persistence.saveState(nextState);
      this._durableState = clonePersistentState(nextState);
    } catch (error) {
      // The adapter has already rolled storage back. Restore the matching
      // in-memory snapshot so an unsaved change is never presented as durable.
      if (this._durableState) {
        this._applyRestoredState(clonePersistentState(this._durableState), { clearTransient: false });
      } else {
        this._load({ skipMigration: true });
      }
      throw error;
    }
  }

  _clearTransientSelection() {
    this.selectedKey = null;
    this.hoveredKey = null;
  }

  _syncActiveMapState() {
    const activeMap = this.activeMapId ? this.maps[this.activeMapId] : null;
    this.entries = activeMap?.entries ?? {};
    this.coverlines = activeMap?.coverlines ?? {};
    this.fertileRange = activeMap?.fertileRange ?? { start: null, end: null };
  }

  _ensureActiveMap() {
    if (this.activeMapId && this.maps[this.activeMapId]) {
      this._syncActiveMapState();
      return;
    }

    const firstMapId = Object.keys(this.maps)[0] ?? null;
    this.activeMapId = firstMapId;
    this._syncActiveMapState();
  }

  _migrateLegacyData() {
    const raw = this.persistence.read(LEGACY_STORAGE_KEY);
    if (!raw || this.persistence.read(MAPS_STORAGE_KEY)) return false;

    const parsed = this._safeParse(raw, null);
    if (!parsed) return false;

    const legacyEntries = "entries" in parsed
      ? (isPlainObject(parsed.entries) ? parsed.entries : {})
      : parsed;

    const mapId = this._generateMapId();
    this.maps = {
      [mapId]: this._normalizeMap({
        id: mapId,
        name: "My cycle",
        createdAt: new Date().toISOString(),
        entries: legacyEntries,
        coverlines: parsed.coverlines,
        fertileRange: parsed.fertileRange,
      }, mapId, "My cycle"),
    };
    this.activeMapId = mapId;
    this.profile = this._normalizeProfile(parsed.profile);
    this._syncActiveMapState();
    this._persistAll();
    return true;
  }

  /** Loads profile + maps and migrates legacy single-map data if needed. */
  _load({ skipMigration = false } = {}) {
    const migrated = skipMigration ? false : this._migrateLegacyData();

    const rawProfile = this.persistence.read(PROFILE_STORAGE_KEY);
    const storedProfile = this._safeParse(rawProfile, null);
    const storedMaps = this._safeParse(this.persistence.read(MAPS_STORAGE_KEY), {});
    const storedActiveMapId = this.persistence.read(ACTIVE_MAP_ID_STORAGE_KEY);

    this.profile = this._normalizeProfile(storedProfile);
    if (isPlainObject(storedProfile) && storedProfile.setupCompleted !== false) {
      this.profile.setupCompleted = true;
    }
    this.maps = Object.fromEntries(
      Object.entries(storedMaps).map(([id, map]) => [id, this._normalizeMap(map, id, map?.name || "")]),
    );
    this.activeMapId = storedActiveMapId;

    this._ensureActiveMap();

    if (migrated) {
      this.persistence.remove(LEGACY_STORAGE_KEY);
    }
  }

  hasProfile() {
    return this._isProfileComplete();
  }

  getProfile() {
    return this.profile;
  }

  /**
   * Profile details for the active map: its own measurement settings, with the current
   * account name for the user's own maps and the author's details for imported maps.
   */
  getActiveMapProfile() {
    const map = this.activeMapId ? this.maps[this.activeMapId] : null;
    if (!map?.profileSnapshot) return this.profile;
    return map.profileSnapshotLocked ? map.profileSnapshot : this._ownMapSnapshot(map.profileSnapshot);
  }

  /** The current account identity combined with a map's own measurement settings. */
  _ownMapSnapshot(settingsSource) {
    const identity = Object.fromEntries(PROFILE_IDENTITY_FIELDS.map(field => [field, this.profile[field] ?? ""]));
    return { ...identity, ...pickMapSettings(settingsSource) };
  }

  /** Settings to suggest for a new map: those of the newest own map, or legacy profile values. */
  lastMapSettings() {
    const latest = Object.values(this.maps)
      .filter(map => !map.profileSnapshotLocked && map.profileSnapshot)
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))[0];
    return pickMapSettings(latest?.profileSnapshot ?? this.profile);
  }

  /** Changes the measurement settings of one of the user's own maps. Imported maps stay read-only. */
  updateMapSettings(mapId, settings) {
    const map = this.maps[mapId];
    if (!map || map.profileSnapshotLocked) return false;
    this.maps[mapId] = { ...map, profileSnapshot: this._ownMapSnapshot(settings) };
    this._persistAll();
    return true;
  }

  /** Returns all state required to restore the application. */
  getPersistentState() {
    const maps = { ...this.maps };
    if (this.activeMapId && maps[this.activeMapId]) {
      maps[this.activeMapId] = {
        ...maps[this.activeMapId],
        entries: this.entries,
        coverlines: this.coverlines,
        fertileRange: this.fertileRange,
      };
    }
    return { profile: this.profile, maps, activeMapId: this.activeMapId };
  }

  createBackup(exportedAt) {
    return serializeBackup(this.getPersistentState(), exportedAt);
  }

  /** Creates a portable backup containing one selected map and its profile context. */
  createMapBackup(mapId, exportedAt) {
    const state = this.getPersistentState();
    const map = Object.hasOwn(state.maps, mapId) ? state.maps[mapId] : null;
    if (!map) throw new Error("The selected map no longer exists.");
    return serializeMapBackup({ ...map, id: mapId }, {
      accountProfile: state.profile, active: state.activeMapId === mapId, exportedAt,
    });
  }

  validateBackup(json) {
    return parseBackup(json);
  }

  _applyRestoredState(nextState, { clearTransient = true } = {}) {
    this.profile = nextState.profile;
    this.maps = nextState.maps;
    this.activeMapId = nextState.activeMapId;
    if (clearTransient) this._clearTransientSelection();
    this._syncActiveMapState();
  }

  /** Replaces persisted state only after complete validation and successful storage. */
  restoreBackup(json) {
    const nextState = parseBackup(json);
    this.persistence.saveState(nextState);
    this._applyRestoredState(nextState);
    this._durableState = clonePersistentState(this.getPersistentState());
    return this.getPersistentState();
  }

  /**
   * Restores a whole-account backup (e.g. the one downloaded before loading the cloud version)
   * into the current data: its maps and days are added, the backup's version wins where both
   * differ, and nothing that exists only now is deleted. The shown map stays.
   */
  restoreAccountBackup(state) {
    const backup = normalizeApplicationData(state, { strict: true });
    const current = this.getPersistentState();
    const merged = normalizeApplicationData(mergeAccountStates(null, backup, current), { strict: true });
    if (current.activeMapId && Object.hasOwn(merged.maps, current.activeMapId)) merged.activeMapId = current.activeMapId;
    this.persistence.saveState(merged);
    this._applyRestoredState(merged, { clearTransient: false });
    this._durableState = clonePersistentState(this.getPersistentState());
    return merged;
  }

  /** Adds one shared-map backup without replacing the recipient's profile or maps. */
  importMapBackup(json) {
    return this.importMapState(parseMapBackup(json));
  }

  /** Adds an already parsed single-map backup state (validated again before storage). */
  importMapState(state) {
    const importedState = normalizeApplicationData(state, { strict: true });
    const importedMaps = Object.values(importedState.maps);
    if (importedMaps.length !== 1) throw new Error("A shared-map backup must contain exactly one map.");
    const sourceMap = importedMaps[0];
    const mapId = Object.hasOwn(this.maps, sourceMap.id) ? this._generateMapId() : sourceMap.id;
    const profileSnapshot = sourceMap.profileSnapshot || importedState.profile;
    const importedMap = {
      ...sourceMap,
      id: mapId,
      status: "closed",
      profileSnapshot,
      // A map exported from this person's own account comes back as theirs: editable and part
      // of their cycle history. Anyone else's map, or one that was already someone else's, stays read-only.
      profileSnapshotLocked: !isOwnExportedMap(sourceMap, profileSnapshot, this.profile),
    };
    const currentState = this.getPersistentState();
    const nextState = {
      profile: currentState.profile,
      maps: { ...currentState.maps, [mapId]: importedMap },
      activeMapId: currentState.activeMapId,
    };

    this.persistence.saveState(nextState);
    this.maps = nextState.maps;
    this._durableState = clonePersistentState(this.getPersistentState());
    return this.getMap(mapId);
  }

  restoreData(data) {
    const nextState = normalizeApplicationData(data, { strict: true });
    this.persistence.saveState(nextState);
    this._applyRestoredState(nextState);
    this._durableState = clonePersistentState(this.getPersistentState());
  }

  saveProfile(profile) {
    // The profile form edits identity only; earlier measurement values stay as defaults for new maps.
    this.profile = {
      ...this._normalizeProfile({ ...this.profile, ...profile }),
      setupCompleted: true,
    };
    this._persistAll();
  }

  listMaps() {
    return Object.values(this.maps)
      .map(map => this._normalizeMap(map, map.id, map.name))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  getMap(mapId) {
    return Object.hasOwn(this.maps, mapId) ? this._normalizeMap(this.maps[mapId], mapId, this.maps[mapId].name) : null;
  }

  createMap(name, settings = this.lastMapSettings()) {
    const mapId = this._generateMapId();
    const map = { ...this._emptyMap(mapId, name.trim()), profileSnapshot: this._ownMapSnapshot(settings) };
    this.maps[mapId] = map;
    this.activeMapId = mapId;
    this._clearTransientSelection();
    this._syncActiveMapState();
    this._persistAll();
    return map;
  }

  saveMapEntries(mapId, entries) {
    if (!this.maps[mapId]) return;
    this.maps[mapId].entries = entries;
    if (this.activeMapId === mapId) {
      this.entries = this.maps[mapId].entries;
    }
    this._persistAll();
  }

  saveCycleSummaries(mapId, summaries) {
    if (!this.maps[mapId]) throw new Error('The selected map no longer exists.');
    const normalized = normalizeCycleSummaries(summaries, true);
    this.maps[mapId] = { ...this.maps[mapId], cycleSummaries: normalized };
    this._persistAll();
  }

  renameMap(mapId, name) {
    if (!this.maps[mapId]) return false;
    const nextName = String(name ?? "").trim();
    if (!nextName) return false;

    this.maps[mapId] = {
      ...this.maps[mapId],
      name: nextName,
    };

    this._persistAll();
    return true;
  }

  /** Adds an independent open copy of a map, including the active map's unsaved-to-list state. */
  duplicateMap(mapId, name) {
    const source = this.getPersistentState().maps[mapId];
    const nextName = String(name ?? "").trim();
    if (!source || !nextName) return null;
    const copyId = this._generateMapId();
    const copy = {
      ...clonePersistentState(source),
      id: copyId,
      name: nextName,
      createdAt: new Date().toISOString(),
      status: "open",
      closedAt: null,
    };
    this.maps[copyId] = this._normalizeMap(copy, copyId, nextName);
    this._persistAll();
    return this.maps[copyId];
  }

  deleteMap(mapId) {
    if (!this.maps[mapId]) return false;
    delete this.maps[mapId];

    if (this.activeMapId === mapId) {
      this.activeMapId = null;
      this._clearTransientSelection();
      this._syncActiveMapState();
    }

    this._persistAll();
    return true;
  }

  /** A copy of a map that can bring it back after deletion (null when there is no such map). */
  snapshotMap(mapId) {
    if (!Object.hasOwn(this.maps, mapId)) return null;
    return { map: clonePersistentState(this.maps[mapId]), wasActive: this.activeMapId === mapId };
  }

  /** Puts a deleted map back. It becomes active again only if nothing else has been made active since. */
  restoreMap(snapshot) {
    const map = snapshot?.map;
    if (!map?.id || Object.hasOwn(this.maps, map.id)) return false;
    this.maps[map.id] = this._normalizeMap(clonePersistentState(map), map.id, map.name);
    if (snapshot.wasActive && !this.activeMapId) {
      this.activeMapId = map.id;
      this._clearTransientSelection();
      this._syncActiveMapState();
    }
    this._persistAll();
    return true;
  }

  getActiveMapId() {
    return this.activeMapId;
  }

  setActiveMapId(mapId) {
    if (!Object.hasOwn(this.maps, mapId)) return false;
    this.maps[mapId] = {
      ...this.maps[mapId],
      status: "open",
      closedAt: null,
    };
    this.activeMapId = mapId;
    this._clearTransientSelection();
    this._syncActiveMapState();
    this._persistAll();
    return true;
  }

  getActiveMap() {
    return this.activeMapId ? this.getMap(this.activeMapId) : null;
  }

  hasOpenActiveMap() {
    const map = this.getActiveMap();
    return Boolean(map && map.status !== "closed");
  }

  closeActiveMap() {
    if (!this.activeMapId || !this.maps[this.activeMapId]) return null;

    this.save();
    const closedMap = {
      ...this.maps[this.activeMapId],
      status: "closed",
      closedAt: new Date().toISOString(),
    };
    this.maps[this.activeMapId] = closedMap;
    this.activeMapId = null;
    this._clearTransientSelection();
    this._syncActiveMapState();
    this._persistAll();
    return closedMap;
  }

  /** Persists current entries through the configured storage adapter. */
  save() {
    if (this.activeMapId && this.maps[this.activeMapId]) {
      const activeMap = this.maps[this.activeMapId];
      this.maps[this.activeMapId] = {
        ...activeMap,
        entries: this.entries,
        coverlines: this.coverlines,
        fertileRange: this.fertileRange,
        // Own maps keep their measurement settings; only the account identity is refreshed.
        profileSnapshot: activeMap.profileSnapshotLocked
          ? activeMap.profileSnapshot
          : this._ownMapSnapshot(activeMap.profileSnapshot ?? this.profile),
      };
    }

    this._persistAll();
  }

  beginCrossCellSelection() {
    this.crossCellDraft = Object.fromEntries(
      Object.entries(this.entries).map(([key, entry]) => [key, normalizeCrossedChartTemps(entry.crossedChartTemps)]),
    );
    this.crossCellSelectionMode = true;
  }

  toggleCrossedCell(key, temp) {
    const normalizedTemp = normalizeCrossedChartTemps([temp])[0];
    if (!this.crossCellSelectionMode || normalizedTemp == null) return;
    const temps = new Set(this.crossCellDraft?.[key] || []);
    if (temps.has(normalizedTemp)) temps.delete(normalizedTemp);
    else temps.add(normalizedTemp);
    this.crossCellDraft[key] = [...temps];
  }

  commitCrossCellSelection() {
    if (!this.crossCellSelectionMode) return;
    const draft = Object.fromEntries(
      Object.entries(this.crossCellDraft || {}).map(([key, temps]) => [key, [...temps]]),
    );
    Object.entries(draft).forEach(([key, temps]) => {
      const crossedChartTemps = normalizeCrossedChartTemps(temps);
      if (!this.entries[key] && crossedChartTemps.length === 0) return;
      this.entries[key] = { ...(this.entries[key] || {}), crossedChartTemps };
    });
    this.cancelCrossCellSelection();
    try {
      this.save();
    } catch (error) {
      this.crossCellDraft = draft;
      this.crossCellSelectionMode = true;
      throw error;
    }
  }

  cancelCrossCellSelection() {
    this.crossCellSelectionMode = false;
    this.crossCellDraft = null;
  }

  /** Clears all data and resets state to defaults. */
  reset() {
    this.persistence.clear();
    this.maps        = {};
    this.activeMapId = null;
    this.entries     = {};
    this.selectedKey = null;
    this.hoveredKey  = null;
    const now        = new Date();
    this.month       = now.getMonth();
    this.year        = now.getFullYear();

    this.horizontalCoverlineMode = false;
    this.verticalCoverlineMode   = false;
    this.markerSelectionMode     = false;
    this.crossCellSelectionMode = false;
    this.crossCellDraft          = null;
    this.coverlines              = {};
    this.fertileRange            = { start: null, end: null };
    this.profile                 = this._emptyProfile();
    this.selectedPointType       = "temp";
    this.modal = this._emptyModal();
    this._durableState = clonePersistentState(this.getPersistentState());
  }

  resetModal() {
    this.modal = this._emptyModal();
  }

  updateEntry(key, patch) {
    if (!key || !isPlainObject(patch)) return null;
    this.entries[key] = {
      ...(this.entries[key] || {}),
      ...patch,
    };
    return this.entries[key];
  }
}

/* ─── singleton ───────────────────────────── */

export const store = new Store();
