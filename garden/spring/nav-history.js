// garden/spring/nav-history.js — the garden's scenes in the browser history.
// ─────────────────────────────────────────────
// Going deeper (title → garden → month → day / chart) adds a history entry on the same URL,
// so the browser Back button and the phone's back gesture walk the garden one scene up
// instead of leaving it for the classic screens. Moves inside a scene (another month or
// day, focus) only rewrite the current entry. The router re-reads the same URL on popstate
// and keeps this state (navigation.js); the entries also carry the router's depth, so its
// own Back keeps working.

/** The nav fields an entry restores. */
const FIELDS = ['scene', 'focusMap', 'openMap', 'openMonth', 'focusDay', 'openDay', 'dayReturn'];
/** A change of any of these rewrites the entry; focus alone does not (hover would flood history). */
const TRACKED = ['scene', 'openMap', 'openMonth', 'openDay', 'dayReturn'];

const pick = state => Object.fromEntries(FIELDS.map(key => [key, state[key] ?? null]));
const SCENES = ['title', 'garden', 'month', 'day', 'chart'];

/**
 * The nav fields of a history entry worth restoring after a reload, or null when the entry no
 * longer fits: the title screen (the default anyway), another active map, a deleted map, a
 * future day. `mapIds` lists the maps, `activeMapId` the one the URL opened, `today` a date key.
 */
export function restorableNav(saved, { mapIds = [], activeMapId = null, today = '' } = {}) {
  if (!saved || !SCENES.includes(saved.scene) || saved.scene === 'title') return null;
  const nav = pick(saved);
  if (!mapIds.includes(nav.focusMap)) nav.focusMap = activeMapId;
  if (saved.scene === 'garden') return { ...nav, openMap: null, openMonth: null, openDay: null, dayReturn: null };
  if (nav.openMap !== activeMapId || !mapIds.includes(nav.openMap) || !nav.openMonth) return null;
  if (saved.scene === 'day' && (!nav.openDay || nav.openDay > today)) return null;
  return nav;
}

/**
 * Keeps `nav` (garden/spring/nav-store.js) and the browser history in step.
 * Returns { start(), back(), stop() }; back() is true when it stepped back through history.
 */
export function createNavHistory({ nav, window: win = globalThis.window } = {}) {
  const history = win.history;
  let depth = 0;
  let popping = false;
  let guardPassed = false;
  let unsubscribe = null;

  const entry = (gdepth, routerDepthDelta = 0) => {
    const state = history.state ?? {};
    const router = state.cycleNavigation;
    return {
      ...state,
      ...(router ? { cycleNavigation: { ...router, depth: router.depth + routerDepthDelta } } : {}),
      garden: { ...pick(nav.get()), gdepth },
    };
  };

  function onChange(s, prev) {
    if (popping) return;
    if (!TRACKED.some(key => s[key] !== prev[key])) return;
    if (s.scene !== prev.scene && s.direction === 1) {
      depth += 1;
      history.pushState(entry(depth, 1), '', win.location.hash);
    } else history.replaceState(entry(depth), '', win.location.hash);
  }

  // Runs before the router's popstate listener (capture at the target): from here until the
  // restore, scene resets by the app (e.g. a refresh) must not rewrite the entry being entered.
  const onPopCapture = () => { popping = true; };

  async function onPop() {
    popping = false;
    const target = history.state?.garden;
    if (!target) return;
    const here = nav.get();
    const leavesDay = here.scene === 'day' && (target.scene !== 'day' || target.openDay !== here.openDay);
    if (leavesDay && here.dayGuard && !guardPassed) {
      // Unsaved edits: stand on the day again, ask, and only then step back for real.
      const back = depth > target.gdepth;
      if (back) history.pushState(entry(depth), '', win.location.hash);
      else history.back();
      if (await here.dayGuard()) {
        guardPassed = true;
        if (back) history.back();
        else history.forward();
      }
      return;
    }
    guardPassed = false;
    const direction = target.gdepth < depth ? -1 : 1;
    depth = target.gdepth;
    popping = true;
    try {
      nav.set({ ...pick(target), direction });
    } finally {
      popping = false;
    }
  }

  return {
    start() {
      // A reload keeps the entry (and its depth) only when the stage stands on that scene again;
      // otherwise this is the title screen, depth 0, and Back must not walk into the old scenes.
      const saved = history.state?.garden;
      depth = saved && saved.scene === nav.get().scene ? saved.gdepth ?? 0 : 0;
      history.replaceState(entry(depth), '', win.location.hash);
      unsubscribe = nav.subscribe(onChange);
      win.addEventListener('popstate', onPopCapture, { capture: true });
      win.addEventListener('popstate', onPop);
    },
    /** Steps back through history when the scene below is there; the caller has asked the day's guard. */
    back() {
      if (depth <= 0 || !history.state?.garden) return false;
      guardPassed = true;
      history.back();
      return true;
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
      win.removeEventListener('popstate', onPopCapture, { capture: true });
      win.removeEventListener('popstate', onPop);
    },
  };
}
