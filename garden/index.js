// garden/index.js — lazy entry of Variant D, imported only while D is active.
// ─────────────────────────────────────────────
// Variant D is the spring garden (garden/spring/, ported 1:1 from the "copilot try"
// prototype): one continuous canvas over the active map's screen. It reads and writes the
// active map through the classic save path (garden/spring/records.js). Its JS and CSS are a
// separate chunk, so the classic app never downloads any of it.

import '../styles/spring/index.css';
import { dFontPreloads, setUiVariant } from '../ui-variant.js';
import { D_DESKTOP_QUERY } from '../core.js';
import { attachShell } from '../ui/variant-bridge.js';
import { store } from '../store.js';
import { readEntries } from './spring/records.js';
import { createSpringStage } from './spring/stage.js';

const LANGUAGE_STORAGE_KEY = 'cycle-app-language';

function storedLanguage(storage) {
  try { return storage?.getItem(LANGUAGE_STORAGE_KEY) ?? null; } catch { return null; }
}

/** Starts Variant D for this page. Returns the critical font files it warmed. */
export function startGarden({ document = globalThis.document, storage = globalThis.localStorage } = {}) {
  const root = document.documentElement;
  let host = null;
  let stage = null;
  let stageMapId = null;

  const shows = () => root.classList.contains('d-desktop')
    && host?.currentRoute()?.screen === 'active-map'
    && Boolean(host?.hasActiveMap?.() ?? true);

  // A narrowed window or another screen only suspends the garden, so the visitor comes back
  // to the same scene; another map starts a fresh garden.
  function sync() {
    if (!shows()) {
      stage?.suspend();
      return;
    }
    const mapId = store.getActiveMapId?.() ?? null;
    if (stage && mapId !== stageMapId) {
      stage.destroy();
      stage = null;
    }
    stageMapId = mapId;
    if (!stage) stage = createSpringStage({ root: document.body, readEntries, onClassic: () => setUiVariant('classic') });
    else stage.resume();
  }

  attachShell({
    connect(value) { host = value; sync(); },
    update: sync,
    // The garden covers the classic calendar, rows and chart, so render() may skip them.
    coversStage: () => shows() && host?.currentRoute()?.screen === 'active-map',
  });
  globalThis.matchMedia?.(D_DESKTOP_QUERY).addEventListener?.('change', () => {
    sync();
    if (!shows() && host?.currentRoute()?.screen === 'active-map') host.render?.();
  });
  return dFontPreloads(storedLanguage(storage));
}
