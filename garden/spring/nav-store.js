// garden/spring/nav-store.js — where the visitor is on the one continuous canvas.
// ─────────────────────────────────────────────
//   title → garden (line of map flowers + a plus) → month (plucked map, petals = days of one
//   month) → day (page). A flower is one calendar month; stepping days, on the flower or on the
//   day page, walks past its first or last petal into the neighbouring month and the flower
//   follows (Patrik, 2026-12-24, as the classic calendar). The walk ends at today and at the
//   month before the map's first month (walkBounds), so an empty month never seems to be stored.
//   The temperature chart is a side page of the month: chart → back → month. It shows one cycle;
//   stepping to another cycle moves the flower behind it to the month that cycle fills most.
//   A day opened from the chart returns to the chart: chart → day → back → chart.
// Back always walks one level up; the scenes play their entrance in reverse.
// A tiny observable store (the prototype used zustand): get(), set(patch), subscribe(fn).

import { addDays, monthKeyOf, todayKey } from './dates.js';
import { walkBounds } from './garden-model.js';

/** The parts of a nav state worth keeping when the stage is rebuilt (e.g. a language change). */
const KEPT = ['scene', 'focusMap', 'openMap', 'openMonth', 'focusDay', 'openDay', 'dayReturn', 'chartCycle', 'ambientPaused'];

/**
 * True when a change only moved the highlighted day inside the open month (a petal hover or a
 * keyboard step): the rest of the stage has nothing new to draw.
 */
export function onlyFocusDayMoved(next, prev) {
  if (next.scene !== 'month' || prev.scene !== 'month' || next.focusDay === prev.focusDay) return false;
  return Object.keys(next).every(key => key === 'focusDay' || next[key] === prev[key]);
}

/** Only the chart noted the cycle it picked (showChartCycle follow: false): nothing on screen moves. */
export function onlyChartCycleNoted(next, prev) {
  if (next.scene !== 'chart' || prev.scene !== 'chart' || next.chartCycle === prev.chartCycle) return false;
  return Object.keys(next).every(key => key === 'chartCycle' || next[key] === prev[key]);
}

/**
 * gardenKeys() lists the garden line (map ids, then the plus), so focus steps stay on it.
 * firstMonth() is the open map's first month (mapFirstMonth), which bounds the day walk.
 */
export function createNavStore({ today = todayKey, gardenKeys = () => [], firstMonth = () => null, initial = null } = {}) {
  let state = {
    scene: 'title',
    /** Key (map id or the plus) centred on the garden line. */
    focusMap: null,
    /** Map whose flower has been plucked (scenes month, day and chart). */
    openMap: null,
    /** Month of the plucked map shown as the flower. */
    openMonth: null,
    /** Day highlighted inside the open flower (hover or keyboard). */
    focusDay: null,
    /** Day shown on the day page. */
    openDay: null,
    /** Scene the day page returns to: 'chart' when opened from the chart, otherwise the flower. */
    dayReturn: null,
    /** First day of the cycle the chart shows; null until the chart has picked it from the month. */
    chartCycle: null,
    /** +1 when going deeper, -1 when going back. */
    direction: 1,
    ambientPaused: false,
    /** Registered by the open day page: resolves true when it is fine to leave. */
    dayGuard: null,
  };
  if (initial) for (const key of KEPT) if (key in initial) state[key] = initial[key];
  const listeners = new Set();

  const get = () => state;
  function set(patch) {
    const prev = state;
    const next = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    // Nothing moved (a focused petal reporting the day it already shows): no whole-stage render.
    if (Object.keys(next).every(key => next[key] === prev[key])) return;
    state = next;
    listeners.forEach(fn => fn(state, prev));
  }
  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  const currentMonth = () => monthKeyOf(today());
  /** A day the flower may show: not before walkBounds' first day, in a month that has started. */
  const canWalkTo = dateKey => dateKey >= walkBounds(firstMonth(), today()).min && monthKeyOf(dateKey) <= currentMonth();

  const actions = {
    setDayGuard: guard => set({ dayGuard: guard }),
    /** Into the garden; `focus` (a map id) is centred when given, else the last focus stays. */
    enterGarden(focus = null) {
      const keys = gardenKeys();
      const focusMap = keys.includes(focus) ? focus : keys.includes(state.focusMap) ? state.focusMap : keys[0] ?? null;
      set({ scene: 'garden', direction: 1, focusMap, openMap: null, openMonth: null, openDay: null });
    },

    focusMapBy(delta) {
      const list = gardenKeys();
      if (!list.length) return;
      const idx = list.indexOf(state.focusMap);
      const next = Math.max(0, Math.min(list.length - 1, (idx < 0 ? 0 : idx) + delta));
      set({ focusMap: list[next] });
    },

    setFocusMap(key) {
      if (gardenKeys().includes(key)) set({ focusMap: key });
    },

    /** Opens a map's flower on `monthKey` (a month that has started). */
    pluckMap(mapId, monthKey) {
      const now = today();
      const month = monthKey > monthKeyOf(now) ? monthKeyOf(now) : monthKey;
      const focusDay = monthKeyOf(now) === month ? now : `${month}-01`;
      set({ scene: 'month', direction: 1, focusMap: mapId, openMap: mapId, openMonth: month, focusDay, openDay: null });
    },

    /** Walks the highlighted day by `delta` days; past the month's edge the flower follows. */
    stepFocusDay(delta) {
      if (!state.openMonth) return;
      const from = state.focusDay && monthKeyOf(state.focusDay) === state.openMonth ? state.focusDay : `${state.openMonth}-01`;
      actions.setFocusDay(addDays(from, delta));
    },

    /** Highlights a day (a petal, or a bud of a neighbouring month, which turns the flower to it). */
    setFocusDay(dateKey) {
      if (!canWalkTo(dateKey)) return;
      set({ focusDay: dateKey, openMonth: monthKeyOf(dateKey) });
    },

    openDayPage(dateKey, returnTo = null) {
      if (dateKey > today()) return;
      set({ scene: 'day', direction: 1, openDay: dateKey, focusDay: dateKey, dayReturn: returnTo, openMonth: monthKeyOf(dateKey) });
    },

    /** Move the open day page to another day (no future, not past walkBounds) without leaving the page. */
    shiftOpenDay(dateKey) {
      if (dateKey > today() || !canWalkTo(dateKey)) return;
      set({ openDay: dateKey, focusDay: dateKey, openMonth: monthKeyOf(dateKey) });
    },

    /** The temperature chart of a month that has started (from its flower). */
    openChart(monthKey) {
      if (monthKey > currentMonth()) return;
      const now = today();
      const focusDay = state.openMonth === monthKey && state.focusDay ? state.focusDay
        : monthKeyOf(now) === monthKey ? now : `${monthKey}-01`;
      set({ scene: 'chart', direction: 1, openMonth: monthKey, focusDay, openDay: null, chartCycle: null });
    },

    /**
     * The chart shows the cycle starting on `cycleKey`. A step to another cycle moves the flower
     * behind it to `month`, the month that cycle fills most; `follow: false` only notes the cycle
     * the chart picked.
     */
    showChartCycle(cycleKey, { follow = true, month = monthKeyOf(cycleKey ?? '') } = {}) {
      if (!cycleKey) return;
      if (!follow) { if (cycleKey !== state.chartCycle) set({ chartCycle: cycleKey }); return; }
      const first = `${month}-01`;
      set({ chartCycle: cycleKey, openMonth: month, focusDay: cycleKey > first ? cycleKey : first });
    },

    back() {
      const { scene } = state;
      if (scene === 'chart') set({ scene: 'month', direction: -1, openDay: null });
      else if (scene === 'day') set({ scene: state.dayReturn === 'chart' ? 'chart' : 'month', direction: -1, openDay: null, dayReturn: null });
      else if (scene === 'month') set({ scene: 'garden', direction: -1, focusMap: state.openMap ?? state.focusMap, openMap: null, openMonth: null });
      else if (scene === 'garden') set({ scene: 'title', direction: -1 });
    },

    /** Today's petal of `mapId` (the active map). */
    goToToday(mapId) {
      const now = today();
      set({ scene: 'month', direction: 1, focusMap: mapId, openMap: mapId, openMonth: monthKeyOf(now), focusDay: now, openDay: null });
    },

    toggleAmbient: () => set(s => ({ ambientPaused: !s.ambientPaused })),
  };

  return { get, set, subscribe, ...actions };
}
