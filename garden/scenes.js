// garden/scenes.js — the Variant D stage: the meadow (garden, flower, day) and the chart's place.
// ─────────────────────────────────────────────
// Scenes come from the URL (shell/scene-route.js). The stage reads the route the shell passes
// in and hands it to the meadow (garden/meadow/meadow-stage.js), which animates from what it
// shows to that scene; clicks in the meadow navigate through the host, so browser Back walks
// the scenes. The chart scene is the open month's chart page (garden/chart/chart-scene.js).

import { store } from '../store.js';
import { t, onLanguageChange } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { sceneRoute, sceneUp, neighbourMonth, neighbourDay } from '../shell/scene-route.js';
import { routeHref } from '../shell/switcher.js';
import { monthFlower } from './month-flower-model.js';
import { gardenScene, todayLine } from './garden-model.js';
import { createDayEditor } from './day-editor.js';
import { createMeadowStage } from './meadow/meadow-stage.js';
import { createChartScene } from './chart/chart-scene.js';

const STEP_INTERVAL = 83; // a held key steps at most 12 times a second

/**
 * How Esc climbs one scene: 'back' through history when the parent scene is the entry just
 * before this one, 'navigate' to the parent otherwise (a deep link), null at the garden.
 */
export function upNavigation({ parentHash, previousHash, depth }) {
  if (!parentHash) return null;
  return depth > 0 && previousHash === parentHash ? 'back' : 'navigate';
}

/**
 * The day a flower opens on: today when the month is entered from above (the garden or a
 * fresh load), otherwise the day kept in the store when it lies in this month.
 */
export function flowerEntryDay({ previousScene, month, selectedKey, todayKey }) {
  const fromAbove = previousScene !== 'day' && previousScene !== 'flower';
  if (fromAbove && todayKey.startsWith(month)) return todayKey;
  return selectedKey?.startsWith(month) ? selectedKey : null;
}

/** Mounts the stage into the active map screen. `getHost()` gives navigate, back and render. */
export function createSceneStage({
  document = globalThis.document,
  getHost = () => null,
  historyDepth = () => globalThis.history?.state?.cycleNavigation?.depth ?? 0,
} = {}) {
  const screen = document.getElementById('activeMapScreen');
  const stage = document.createElement('div');
  stage.className = 'd-stage';
  stage.dataset.scene = 'garden';
  screen?.prepend(stage);
  const meadowRoot = document.createElement('div');
  meadowRoot.hidden = true;
  document.getElementById('trackerApp')?.append(meadowRoot);
  // The day's rows are edited in place; a save redraws the app like the classic editor.
  const editor = createDayEditor({ root: meadowRoot, onSaved: () => { getHost()?.render?.(); meadow.saved(meadowData()); } });

  let current = null;
  let mapId = null;
  // The scene URL at each history depth of this session, so Esc knows the entry before.
  const hashAtDepth = [];
  let lastStep = 0;

  // The chart scene: the open month's chart page (garden/chart/chart-scene.js).
  const chart = createChartScene({ document, parent: document.getElementById('trackerApp'), getHost, onUp: () => up() });

  const todayKey = () => formatDateKey(new Date());
  const go = (state, options) => getHost()?.navigate(sceneRoute(mapId, state), options);

  function meadowData() {
    const today = todayKey();
    const map = store.getActiveMap?.();
    const garden = gardenScene({ entries: store.entries, fertileRange: store.fertileRange, todayKey: today, mapName: map?.name || t('Untitled map') });
    const months = new Map();
    return {
      garden,
      entries: store.entries,
      todayKey: today,
      mapName: garden.mapName,
      todayLine: todayLine(garden.today),
      monthOf(key) {
        if (!months.has(key)) {
          const [year, month] = key.split('-').map(Number);
          const model = monthFlower({ entries: store.entries, fertileRange: store.fertileRange, year, month: month - 1, todayKey: today, selectedKey: store.selectedKey });
          months.set(key, { ...model, key: model.monthKey });
        }
        return months.get(key);
      },
    };
  }

  const meadow = createMeadowStage({
    root: meadowRoot,
    document,
    actions: {
      openMonth: month => go({ scene: 'flower', month }),
      openDay: key => { store.selectedKey = key; go({ scene: 'day', day: key, month: key.slice(0, 7) }); },
      toGarden: () => up(),
      toFlower: () => up(),
      selectDay: key => { store.selectedKey = key; },
      writeToday: () => { const day = todayKey(); store.selectedKey = day; go({ scene: 'day', day, month: day.slice(0, 7) }); },
      stepMonth: (direction, which) => {
        const month = neighbourMonth(current.month, direction);
        const [year, index] = month.split('-').map(Number);
        const last = new Date(year, index, 0).getDate();
        const day = which === 'first' ? 1 : which === 'last' ? last : Math.min(last, Number(store.selectedKey?.slice(8)) || 1);
        store.selectedKey = `${month}-${String(day).padStart(2, '0')}`;
        go({ scene: 'flower', month }, { replace: true });
      },
    },
    mountEditor: (rows, key) => {
      rows.innerHTML = '<div class="d-day-editor-slot"></div>';
      const [year, month] = key.split('-').map(Number);
      const day = monthFlower({ entries: store.entries, fertileRange: store.fertileRange, year, month: month - 1, todayKey: todayKey() }).days[Number(key.slice(8)) - 1];
      editor.mount(rows.firstElementChild, { key, context: { usualMeasurementTime: store.getActiveMapProfile?.()?.usualMeasurementTime ?? null, isFuture: day.isFuture, userMark: day.userMark } });
    },
  });
  meadow.label();
  onLanguageChange(() => meadow.label());

  /** Shows the scene of the shown route. `route` is the router's current route. */
  function update(state, { route, mapId: id }) {
    mapId = id;
    if (route && !route.params.has('page')) hashAtDepth[historyDepth()] = routeHref(route);
    current = state;
    stage.dataset.scene = state.scene;
    if (state.scene === 'chart' && mapId) {
      chart.show({ mapId, month: state.month, routeOf: key => sceneRoute(mapId, { scene: 'day', day: key, month: key.slice(0, 7) }) });
    } else chart.hide();
    if (state.scene === 'chart' || !mapId) { meadow.hide(); return; }
    const data = meadowData();
    let selected = null;
    if (state.scene === 'flower') {
      const [year, month] = state.month.split('-').map(Number);
      store.year = year;
      store.month = month - 1;
      const fromAbove = meadow.scene !== 'day' && meadow.scene !== 'flower';
      const key = flowerEntryDay({ previousScene: fromAbove ? 'garden' : meadow.scene, month: state.month, selectedKey: store.selectedKey, todayKey: data.todayKey });
      if (key) store.selectedKey = key;
      selected = key ? Number(key.slice(8)) - 1 : 0;
    }
    if (state.scene === 'day') {
      const [year, month] = state.month.split('-').map(Number);
      store.year = year;
      store.month = month - 1;
      store.selectedKey = state.day;
    }
    meadow.show({ scene: state.scene, month: state.month, day: state.day, selected }, data);
  }

  /** One scene up (Esc, the Back links). True when there was a scene above. */
  function up() {
    if (!current || !mapId) return false;
    if (current.scene === 'day' && editor.closeRow()) return true;
    // A chart tool (coverlines, markers, cross cells) is cancelled first, as its own Cancel does.
    if (current.scene === 'chart' && chart.cancelTool()) return true;
    const parent = sceneUp(current);
    const depth = historyDepth();
    const how = upNavigation({ parentHash: parent && routeHref(sceneRoute(mapId, parent)), previousHash: hashAtDepth[depth - 1], depth });
    if (how === 'back') getHost()?.back();
    else if (how === 'navigate') go(parent);
    return Boolean(how);
  }

  /** Keyboard actions of the flower and day scopes (shell/keymap.js). */
  function handle(action) {
    if (!current) return;
    if (action.repeat) {
      const time = performance.now();
      if (time - lastStep < STEP_INTERVAL) return;
      lastStep = time;
    }
    if (action.action === 'edit') {
      // Variant D edits the day in place: in the flower E opens the day, in the day its first row.
      if (current.scene === 'day') editor.edit();
      else if (current.scene === 'flower') meadow.handle({ action: 'open' });
      return;
    }
    if (current.scene === 'flower') meadow.handle(action);
    else if (current.scene === 'day' && action.action === 'day') {
      if (!editor.commit()) return;
      const [year, month] = current.month.split('-').map(Number);
      const last = new Date(year, month, 0).getDate();
      const day = action.edge === 'first' ? `${current.month}-01` : action.edge === 'last' ? `${current.month}-${String(last).padStart(2, '0')}`
        : neighbourDay(current.day, action.delta);
      go({ scene: 'day', day, month: day.slice(0, 7) }, { replace: true });
    }
  }

  return {
    update,
    up,
    handle,
    get scene() { return current?.scene ?? null; },
  };
}
