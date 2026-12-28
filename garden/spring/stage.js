// garden/spring/stage.js — the one continuous canvas (port of the prototype's pages/home.tsx).
// ─────────────────────────────────────────────
// Owns scene order, keyboard, wheel, focus-follow and the scene wipes;
// scenes only draw themselves and report intent. Layers (z): 0 backdrop, 10 garden,
// 15 pluck splash, 20 title / bloom, 25 tear splash, 30 day page, 35 chart, 45 sweep, 50 HUD.
// A scene is created when the prototype would mount it and leaves (its exit motion) when
// it would unmount, like AnimatePresence.

import { themePreference, applyGardenTheme } from './theme.js';
import { t } from '../../i18n.js';
import { daysInMonth, monthKeyOf, todayKey } from './dates.js';
import { ADD_MAP_KEY, mapFirstMonth, mapInfo, mapName, monthInfo, paintTone, walkBounds } from './garden-model.js';
import { bloomLayout } from './geometry.js';
import { MENU_ACCENTS, TONE_COLORS } from './palette.js';
import { prefersReducedMotion } from './motion.js';
import { readViewport } from './viewport.js';
import { createNavStore, onlyFocusDayMoved } from './nav-store.js';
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
import { createHud } from './hud.js';
import { createTips } from './tips.js';
import { createProfileDialog } from './profile-dialog.js';
import { createDataSheet } from './data-sheet.js';
import {
  RECORDS_CHANGED, activeMapId, closeGardenMap, createGardenMap, deleteGardenMap, readMaps,
  renameGardenMap, reopenGardenMap, restoreGardenMap,
} from './records.js';
import { openMapMenu, openMapSheet } from './map-dialogs.js';
import { confirmDialog, showToast } from './day-dialogs.js';
import { createSyncNote } from './sync-note.js';
import { installSelectMenus } from './select-menu.js';
import { installClassicTimePickerUnderlines } from './time-picker.js';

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
  // Import & export needs the app's map files; without them (no host yet) the HUD leaves it out.
  let dataSheet = null;
  const onData = mapFiles ? () => dataSheet?.open() : null;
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
  // The HUD tag and the Settings row both switch it, so each follows the other's change.
  const themeListeners = new Set();
  const theme = {
    get: () => themePref.get(),
    toggle() {
      const next = themePref.toggle();
      applyGardenTheme(next);
      themeListeners.forEach(listener => listener(next));
      return next;
    },
    subscribe(listener) { themeListeners.add(listener); return () => themeListeners.delete(listener); },
  };
  const ctx = { nav, layout, onClassic: toClassic, mayLeave: mayLeaveDay, onLanguage: changeLanguage, onData, account, tips: tipsControl, theme };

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
  stage.append(createGardenDefs().el, backdropLayer, gardenLayer, pluckSplashLayer, frontLayer, tearSplashLayer, dayLayer, chartLayer, sweepLayer);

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
  /**
   * Plucks a map's flower on the month its garden head shows; another map becomes the active one.
   * A closed map is reopened only after the visitor says so (classic My Maps labels it "Reopen").
   */
  async function openMap(id) {
    const map = maps.find(m => m.id === id);
    if (!map) return;
    if (map.status === 'closed' && id !== mapId) {
      const reopen = await confirmDialog({
        title: 'Reopen this map?',
        description: t('The map is closed. Reopening makes it your active map again.'),
        confirmLabel: 'Reopen',
      });
      if (!reopen) return;
    }
    const { monthKey } = mapInfo(map, { activeMapId: mapId });
    if (id !== mapId) {
      onOpenMap?.(id);
      refresh();
      if (mapId !== id) return;
    }
    nav.pluckMap(id, monthKey);
  }

  async function addMap() {
    const result = await openMapSheet({ mode: 'create' });
    if (!result) return;
    const created = createGardenMap(result.name, result.settings);
    if (!created) { showToast(stage, 'Changes could not be saved. Please try again.', { error: true }); return; }
    onOpenMap?.(created.id);
    refresh();
    nav.setFocusMap(created.id);
    focusAfterStep();
    showToast(stage, 'Map created ✓');
  }

  const UNDO_MS = 10000; // as the classic undo toast: long enough to notice and change your mind
  const saveFailed = () => showToast(stage, 'Changes could not be saved. Please try again.', { error: true });

  async function renameMapById(id) {
    const map = maps.find(m => m.id === id);
    if (!map) return;
    const result = await openMapSheet({ mode: 'rename', name: map.name });
    if (!result) return;
    if (!renameGardenMap(map.id, result.name)) { saveFailed(); return; }
    refresh();
    showToast(stage, 'Map renamed ✓');
  }

  /**
   * A map's menu: from the month panel's "Edit" (the open map) or from the bubble over a flower in
   * the garden (any map). Rename and Delete fit every map; Close only the active one, because
   * closing is what the app does to its active map (a closed map reopens when its flower is opened).
   */
  async function editMap(id = mapId) {
    const map = maps.find(m => m.id === id);
    if (!map) return;
    const actions = id === mapId && map.status !== 'closed' ? ['rename', 'close', 'delete'] : ['rename', 'delete'];
    const action = await openMapMenu({ name: mapName(map), actions });
    if (action === 'rename') await renameMapById(map.id);
    else if (action === 'close') closeMap(map.id);
    else if (action === 'delete') deleteMap(map.id);
  }

  /**
   * Back to the garden line, where the map's flower (or its neighbour) has the focus. The app leaves
   * the map's route only when the map that went was the active one.
   */
  function leaveMap(focusKey, wasActive = true) {
    if (wasActive) onLeaveMap?.();
    refresh();
    nav.setFocusMap(focusKey);
    // The map's menu (and its opener) are gone: the flower that took the focus gets it for real.
    focusScene(nav.get().scene);
  }


  // Closing and deleting are not confirmed up front (classic My Maps deletes the same way):
  // each is done at once and undone from its toast. A closed map stays in the line, tagged Closed.
  function closeMap(id) {
    if (!closeGardenMap(id)) { saveFailed(); return; }
    leaveMap(id);
    showToast(stage, 'Map closed', {
      duration: UNDO_MS,
      action: { label: 'Undo', onClick: () => {
        if (!reopenGardenMap(id)) { saveFailed(); return; }
        onOpenMap?.(id);
        refresh();
        showToast(stage, 'Map reopened ✓');
      } },
    });
  }

  function deleteMap(id) {
    const keys = maps.map(m => m.id);
    const at = keys.indexOf(id);
    const wasActive = id === mapId;
    const snapshot = deleteGardenMap(id);
    if (!snapshot) { saveFailed(); return; }
    // The flower before it takes the focus; the first map hands it to the next one, the last to the plus.
    leaveMap(keys[at - 1] ?? keys[at + 1] ?? ADD_MAP_KEY, wasActive);
    showToast(stage, 'Map deleted', {
      duration: UNDO_MS,
      action: { label: 'Undo', onClick: () => {
        if (!restoreGardenMap(snapshot)) { saveFailed(); return; }
        if (activeMapId() === id) onOpenMap?.(id);
        refresh();
        nav.setFocusMap(id);
        focusScene(nav.get().scene);
        showToast(stage, 'Map restored ✓');
      } },
    });
  }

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
    const effect = createSceneWipe({ shot: { id: Date.now(), ...shot }, onDone: () => effect.el.remove() });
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

  /** Everything but the month flower: stage attributes, backdrop, HUD, garden line and title. */
  function renderAround(s, common, map) {
    stage.dataset.ambient = s.ambientPaused ? 'paused' : 'running';
    stage.dataset.scene = s.scene;
    backdrop.update({ scene: s.scene === 'chart' ? 'month' : s.scene, viewport });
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

  nav.subscribe((s, prev) => {
    if (onlyFocusDayMoved(s, prev)) { render({ bloomOnly: true }); return; }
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

  // ── stepping ──
  function step(delta) {
    const scene = nav.get().scene;
    if (scene === 'garden') nav.focusMapBy(delta);
    else if (scene === 'month') nav.stepFocusDay(delta);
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
    if (event.deltaMode === 1) { step(-Math.sign(delta)); return; }
    wheelAcc += delta;
    if (Math.abs(wheelAcc) >= WHEEL_STEP) {
      step(-Math.sign(wheelAcc));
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
  const onRecords = () => refresh();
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
  function refresh() {
    entries = readEntries();
    maps = readMaps();
    const active = activeMapId();
    if (active !== mapId) {
      mapId = active;
      const { scene } = nav.get();
      if (scene !== 'title' && scene !== 'garden') nav.set({ scene: 'garden', direction: -1, openMap: null, openMonth: null, openDay: null, dayReturn: null });
      nav.set({ focusMap: mapId });
    }
    render();
  }

  render();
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
      clearTimeout(focusTimer);
      listen(false);
    },
    /** Shows a suspended stage again with fresh records and viewport. */
    resume() {
      if (!stage.hidden) { refresh(); return; }
      stage.hidden = false;
      listen(true);
      viewport = readViewport();
      refresh();
    },
    destroy() {
      clearTimeout(focusTimer);
      listen(false);
      syncNote.destroy();
      tips.destroy();
      uninstallSelects();
      uninstallTimePickers();
      stage.remove();
    },
  };
}
