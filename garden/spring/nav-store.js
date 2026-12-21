// garden/spring/nav-store.js — where the visitor is on the one continuous canvas.
// ─────────────────────────────────────────────
//   title → garden (line of month flowers) → month (plucked flower, petals = days) → day (page).
//   The month's temperature chart is a side page of the month: chart → back → month.
//   A day opened from the chart returns to the chart: chart → day → back → chart.
// Back always walks one level up; the scenes play their entrance in reverse.
// A tiny observable store (the prototype used zustand): get(), set(patch), subscribe(fn).

import { gardenMonthKeys, monthKeyOf, todayKey } from './dates.js';

const months = () => gardenMonthKeys();

/** The parts of a nav state worth keeping when the stage is rebuilt (e.g. a language change). */
const KEPT = ['scene', 'focusMonth', 'openMonth', 'focusDay', 'openDay', 'dayReturn', 'ambientPaused'];

export function createNavStore({ today = todayKey, initial = null } = {}) {
  let state = {
    scene: 'title',
    /** Month centred on the garden line. */
    focusMonth: monthKeyOf(today()),
    /** Month whose flower has been plucked (scenes month and day). */
    openMonth: null,
    /** Day highlighted inside the open flower (hover or keyboard). */
    focusDay: null,
    /** Day shown on the day page. */
    openDay: null,
    /** Scene the day page returns to: 'chart' when opened from the chart, otherwise the flower. */
    dayReturn: null,
    /** Screen rect { x, y, width, height, rotate } of the petal when it was torn off. */
    petalFrom: null,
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

  const actions = {
    setDayGuard: guard => set({ dayGuard: guard }),
    enterGarden: () => set({ scene: 'garden', direction: 1, openMonth: null, openDay: null }),

    focusMonthBy(delta) {
      const list = months();
      const idx = list.indexOf(state.focusMonth);
      const next = Math.max(0, Math.min(list.length - 1, (idx < 0 ? list.length - 3 : idx) + delta));
      set({ focusMonth: list[next] });
    },

    setFocusMonth(monthKey) {
      if (months().includes(monthKey)) set({ focusMonth: monthKey });
    },

    pluckMonth(monthKey) {
      const now = today();
      // A bud of a month that has not started yet cannot be opened.
      if (monthKey > monthKeyOf(now)) return;
      const focusDay = monthKeyOf(now) === monthKey ? now : `${monthKey}-01`;
      set({ scene: 'month', direction: 1, focusMonth: monthKey, openMonth: monthKey, focusDay, openDay: null });
    },

    setFocusDay: dateKey => set({ focusDay: dateKey }),

    openDayPage(dateKey, from, returnTo = null) {
      if (dateKey > today()) return;
      set({ scene: 'day', direction: 1, openDay: dateKey, focusDay: dateKey, petalFrom: from, dayReturn: returnTo, openMonth: monthKeyOf(dateKey), focusMonth: monthKeyOf(dateKey) });
    },

    /** Move the open day page to a neighbouring day without leaving the page. */
    shiftOpenDay(dateKey) {
      if (dateKey > today()) return;
      const month = monthKeyOf(dateKey);
      if (!months().includes(month)) return;
      set({ openDay: dateKey, focusDay: dateKey, openMonth: month, focusMonth: month, petalFrom: null });
    },

    /** The temperature chart of a month that has started (from its flower or the title). */
    openChart(monthKey) {
      if (monthKey > monthKeyOf(today())) return;
      const now = today();
      const focusDay = state.openMonth === monthKey && state.focusDay ? state.focusDay
        : monthKeyOf(now) === monthKey ? now : `${monthKey}-01`;
      set({ scene: 'chart', direction: 1, focusMonth: monthKey, openMonth: monthKey, focusDay, openDay: null });
    },

    back() {
      const { scene } = state;
      if (scene === 'chart') set({ scene: 'month', direction: -1, openDay: null });
      else if (scene === 'day') set({ scene: state.dayReturn === 'chart' ? 'chart' : 'month', direction: -1, openDay: null, dayReturn: null });
      else if (scene === 'month') set({ scene: 'garden', direction: -1, openMonth: null });
      else if (scene === 'garden') set({ scene: 'title', direction: -1 });
    },

    goToToday() {
      const now = today();
      set({ scene: 'month', direction: 1, focusMonth: monthKeyOf(now), openMonth: monthKeyOf(now), focusDay: now, openDay: null });
    },

    toggleAmbient: () => set(s => ({ ambientPaused: !s.ambientPaused })),
  };

  return { get, set, subscribe, ...actions };
}
