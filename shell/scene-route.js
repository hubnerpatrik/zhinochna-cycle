// shell/scene-route.js — the Variant D scenes as URL state. Pure; the router imports it too.
// ─────────────────────────────────────────────
// One stage, four scenes: the garden (all months, the default), one month's flower
// (`view=flower&month=YYYY-MM`), one day's petal (`view=day&day=YYYY-MM-DD`) and that month's
// chart (`view=chart&month=YYYY-MM`). The classic UI ignores these parameters.

export const SCENES = Object.freeze(['garden', 'flower', 'day', 'chart']);
export const DEFAULT_SCENE = 'garden';

const pad = value => String(value).padStart(2, '0');
const scene = (name, month = null, day = null) => ({ scene: name, month, day });

/** "YYYY-MM" with a real month. */
export const isMonthKey = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** "YYYY-MM-DD" naming a real calendar day. */
export function isDayKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * The scene a URL asks for. An unknown view is the garden; a flower without a valid month
 * shows the month of the editor day, else this month; a day scene without a valid day shows
 * its month flower instead. The chart always belongs to a month, found the same way.
 */
export function resolveScene(params, { todayKey }) {
  const view = params.get('view');
  const name = SCENES.includes(view) ? view : DEFAULT_SCENE;
  const month = params.get('month');
  const day = params.get('day');
  if (name === 'day' && isDayKey(day)) return scene('day', day.slice(0, 7), day);
  if (name === 'flower' || name === 'day' || name === 'chart') {
    const fallback = isDayKey(day) ? day.slice(0, 7) : todayKey.slice(0, 7);
    return scene(name === 'chart' ? 'chart' : 'flower', isMonthKey(month) ? month : fallback);
  }
  return scene(name);
}

/** Canonical URL parameters of a scene; the garden adds none. */
export function sceneParams({ scene: name, month = null, day = null }) {
  const params = new URLSearchParams();
  if (name === DEFAULT_SCENE || !SCENES.includes(name)) return params;
  params.set('view', name);
  if (name === 'flower' || name === 'chart') params.set('month', month);
  if (name === 'day') params.set('day', day);
  return params;
}

/** The route of a scene of map `mapId`; without a map, My Maps. */
export function sceneRoute(mapId, state) {
  if (!mapId) return { screen: 'my-maps', params: new URLSearchParams() };
  const params = new URLSearchParams({ map: mapId });
  for (const [key, value] of sceneParams(state)) params.set(key, value);
  return { screen: 'active-map', params };
}

/** One scene up (Esc): day or chart → its month flower → garden. */
export function sceneUp(state) {
  if (state.scene === 'day') return scene('flower', state.month ?? state.day.slice(0, 7));
  if (state.scene === 'chart') return scene('flower', state.month);
  if (state.scene === 'flower') return scene('garden');
  return null;
}

/** The month `delta` months from `month` ("YYYY-MM"). */
export function neighbourMonth(month, delta) {
  const [year, index] = month.split('-').map(Number);
  const date = new Date(year, index - 1 + delta, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** The day `delta` days from `day` ("YYYY-MM-DD"). */
export function neighbourDay(day, delta) {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(year, month - 1, date + delta);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}
