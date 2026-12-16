// garden/meadow/meadow-line.js — where each month sits on the garden's stem line. Pure.
// ─────────────────────────────────────────────
// One stem rises from the bottom-left corner to the top right. The focused month sits at
// its bend; older months step down to the left and newer ones up to the right, each step a
// little shorter, smaller and paler, so the meadow fades into the distance (Copilot schema 1,
// approved by Patrik 2026-12-16). `focus` may be fractional while the garden glides.

const STEPS = 400;
const SPACING = 205; // first step from the focus, at the 1440 × 900 design size
const RATIO = 0.86; // each further step is this much shorter
export const HEAD_RADIUS = 112;

/** The window's scale against the 1440 × 900 design. */
export const unitOf = (width, height) => Math.min(width / 1440, height / 900);

/** A point of the line at parameter t ∈ [0, 1] (a quadratic through the bend at 60 % / 53 %). */
export function linePoint(t, width, height) {
  const a = [-0.04 * width, 0.98 * height];
  const bend = [0.6 * width, 0.53 * height];
  const b = [1.04 * width, 0.1 * height];
  const c = [2 * bend[0] - (a[0] + b[0]) / 2, 2 * bend[1] - (a[1] + b[1]) / 2];
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}

/** The line measured along its length: `at(s)` gives the point and unit tangent at length s. */
export function measureLine(width, height) {
  const table = [];
  let length = 0;
  let previous = linePoint(0, width, height);
  for (let i = 0; i <= STEPS; i += 1) {
    const point = linePoint(i / STEPS, width, height);
    length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    previous = point;
    table.push({ s: length, point });
  }
  const at = s => {
    let lo = 0;
    let hi = STEPS;
    const target = Math.max(0, Math.min(length, s));
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid].s < target) lo = mid; else hi = mid;
    }
    const a = table[lo];
    const b = table[hi];
    const span = b.s - a.s || 1;
    const t = (target - a.s) / span;
    const dx = b.point[0] - a.point[0];
    const dy = b.point[1] - a.point[1];
    const d = Math.hypot(dx, dy) || 1;
    return { point: [a.point[0] + dx * t, a.point[1] + dy * t], tangent: [dx / d, dy / d] };
  };
  const path = Array.from({ length: 121 }, (_, i) => linePoint(i / 120, width, height))
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  return { length, bend: table[STEPS / 2].s, at, path };
}

/** Distance along the line of a month `offset` steps from the focus (negative = older). */
export function monthDistance(offset, unit) {
  const step = SPACING * unit;
  return Math.sign(offset) * step * (1 - RATIO ** Math.abs(offset)) / (1 - RATIO);
}

/** The inverse of monthDistance: the (fractional) month offset at distance `ds` from the focus. */
export function offsetAt(ds, unit) {
  const reach = (SPACING * unit) / (1 - RATIO);
  const a = Math.min(Math.abs(ds), reach * 0.995);
  return (Math.sign(ds) * Math.log(1 - a / reach)) / Math.log(RATIO);
}

/** Size of a head `distance` months from the focus, as a share of the focused one. */
export const scaleAt = d => (d <= 1 ? 1 - 0.12 * d : d <= 2 ? 0.88 - 0.04 * (d - 1) : d <= 3 ? 0.84 - 0.04 * (d - 2) : 0.8);

/** Opacity of a head `distance` months from the focus. */
export const opacityAt = d => (d <= 1 ? 1 - 0.25 * d : d <= 2 ? 0.75 - 0.25 * (d - 1) : d <= 3 ? 0.5 - 0.15 * (d - 2) : Math.max(0.22, 0.35 - 0.04 * (d - 3)));

/** Where month `index` blooms while the garden is focused on `focus`. */
export function headPlace(index, focus, line, unit) {
  const offset = index - focus;
  const distance = Math.abs(offset);
  const scale = scaleAt(distance);
  const { point, tangent } = line.at(line.bend + monthDistance(offset, unit));
  const normal = [tangent[1], -tangent[0]];
  const radius = HEAD_RADIUS * unit * scale;
  return {
    offset,
    distance,
    scale,
    opacity: opacityAt(distance),
    anchor: point,
    normal,
    radius,
    x: point[0] + normal[0] * radius * 0.42,
    y: point[1] + normal[1] * radius * 0.42,
  };
}
