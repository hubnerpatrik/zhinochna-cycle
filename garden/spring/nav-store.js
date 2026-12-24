// garden/spring/nav-store.js — where the visitor is on the one continuous canvas.
// ─────────────────────────────────────────────
//   title → garden (line of map flowers + a plus) → month (plucked map, petals = days of one
//   month) → day (page). A flower is one calendar month (Patrik, 2026-12-23): stepping days, on
//   the flower or on the day page, stops at its first and last petal. Other months of a map are
//   reached through the chart, which steps whole cycles and moves the flower with them.
//   The temperature chart is a side page of the month: chart → back → month. It shows one cycle;
//   stepping to another cycle moves the flower behind it to the month that cycle fills most.
//   A day opened from the chart returns to the chart: chart → day → back → chart.
// Back always walks one level up; the scenes play their entrance in reverse.
// A tiny observable store (the prototype used zustand): get(), set(patch), subscribe(fn).

import { addDays, monthKeyOf, todayKey } from './dates.js';

/** The parts of a nav state worth keeping when the stage is rebuilt (e.g. a language change). */
const KEPT = ['scene', 'focusMap', 'openMap', 'openMonth', 'focusDay', 'openDay', 'dayReturn', 'chartCycle', 'ambientPaused'];

/**
 * gardenKeys() lists the garden line (map ids, then the plus), so focus steps stay on it.
 */
export function createNavStore({ today = todayKey, gardenKeys = () => [], initial = null } = {}) {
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
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    listeners.forEach(fn => fn(state, prev));
  }
  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  const currentMonth = () => monthKeyOf(today());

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

    /** Walks the highlighted day by `delta` days inside the open month (its edges stop it). */
    stepFocusDay(delta) {
      if (!state.openMonth) return;
      const from = state.focusDay && monthKeyOf(state.focusDay) === state.openMonth ? state.focusDay : `${state.openMonth}-01`;
      const next = addDays(from, delta);
      if (monthKeyOf(next) !== state.openMonth) return;
      set({ focusDay: next });
    },

    setFocusDay: dateKey => set({ focusDay: dateKey }),

    openDayPage(dateKey, returnTo = null) {
      if (dateKey > today()) return;
      set({ scene: 'day', direction: 1, openDay: dateKey, focusDay: dateKey, dayReturn: returnTo, openMonth: monthKeyOf(dateKey) });
    },

    /** Move the open day page to another day of the same month (no future) without leaving the page. */
    shiftOpenDay(dateKey) {
      if (dateKey > today()) return;
      if (state.openDay && monthKeyOf(dateKey) !== monthKeyOf(state.openDay)) return;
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
