// garden/scenes.js — the Variant D stage: the meadow (garden, flower, day) and the chart's place.
// ─────────────────────────────────────────────
// Scenes come from the URL (shell/scene-route.js). The stage reads the route the shell passes
// in and hands it to the meadow (garden/meadow/meadow-stage.js), which animates from what it
// shows to that scene; clicks in the meadow navigate through the host, so browser Back walks
// the scenes. The chart scene steps aside for the classic chart of the open month: it keeps
// every classic control and is repainted in the meadow look (styles/d-chart.css, and the
// canvas palette read from the --dc-chart-* tokens while the scene is shown).

import { store } from '../store.js';
import { t, getLocale, onLanguageChange } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { sceneRoute, sceneUp, neighbourMonth, neighbourDay } from '../shell/scene-route.js';
import { routeHref } from '../shell/switcher.js';
import { monthFlower } from './month-flower-model.js';
import { gardenScene, todayLine } from './garden-model.js';
import { createDayEditor } from './day-editor.js';
import { createMeadowStage } from './meadow/meadow-stage.js';
import { brushImage, parchmentImage, washImage, cssImage } from './meadow/textures.js';
import { buildColumns } from '../domain.js';
import { LAYOUT } from '../core.js';
import { setChartThemeSource } from '../chart-palette.js';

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

/**
 * The first chart column of a month's chart: the start of the cycle the month begins in (its
 * first recorded day, or the last day when the month lies after the records).
 */
export function chartMonthColumn(columns, month) {
  if (!columns.length) return 0;
  let index = columns.findIndex(column => column.key >= `${month}-01`);
  if (index < 0) index = columns.length - 1;
  const cycle = columns[index].cycleId;
  if (cycle == null) return index;
  return columns.findIndex(column => column.cycleId === cycle);
}

// The canvas colours of the chart scene, as --dc-chart-* tokens (styles/d-chart.css).
const CHART_SWATCHES = ['ink', 'inkMuted', 'paper', 'gridMajor', 'gridMinor', 'selection', 'hover', 'adjusted', 'fertile',
  'fertileFill', 'fertileLine', 'peakRing', 'coverline', 'coverlineMuted', 'coverlineGlow', 'overflow', 'influence'];
const kebab = name => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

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

  // ─── the chart scene: a heading with the way back, the painted textures, the canvas palette ───
  const app = document.getElementById('trackerApp');
  const chartHead = document.createElement('header');
  chartHead.className = 'dc-head';
  chartHead.innerHTML = '<a class="dc-back d-underlay" href="#"></a><h1 class="dc-title"><span class="dc-title-month"></span> <span class="dc-title-year"></span></h1>';
  screen?.prepend(chartHead);
  const backLink = chartHead.querySelector('.dc-back');
  backLink.addEventListener('click', event => { event.preventDefault(); up(); });
  const swatches = document.createElement('span');
  swatches.className = 'dc-swatches';
  swatches.setAttribute('aria-hidden', 'true');
  swatches.innerHTML = CHART_SWATCHES.map(name => `<i data-swatch="${kebab(name)}"></i>`).join('');
  const paint = document.createElement('style');
  paint.className = 'dc-paint';
  app?.append(swatches);
  document.head.append(paint);
  let chartTheme = null;
  let paintedSize = '';
  let chartShown = '';

  /** Canvas colours as the browser resolves them, normalised by a canvas so Canvas accepts each. */
  function readChartTheme() {
    const view = document.defaultView;
    const probe = document.createElement('canvas').getContext('2d');
    const colors = {};
    for (const element of swatches.children) {
      const value = view.getComputedStyle(element).color;
      if (!value) continue;
      if (probe) { probe.fillStyle = '#000'; probe.fillStyle = value; }
      const name = element.dataset.swatch.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
      colors[name] = probe ? probe.fillStyle : value;
    }
    const font = view.getComputedStyle(swatches).fontFamily;
    return { colors, font };
  }
  const chartThemeOn = () => document.documentElement.classList.contains('d-desktop') && app?.classList.contains('d-scene-chart');
  setChartThemeSource(() => (chartThemeOn() ? (chartTheme ??= readChartTheme()) : null));

  /** The painted surfaces of the chart scene, drawn once per window size into one style sheet. */
  function paintChart() {
    const view = document.defaultView;
    const w = Math.round(view.innerWidth);
    const h = Math.round(view.innerHeight);
    const size = `${w}x${h}`;
    if (size === paintedSize) return;
    paintedSize = size;
    const tokens = view.getComputedStyle(document.documentElement);
    const color = name => tokens.getPropertyValue(name).trim();
    const ink = color('--dm-ink');
    const coral = color('--dm-coral');
    const images = {
      '--dc-wash': washImage(w, h, 'sky'),
      '--dc-band': brushImage(Math.round(w * 1.04), 150, ink, { seed: 5, amp: 0.03, inset: 0.01, frayEnd: 0.04, spatter: 0, rough: 1.6 }),
      '--dc-sheet': parchmentImage(1320, 1500, 5),
      '--dc-ledger': parchmentImage(320, 1100, 8),
      '--dc-brush-ink': brushImage(260, 52, ink, { seed: 2, amp: 0.04, inset: 0.08, frayStart: 0.04, frayEnd: 0.06, spatter: 0 }),
      '--dc-brush-coral': brushImage(320, 60, coral, { seed: 6, amp: 0.05, inset: 0.08, frayEnd: 0.2, spatter: 6 }),
      '--dc-brush-title': brushImage(520, 70, coral, { seed: 11, amp: 0.06, inset: 0.1, frayStart: 0.1, frayEnd: 0.08, spatter: 9 }),
    };
    paint.textContent = `.theme-d .app{${Object.entries(images).map(([name, svg]) => `${name}:${cssImage(svg)}`).join(';')}}`;
  }

  /** Shows the chart of `month`: the month in the heading, its cycle start at the left edge. */
  function showChart(month) {
    const [year, index] = month.split('-').map(Number);
    store.year = year;
    store.month = index - 1;
    if (!store.selectedKey?.startsWith(month)) {
      const today = todayKey();
      store.selectedKey = today.startsWith(month) ? today : `${month}-01`;
    }
    const date = new Date(year, index - 1, 1);
    chartHead.querySelector('.dc-title-month').textContent = new Intl.DateTimeFormat(getLocale(), { month: 'long' }).format(date);
    chartHead.querySelector('.dc-title-year').textContent = String(year);
    backLink.textContent = t('Back to the flower');
    backLink.setAttribute('href', routeHref(sceneRoute(mapId, { scene: 'flower', month })));
    paintChart();
    const key = `${mapId}|${month}`;
    if (key === chartShown) return;
    chartShown = key;
    // The classic render draws the chart right after this update; place it once it is laid out.
    document.defaultView.requestAnimationFrame(() => {
      const scroll = document.querySelector('#activeMapScreen .map-scroll');
      if (scroll) scroll.scrollLeft = chartMonthColumn(buildColumns(), month) * LAYOUT.columnWidth;
    });
  }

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
    if (state.scene !== 'chart') chartShown = '';
    if (state.scene === 'chart' && mapId) showChart(state.month);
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
    const toolCancel = current.scene === 'chart' && document.querySelector('#toast.action-toast.show .toast-action-cancel');
    if (toolCancel) { toolCancel.click(); return true; }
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
