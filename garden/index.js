// garden/index.js — lazy entry of Variant D, imported only while D is active.
// ─────────────────────────────────────────────
// Variant D is the spring garden (garden/spring/, ported 1:1 from the "copilot try"
// prototype): one continuous canvas over the app's screens. It reads and writes the
// active map through the classic save path (garden/spring/records.js). Its JS and CSS are a
// separate chunk, so the classic app never downloads any of it.

import '../styles/spring/index.css';
import { setUiVariant } from '../ui-variant.js';
import { switchLook } from '../ui/look-switch.js';
import { onLanguageChange, setLanguage } from '../i18n.js';
import { attachShell, currentAccount, detachShell } from '../ui/variant-bridge.js';
import { DATA_REPLACED_EVENT, store } from '../store.js';
import { gardenShowsRoute, isProfileSetup } from './first-run.js';
import { readEntries } from './spring/records.js';
import { createSpringStage } from './spring/stage.js';
import { showToast } from './spring/day-dialogs.js';
import { DATA_REPAIRED_EVENT, DATA_REPAIRED_MESSAGE } from '../storage/cloud-storage-adapter.js';

/** Starts Variant D for this page. Returns stop(), which takes it down again (switch to classic). */
export function startGarden({ document = globalThis.document } = {}) {
  const root = document.documentElement;
  let host = null;
  let stage = null;

  // The garden is the whole app in D (first-run.js): title screen = Home, line of flowers = My Maps,
  // first profile setup = a welcome sheet over the title screen.
  const shows = () => root.classList.contains('d-active') && gardenShowsRoute(host?.currentRoute());

  // Saving the welcome sheet hands the route back to the router, which leaves profile-setup.
  const finishProfileSetup = () => host?.navigate('home', { replace: true });
  const welcomeIfNew = (draft = null) => {
    if (isProfileSetup(host?.currentRoute())) stage?.welcome({ onDone: finishProfileSetup, draft });
  };

  // A suspended stage keeps the visitor's scene for when it shows again.
  // The garden lists every map, so another active map keeps the stage: it re-reads the
  // records and moves to that map's flower (stage refresh).
  function sync() {
    if (!shows()) {
      stage?.suspend();
      hideClassic(false);
      return;
    }
    if (!stage) stage = build();
    else stage.resume();
    hideClassic(true);
    welcomeIfNew();
  }

  // The classic screens stay in the page under the stage (the garden borrows their editors), so
  // while the garden shows they must be out of the Tab order and the screen reader's reach.
  // The sign-in lifecycle (bootstrap.js) wakes the classic page after a session check, so while the
  // garden shows, an observer puts it back to sleep.
  let classicGuard = null;
  function hideClassic(hidden) {
    const classic = document.getElementById('trackerApp');
    classicGuard?.disconnect();
    classicGuard = null;
    if (!classic) return;
    classic.inert = hidden;
    if (!hidden || typeof MutationObserver !== 'function') return;
    classicGuard = new MutationObserver(() => { if (!classic.inert) classic.inert = true; });
    classicGuard.observe(classic, { attributes: true, attributeFilter: ['inert'] });
  }

  // Opening a map (another flower, a new map, an import's "Open map") goes through the router,
  // like My Maps' "Open", so history and the URL follow it; the stage then refreshes itself.
  const openMap = mapId => host?.navigate({ screen: 'active-map', params: new URLSearchParams({ map: mapId }) }, { replace: true });
  // A map closed or deleted in the garden leaves the active-map route for My Maps (= the garden line).
  const leaveMap = () => host?.navigate('my-maps', { replace: true });

  const build = (initialNav = null) => createSpringStage({
    root: document.body, readEntries, initialNav,
    mapFiles: host?.mapFiles ?? null,
    getMap: (mapId = store.getActiveMapId()) => store.getMap(mapId),
    onOpenMap: openMap,
    onLeaveMap: leaveMap,
    onClassic: button => switchLook(() => setUiVariant('classic'), { from: button }),
    onLanguage: code => setLanguage(code),
    account: currentAccount,
  });

  // Every scene writes its words when it is built: a new language rebuilds the stage where the
  // visitor stands (scene, month, day), like the classic app re-renders its screens.
  // A welcome sheet open at that moment comes back with what was typed in it.
  const stopLanguage = onLanguageChange(() => {
    if (!stage) return;
    const here = stage.nav.get();
    const suspended = stage.el.hidden;
    const draft = stage.welcomeDraft();
    stage.destroy();
    stage = build(here);
    if (suspended) stage.suspend();
    else welcomeIfNew(draft);
  });

  const shell = {
    connect(value) { host = value; sync(); },
    update: sync,
    // The garden covers the classic calendar, rows and chart, so render() may skip them.
    coversStage: () => shows() && host?.currentRoute()?.screen === 'active-map',
  };
  attachShell(shell);

  // Another device's data reached the store: the stage re-reads its records where the visitor is.
  const onDataReplaced = () => stage?.refresh();
  window.addEventListener(DATA_REPLACED_EVENT, onDataReplaced);
  // Readings the cloud refused were moved into day notes: a toast that stays a while.
  const onDataRepaired = () => { if (stage) showToast(stage.el, DATA_REPAIRED_MESSAGE, { error: true, duration: 15000 }); };
  window.addEventListener(DATA_REPAIRED_EVENT, onDataRepaired);

  return function stop() {
    stopLanguage();
    window.removeEventListener(DATA_REPLACED_EVENT, onDataReplaced);
    window.removeEventListener(DATA_REPAIRED_EVENT, onDataRepaired);
    stage?.destroy();
    stage = null;
    hideClassic(false);
    // The classic screens draw again where the visitor is (the bridge asks the app to re-render).
    detachShell(shell);
  };
}
