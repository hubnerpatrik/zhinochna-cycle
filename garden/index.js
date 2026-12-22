// garden/index.js — lazy entry of Variant D, imported only while D is active.
// ─────────────────────────────────────────────
// Variant D is the spring garden (garden/spring/, ported 1:1 from the "copilot try"
// prototype): one continuous canvas over the active map's screen. It reads and writes the
// active map through the classic save path (garden/spring/records.js). Its JS and CSS are a
// separate chunk, so the classic app never downloads any of it.

import '../styles/spring/index.css';
import { setUiVariant } from '../ui-variant.js';
import { onLanguageChange, setLanguage } from '../i18n.js';
import { attachShell } from '../ui/variant-bridge.js';
import { store } from '../store.js';
import { readEntries } from './spring/records.js';
import { createSpringStage } from './spring/stage.js';

/** Starts Variant D for this page. */
export function startGarden({ document = globalThis.document } = {}) {
  const root = document.documentElement;
  let host = null;
  let stage = null;
  let stageMapId = null;

  const shows = () => root.classList.contains('d-active')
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
    if (!stage) stage = build();
    else stage.resume();
  }

  // Another map (opened after an import) goes through the router, like My Maps' "Open":
  // the route update rebuilds the garden for it.
  const openMap = mapId => host?.navigate({ screen: 'active-map', params: new URLSearchParams({ map: mapId }) }, { replace: true });

  const build = (initialNav = null) => createSpringStage({
    root: document.body, readEntries, mapId: stageMapId, initialNav,
    mapFiles: host?.mapFiles ?? null,
    getMap: () => store.getMap(stageMapId),
    onOpenMap: openMap,
    onClassic: () => setUiVariant('classic'),
    onLanguage: code => setLanguage(code),
  });

  // Every scene writes its words when it is built: a new language rebuilds the stage where the
  // visitor stands (scene, month, day), like the classic app re-renders its screens.
  onLanguageChange(() => {
    if (!stage) return;
    const here = stage.nav.get();
    const suspended = stage.el.hidden;
    stage.destroy();
    stage = build(here);
    if (suspended) stage.suspend();
  });

  attachShell({
    connect(value) { host = value; sync(); },
    update: sync,
    // The garden covers the classic calendar, rows and chart, so render() may skip them.
    coversStage: () => shows() && host?.currentRoute()?.screen === 'active-map',
  });
}
