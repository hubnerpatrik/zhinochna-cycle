// garden/spring/stage.js — the one continuous canvas (port of the prototype's pages/home.tsx).
// ─────────────────────────────────────────────
// Owns scene order, keyboard, wheel, focus-follow and the scene wipes;
// scenes only draw themselves and report intent. Layers (z): 0 backdrop, 10 garden,
// 15 pluck splash, 20 title / bloom, 25 tear splash, 30 day page, 35 chart, 45 sweep, 50 HUD.
// A scene is created when the prototype would mount it and leaves (its exit motion) when
// it would unmount, like AnimatePresence.

import { themePreference, applyGardenTheme } from './theme.js';
import { applyThemeColor, createInstallOffer, takeLaunchAction } from './phone.js';
import { getLocale, t } from '../../i18n.js';
import { daysInMonth, monthKeyOf, todayKey } from './dates.js';
import { ADD_MAP_KEY, createYearWall, mapFirstMonth, mapYear, yearMarks, yearStepKey, mapInfo, mapName, monthInfo, paintTone, walkBounds } from './garden-model.js';
import { bloomLayout } from './geometry.js';
import { MENU_ACCENTS, TONE_COLORS } from './palette.js';
import { prefersReducedMotion } from './motion.js';
import { readViewport } from './viewport.js';
import { createNavStore, onlyChartCycleNoted, onlyFocusDayMoved } from './nav-store.js';
import { createNavHistory, restorableNav } from './nav-history.js';
import { createSharedLayout } from './shared-layout.js';
import { createGardenDefs } from './atl.js';
import { createSpringBackdrop } from './spring-backdrop.js';
import { createGardenScene } from './garden-scene.js';
import { createTitleScreen } from './title-screen.js';
import { createMonthBloom } from './month-bloom.js';
import { createDayParchment } from './day-parchment.js';
import { createChartPage } from './chart-page.js';
import { createSceneWipe } from './scene-wipe.js';
import { createYearCross } from './year-cross.js';
import { createHud } from './hud.js';
import { createTips } from './tips.js';
import { createProfileDialog } from './profile-dialog.js';
import { createDataSheet } from './data-sheet.js';
import {
  RECORDS_CHANGED, activeMapId, closeGardenMap, createGardenMap, deleteGardenMap, readMaps, recordsSignature,
  renameGardenMap, reopenGardenMap, restoreGardenMap,
} from './records.js';
import { openMapMenu, openMapSheet } from './map-dialogs.js';
import { createMapActions } from './map-actions.js';
import { confirmDialog, showToast } from './day-dialogs.js';
import { createSyncNote } from './sync-note.js';
import { installSelectMenus } from './select-menu.js';
import { installClassicTimePickerUnderlines } from './time-picker.js';
import { attachSwipe, installSheetDrag } from './swipe.js';
import { installPhoneSheets } from './phone-sheets.js';
import { haptic } from './haptics.js';

const WHEEL_STEP = 100;
/** The month chart is live again (Patrik, 2026-12-21); it is reached only through "Graph ›" in a month. */
const CHART_READY = true;

function layer(z, { passThrough = false } = {}) {
  const el = document.createElement('div');
  el.className = `gs-layer gs-z-${z}${passThrough ? ' gs-pass' : ''}`;
  return el;
}

/** A mounted-or-not scene slot: mount(create) once, update(props), unmount() plays its exit. */
function slot(parent) {
  let current = null;
  return {
    get scene() { return current; },
    sync(shouldMount, create, props) {
      if (shouldMount) {
        if (!current) {
          current = create(props);
          parent.append(current.el);
        } else current.update(props);
        return;
      }
      if (!current) return;
      const leaving = current;
      current = null;
      Promise.resolve(leaving.leave?.()).finally(() => leaving.el.remove());
    },
  };
}

/**
 * Mounts the garden stage into `root`. Returns { el, nav, refresh(), suspend(), resume(), destroy() }.
 * onOpenMap(mapId) makes a map the active one the way the app does (route + store), synchronously.
 * onLeaveMap() moves the app off a map that was closed or deleted here (route to My Maps).
 */
export function createSpringStage({
  root = document.body, readEntries, onClassic, onLanguage, initialNav = null,
  mapFiles = null, getMap = () => null, onOpenMap = () => {}, onLeaveMap = () => {}, account = () => null,
} = {}) {
  let maps = readMaps();
  let mapId = activeMapId();
  const activeFirstMonth = () => { const map = maps.find(m => m.id === mapId); return map ? mapFirstMonth(map) : null; };
  // A reload stands the visitor where the page was (the browser keeps the history entry);
  // a rebuild (a new language) passes its own place.
  const restored = initialNav ?? restorableNav(globalThis.history?.state?.garden, {
    mapIds: maps.map(m => m.id), activeMapId: mapId, today: todayKey(),
  });
  const nav = createNavStore({ initial: restored, gardenKeys: () => [...maps.map(m => m.id), ADD_MAP_KEY], firstMonth: activeFirstMonth });
  if (!nav.get().focusMap) nav.set({ focusMap: mapId });
  // Browser Back / the phone's back gesture walk the scenes (started and stopped with the keys).
  const navHistory = createNavHistory({ nav });
  const layout = createSharedLayout();
  // Leaving the day page some other way than Back (a new language, Classic view, Sign out)
  // asks the page's guard (unsaved edits) first.
  const mayLeaveDay = async () => {
    const { scene, dayGuard } = nav.get();
    return !(scene === 'day' && dayGuard) || dayGuard();
  };
  const changeLanguage = async code => {
    if (await mayLeaveDay()) onLanguage?.(code);
  };
  const toClassic = onClassic ? async button => { if (await mayLeaveDay()) onClassic(button); } : null;
  // Download and import need the app's map files; without them (no host yet) the HUD leaves import out.
  let dataSheet = null;
  const onImport = mapFiles ? options => dataSheet?.importMap(options) : null;
  // First-run tips: a card the first time each scene opens; Settings hides or restarts them.
  let tips = null;
  const tipsControl = {
    enabled: () => tips?.enabled() ?? false,
    toggle() {
      const on = !tips.enabled();
      tips.setEnabled(on);
      if (on) tips.sceneChanged(nav.get().scene);
    },
  };
  // Dark or light look (theme.js), a device preference shared with the sign-in look.
  const themePref = themePreference();
  applyGardenTheme(themePref.get());
  // The phone's status bar wears the same look (phone.js).
  applyThemeColor(themePref.get());
  // The HUD tag and the Settings row both switch it, so each follows the other's change.
  const themeListeners = new Set();
  const theme = {
    get: () => themePref.get(),
    toggle() {
      const next = themePref.toggle();
      applyGardenTheme(next);
      applyThemeColor(next);
      themeListeners.forEach(listener => listener(next));
      return next;
    },
    subscribe(listener) { themeListeners.add(listener); return () => themeListeners.delete(listener); },
  };
  const ctx = { nav, layout, onClassic: toClassic, mayLeave: mayLeaveDay, onLanguage: changeLanguage, onImport, account, tips: tipsControl, theme, install: createInstallOffer() };

  const stage = document.createElement('main');
  stage.id = 'garden-stage';
  stage.className = 'gs-stage';
  stage.tabIndex = -1;
  stage.dataset.gardenStage = '';
  stage.dataset.ambient = 'running';

  const backdropLayer = layer(0, { passThrough: true });
  const gardenLayer = layer(10);
  const pluckSplashLayer = layer(15, { passThrough: true });
  const frontLayer = layer(20, { passThrough: true });
  const tearSplashLayer = layer(25, { passThrough: true });
  const dayLayer = layer(30, { passThrough: true });
  const chartLayer = layer(35, { passThrough: true });
  const sweepLayer = layer(45, { passThrough: true });
  const yearLayer = layer(22, { passThrough: true });
  stage.append(createGardenDefs().el, backdropLayer, gardenLayer, pluckSplashLayer, frontLayer, yearLayer, tearSplashLayer, dayLayer, chartLayer, sweepLayer);

  let viewport = readViewport();
  let entries = readEntries();
  const backdrop = createSpringBackdrop({ scene: nav.get().scene, viewport });
  backdropLayer.append(backdrop.el);
  const hud = createHud(ctx, nav.get());
  // First in the stage: the skip link and the header come before the scenes in Tab and reading order.
  stage.prepend(hud.el);
  // Cloud sync warnings: the classic status panel sits under the stage.
  const syncNote = createSyncNote();
  stage.append(syncNote.el);
  const profile = createProfileDialog(stage);
  tips = createTips(stage);
  if (mapFiles) dataSheet = createDataSheet(stage, { mapFiles, getMap, onOpenMap });
  // Every <select> in the garden and its dialogs opens a painted list, not the system drop-down.
  const uninstallSelects = installSelectMenus(document);
  // The classic hour/minute drums in the dialogs get the garden's swathe too.
  const uninstallTimePickers = installClassicTimePickerUnderlines(document);
  root.append(stage);

  const garden = slot(gardenLayer);
  const title = slot(frontLayer);
  const bloom = slot(frontLayer);
  const day = slot(dayLayer);
  const chart = slot(chartLayer);

  let wheelAcc = 0;
  let focusTimer = 0;

  const accentOf = month => TONE_COLORS[monthInfo(month, entries).tone].accent;

  // ── maps ──
  const { openMap, addMap, downloadMap, editMap } = createMapActions({
    maps: () => maps,
    mapId: () => mapId,
    records: {
      activeMapId, createGardenMap, renameGardenMap, closeGardenMap, reopenGardenMap, deleteGardenMap, restoreGardenMap,
    },
    ui: {
      confirm: confirmDialog,
      toast: (message, options) => showToast(stage, message, options),
      mapSheet: openMapSheet,
      mapMenu: openMapMenu,
      download: mapFiles ? (id, { back = false } = {}) => dataSheet?.download(id, { back }) : undefined,
    },
    nav,
    refresh: () => refresh(),
    focusScene: scene => focusScene(scene),
    focusAfterStep: () => focusAfterStep(),
    onOpenMap,
    onLeaveMap,
    t,
  });

  // ── petal → page ──
  // The petal stays on the flower (Patrik, 2026-12-21): the page pins its own copy to the card.
  function openDayPage(dateKey, returnTo = null) {
    if (dateKey > todayKey()) return;
    nav.openDayPage(dateKey, returnTo);
  }

  async function back() {
    if (nav.get().scene === 'day') {
      const guard = nav.get().dayGuard;
      if (guard && !(await guard())) return;
    }
    if (!navHistory.back()) nav.back();
  }

  /** Today's petal of the active map; without one, the garden line (its plus) instead. */
  const goToToday = () => (mapId ? nav.goToToday(mapId) : nav.enterGarden());

  // ── scene-change paint ──
  function wipe(before, scene) {
    if (before === scene || prefersReducedMotion()) return;
    const accent = accentOf(nav.get().openMonth ?? monthKeyOf(todayKey()));
    let host = null;
    let shot = null;
    if (before === 'title' || scene === 'title') {
      host = sweepLayer;
      shot = { kind: 'sweep', direction: scene === 'title' ? -1 : 1, color: scene === 'title' ? MENU_ACCENTS[3].fill : MENU_ACCENTS[0].fill };
    } else if (before === 'garden' && scene === 'month') {
      const l = bloomLayout(viewport.width, viewport.height, viewport.compact);
      host = pluckSplashLayer;
      shot = { kind: 'splash', direction: 1, color: accent, x: l.hx - l.R * 0.45, y: l.hy };
    } else if (before === 'month' && scene === 'day') {
      host = tearSplashLayer;
      shot = { kind: 'splash', direction: 1, color: accent, x: viewport.width * 0.62, y: viewport.height * 0.45 };
    }
    if (!host) return;
    host.replaceChildren();
    const effect = createSceneWipe({ shot: { id: Date.now(), width: viewport.width, height: viewport.height, ...shot }, onDone: () => effect.el.remove() });
    host.append(effect.el);
  }

  function focusScene(scene) {
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      const { focusMap, focusDay } = nav.get();
      const selector = scene === 'title' ? '[data-title-item]'
        : scene === 'garden' ? `[data-garden-key="${CSS.escape(focusMap ?? '')}"]`
          : scene === 'month' ? `[data-day-button="${focusDay}"]`
            : scene === 'chart' ? '.dc-scroll'
              : '[data-parchment-start]';
      stage.querySelector(selector)?.focus({ preventScroll: true });
    }, scene === 'day' ? 560 : 280);
  }

  // The classic editors the chart opens wear its paper (chart.css html.gs-chart-open). A class
  // instead of body:has(): a :has() on body re-checks the whole page on every DOM insertion.
  function syncChartClass() {
    document.documentElement.classList.toggle('gs-chart-open', !stage.hidden && nav.get().scene === 'chart');
  }

  /** Everything but the month flower: stage attributes, backdrop, HUD, garden line and title. */
  function renderAround(s, common, map) {
    stage.dataset.ambient = s.ambientPaused ? 'paused' : 'running';
    stage.dataset.scene = s.scene;
    syncChartClass();
    backdrop.update({ scene: s.scene, viewport });
    hud.update({ ...s, mapName: map ? mapName(map) : '' });

    const pluckedKey = s.scene === 'title' || s.scene === 'garden' ? null : s.openMap;
    garden.sync(s.scene !== 'title', props => createGardenScene(ctx, props), {
      viewport,
      maps,
      activeMapId: mapId,
      focusKey: s.focusMap,
      pluckedKey,
      dimmed: s.scene === 'month' || s.scene === 'day' || s.scene === 'chart',
      onFocus: key => nav.setFocusMap(key),
      onOpen: id => void openMap(id),
      onAdd: () => void addMap(),
      onEditMap: id => void editMap(id),
      onDownloadMap: mapFiles ? id => downloadMap(id) : null,
    });
    title.sync(s.scene === 'title', props => createTitleScreen(ctx, props), {
      ...common,
      mapId,
      onEnter: () => nav.enterGarden(mapId),
      onToday: goToToday,
      onProfile: () => profile.open(),
    });
  }

  // ── render: mount, update or unmount each scene ──
  // bloomOnly: only the highlighted day moved inside the open month (a petal hover), so the other
  // scenes, the HUD and the backdrop have nothing new to show and are left alone.
  function render({ bloomOnly = false } = {}) {
    const s = nav.get();
    const activeMap = maps.find(m => m.id === mapId);
    // A flower's heart wears its map's founding month; the paint round it wears today's month.
    const firstMonth = activeFirstMonth();
    // walkBounds: how far Previous / Next day and the flower's buds may go (month before the map … today).
    const common = { viewport, entries, firstMonth, walk: walkBounds(firstMonth), hubTone: activeMap ? mapInfo(activeMap, { activeMapId: mapId }).hubTone : paintTone() };
    const bloomMonth = s.scene === 'month' || s.scene === 'day' ? s.openMonth : null;
    const map = maps.find(m => m.id === mapId);
    if (!bloomOnly) renderAround(s, common, map);
    bloom.sync(Boolean(bloomMonth), props => createMonthBloom(ctx, props), {
      ...common,
      mapId,
      mapName: map ? mapName(map) : '',
      monthKey: bloomMonth,
      onStepDay: delta => nav.stepFocusDay(delta),
      onEditMap: () => void editMap(),
      focusDay: s.focusDay,
      dimmed: s.scene === 'day',
      onFocusDay: d => nav.setFocusDay(d),
      onOpenDay: openDayPage,
      onOpenChart: CHART_READY ? () => nav.openChart(bloomMonth) : null,
    });
    if (bloomOnly) return;
    day.sync(s.scene === 'day' && Boolean(s.openDay), props => createDayParchment(ctx, props), {
      ...common,
      dateKey: s.openDay,
      onClose: () => void back(),
      onShiftDay: d => nav.shiftOpenDay(d),
    });
    chart.sync(s.scene === 'chart' && Boolean(s.openMonth), props => createChartPage(ctx, props), {
      monthKey: s.openMonth,
      cycleKey: s.chartCycle,
      focusDay: s.focusDay,
      mapId,
      onOpenDay: dateKey => openDayPage(dateKey, 'chart'),
      onCycle: (key, options) => nav.showChartCycle(key, options),
      onBack: () => void back(),
    });
  }

  const yearCross = createYearCross(yearLayer);

  /** The crossing, when the garden's focus moved into another year. */
  function crossYears(s, prev) {
    if (s.scene !== 'garden' || prev.scene !== 'garden' || s.focusMap === prev.focusMap) return;
    const at = key => maps.findIndex(m => m.id === key);
    const from = maps[at(prev.focusMap)];
    const to = maps[at(s.focusMap)];
    if (!from || !to) return;
    const fromYear = mapYear(from);
    const toYear = mapYear(to);
    if (fromYear !== toYear) yearCross.cross(toYear, fromYear, at(s.focusMap) - at(prev.focusMap));
  }

  nav.subscribe((s, prev) => {
    if (onlyFocusDayMoved(s, prev)) { render({ bloomOnly: true }); return; }
    // The chart only noted the cycle it already shows: a whole stage render here doubled the cost of opening it.
    if (onlyChartCycleNoted(s, prev)) return;
    crossYears(s, prev);
    if (s.scene !== prev.scene) layout.snapshot();
    render();
    if (s.scene !== prev.scene) {
      wipe(prev.scene, s.scene);
      focusScene(s.scene);
      tips.sceneChanged(s.scene);
    }
  });

  /** After a keyboard step, focus follows the focused month or day (also when it stayed put at an end). */
  function focusAfterStep() {
    requestAnimationFrame(() => {
      const s = nav.get();
      const sel = s.scene === 'garden' ? `[data-garden-key="${CSS.escape(s.focusMap ?? '')}"]` : s.scene === 'month' ? `[data-day-button="${s.focusDay}"]` : null;
      if (sel) stage.querySelector(sel)?.focus({ preventScroll: true });
    });
  }

  // ── touch ──
  // Swipes walk the scenes on touch screens (swipe.js); every one also has a visible button.
  // The finger drags the content: left brings the next map or day. On the phone's month fan the
  // later days lie to the left, so the finger runs along the petals, one day per petal width.
  const MONTH_SCRUB_PX = 28;
  /** One touch step in the garden or the month, with a tick, or a knock when nothing moved. */
  function touchStep(delta) {
    const before = nav.get();
    step(delta);
    const after = nav.get();
    haptic(after.focusMap !== before.focusMap || after.focusDay !== before.focusDay ? 'tick' : 'limit');
  }
  function dayStep(delta) {
    const button = stage.querySelector(`[data-day-step="${delta}"]`);
    if (!button || button.disabled) { haptic('limit'); return; }
    haptic('tick');
    button.click();
  }
  const swipeMode = () => {
    const { scene } = nav.get();
    if (scene === 'garden') return { kind: 'swipe', onStep: dir => touchStep(-dir) };
    if (scene === 'month') {
      return viewport.compact
        ? { kind: 'scrub', stepPx: MONTH_SCRUB_PX, onStep: dir => touchStep(-dir) }
        : { kind: 'swipe', onStep: dir => touchStep(-dir) };
    }
    if (scene === 'day') return { kind: 'swipe', onStep: dir => dayStep(-dir) };
    return null;
  };
  const detachSwipe = attachSwipe(stage, swipeMode);
  const uninstallSheetDrag = installSheetDrag(document, { onSnap: () => haptic('snap') });
  const uninstallPhoneSheets = installPhoneSheets(document);

  // ── stepping ──
  // Arrows and the wheel walk the line map by map and meet a wall where a year ends: the first
  // step bumps, the next crosses. Choosing a map or a year directly (a click, the timeline,
  // Home / End, PageUp / PageDown) goes straight there. Every change of year in the garden plays
  // the crossing (year-cross.js, from the nav subscription below).
  const yearWall = createYearWall();
  let wallAt = null;

  /** Whether a garden step by `delta` may go now (false while it stands at a year's wall). */
  function passYearWall(delta, { extend = false } = {}) {
    const keys = [...maps.map(m => m.id), ADD_MAP_KEY];
    const from = nav.get().focusMap;
    const at = keys.indexOf(from);
    const to = keys[at + delta];
    if (at < 0 || !to) return true;
    const yearOf = key => {
      const map = maps.find(m => m.id === key);
      return map ? mapYear(map) : null;
    };
    if (wallAt !== from) yearWall.reset();
    const fromYear = yearOf(from);
    const toYear = yearOf(to);
    const verdict = yearWall.check(fromYear, toYear, performance.now(), { extend });
    wallAt = verdict === 'bump' || verdict === 'wait' ? from : null;
    if (verdict === 'bump') garden.scene?.bump(delta, Math.max(fromYear, toYear));
    return verdict === 'step' || verdict === 'cross';
  }

  function step(delta, options) {
    const scene = nav.get().scene;
    if (scene === 'garden') {
      if (passYearWall(delta, options)) nav.focusMapBy(delta);
    } else if (scene === 'month') nav.stepFocusDay(delta);
  }

  function moveTitleFocus(delta) {
    const items = [...stage.querySelectorAll('[data-title-item]:not(:disabled)')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    items[(i + delta + items.length) % items.length].focus();
  }

  function arrow(key) {
    const scene = nav.get().scene;
    if (scene === 'title') return moveTitleFocus(key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1);
    focusAfterStep();
    if (scene === 'garden') return step(key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1);
    if (scene === 'month') {
      // Desktop: days run top → bottom. Phone: the fan opens upwards, days run right → left.
      const forward = viewport.compact ? key === 'ArrowLeft' || key === 'ArrowUp' : key === 'ArrowDown' || key === 'ArrowRight';
      step(forward ? 1 : -1);
    }
  }

  const isFormTag = target => target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

  function onKeyDown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    // A modal over the garden owns the keys, even when focus fell back to <body>: Esc is its close.
    if (document.querySelector('dialog[open], .modal.show')) return;
    const scene = nav.get().scene;
    const navKeys = scene === 'title' || scene === 'garden' || scene === 'month';
    if (event.key === 'Escape') {
      event.preventDefault();
      if (scene === 'title') return;
      if (scene === 'chart' && chart.scene?.cancelTool()) return;
      void back();
      return;
    }
    if (!navKeys || isFormTag(event.target)) return;
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      arrow(event.key);
    } else if (event.key === 'Home' && !event.repeat) {
      event.preventDefault();
      focusAfterStep();
      const { openMonth } = nav.get();
      if (scene === 'garden') nav.focusMapBy(-Infinity);
      else if (scene === 'month' && openMonth) nav.setFocusDay(`${openMonth}-01`);
    } else if (event.key === 'End' && !event.repeat) {
      event.preventDefault();
      focusAfterStep();
      const { openMonth } = nav.get();
      if (scene === 'garden') nav.focusMapBy(Infinity);
      else if (scene === 'month' && openMonth) {
        const last = `${openMonth}-${String(daysInMonth(openMonth)).padStart(2, '0')}`;
        nav.setFocusDay(last > todayKey() ? todayKey() : last);
      }
    } else if ((event.key === 'PageUp' || event.key === 'PageDown') && scene === 'garden') {
      // A year at a time along the garden line (its year stamps).
      event.preventDefault();
      const keys = [...maps.map(m => m.id), ADD_MAP_KEY];
      const target = yearStepKey(yearMarks(keys, maps), keys, nav.get().focusMap, event.key === 'PageDown' ? 1 : -1);
      if (target) { focusAfterStep(); nav.setFocusMap(target); }
    } else if ((event.key === 't' || event.key === 'T') && !event.repeat) {
      goToToday();
    }
  }

  function onWheel(event) {
    const scene = nav.get().scene;
    if (scene !== 'garden' && scene !== 'month') return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (delta === 0) return;
    // Reversed (Patrik, 2026-12-21): wheel down steps back, wheel up steps forward.
    if (event.deltaMode === 1) { step(-Math.sign(delta), { extend: true }); return; }
    wheelAcc += delta;
    if (Math.abs(wheelAcc) >= WHEEL_STEP) {
      step(-Math.sign(wheelAcc), { extend: true });
      wheelAcc = 0;
    }
  }

  const onBack = () => void back();
  let resizeFrame = 0;
  const onResize = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => { viewport = readViewport(); render(); });
  };

  // Keys are heard on the document: after a save or a closed dialog focus may rest on <body>.
  const onRecords = () => refresh({ force: false });
  stage.addEventListener('wheel', onWheel, { passive: true });

  // A click on the veil around a classic editor's <dialog> closes it, like the garden's own sheets
  // (which run their own closing motion and are left to it).
  function onBackdropClick(event) {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open || dialog.classList.contains('gs-sheet')) return;
    const r = dialog.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  }

  function listen(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('keydown', onKeyDown);
    document[method]('click', onBackdropClick);
    window[method]('garden:back', onBack);
    window[method]('resize', onResize);
    window[method](RECORDS_CHANGED, onRecords);
    if (on) navHistory.start();
    else navHistory.stop();
  }
  listen(true);

  /** Re-reads the maps and the active map's records; another active map sends the visitor to its flower in the garden. */
  // force: redraw even when the records read the same (an explicit refresh, a stage shown again).
  let drawnFrom = null;
  function refresh({ force = true } = {}) {
    const nextMaps = readMaps();
    const signature = recordsSignature(nextMaps, getLocale());
    if (!force && signature === drawnFrom) return;
    drawnFrom = signature;
    entries = readEntries();
    maps = nextMaps;
    const active = activeMapId();
    if (active !== mapId) {
      mapId = active;
      const { scene } = nav.get();
      if (scene !== 'title' && scene !== 'garden') nav.set({ scene: 'garden', direction: -1, openMap: null, openMonth: null, openDay: null, dayReturn: null });
      nav.set({ focusMap: mapId });
    }
    render();
  }

  drawnFrom = recordsSignature(maps, getLocale());
  render();
  // Opened from the home-screen "Today" shortcut (manifest): straight to today's day page,
  // with its month behind it for Back; without a map, the garden line and its plus.
  if (!initialNav) {
    takeLaunchAction({ today: () => { goToToday(); if (mapId) openDayPage(todayKey()); } });
  }
  focusScene(nav.get().scene);
  tips.sceneChanged(nav.get().scene);

  return {
    el: stage,
    nav,
    /** Records changed (a save here, another tab, a cloud sync): redraw with fresh entries. */
    refresh,
    /**
     * Welcomes a new user: the first profile setup over the title screen. Once it is saved
     * (onDone tells the app), the garden opens on its line, where the plus creates the first map.
     */
    welcome({ onDone, draft = null } = {}) {
      profile.openSetup({
        draft,
        onLanguage: changeLanguage,
        onDone: () => {
          onDone?.();
          nav.enterGarden(mapId);
        },
      });
    },
    /** What the welcome sheet holds so far, or null when it is not open. */
    welcomeDraft: () => profile.draft(),
    /** Hides the stage and stops its keys, keeping where the visitor is (e.g. a narrowed window). */
    suspend() {
      if (stage.hidden) return;
      stage.hidden = true;
      syncChartClass();
      clearTimeout(focusTimer);
      listen(false);
    },
    /** Shows a suspended stage again with fresh records and viewport. */
    resume() {
      // Shown already: a classic render (router, resize) passes by; redraw only what changed.
      if (!stage.hidden) { refresh({ force: false }); return; }
      stage.hidden = false;
      listen(true);
      viewport = readViewport();
      refresh();
    },
    destroy() {
      clearTimeout(focusTimer);
      document.documentElement.classList.remove('gs-chart-open');
      listen(false);
      syncNote.destroy();
      yearCross.destroy();
      tips.destroy();
      uninstallSelects();
      uninstallTimePickers();
      applyThemeColor(null);
      detachSwipe();
      uninstallSheetDrag();
      uninstallPhoneSheets();
      stage.remove();
    },
  };
}
