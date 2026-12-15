// garden/petal-geometry.js — numbers for the month wheel (d-spec-v2 §3.12). Pure.
// ─────────────────────────────────────────────
// The wheel is drawn in a 680-unit viewBox around (340, 340). Petal 0 points right at 0°,
// where the fixed notch is; the rotor turns by rotationFor(index) so the selected petal
// sits at the notch. Hit testing is polar maths, so it is right mid-rotation too.

export const WHEEL = Object.freeze({
  size: 680,
  center: 340,
  inner: 106,
  base: 112,
  tip: 262,
  numeral: 282,
  tick: 296,
  ring: 306,
});

const radians = degrees => (degrees * Math.PI) / 180;
const clampIndex = (index, count) => Math.max(0, Math.min(count - 1, index));

/** Angle of petal `index` on the rotor, in degrees clockwise from the notch. */
export const petalAngle = (index, count) => (index * 360) / count;

/** Rotor rotation that brings petal `index` to the notch. */
export const rotationFor = (index, count) => (index === 0 ? 0 : -petalAngle(index, count));

/** Arc length of one petal's sector at radius `radius`, in viewBox units. */
export const sectorWidth = (count, radius) => (2 * Math.PI * radius) / count;

/** Point at `angle` degrees and `radius` around `center` (0 for offsets from the centre). */
export function polar(angle, radius, center = WHEEL.center) {
  return [center + radius * Math.cos(radians(angle)), center + radius * Math.sin(radians(angle))];
}

/** Petal under an offset (dx, dy) from the centre, in viewBox units; -1 outside the petal ring. */
export function hitTest(dx, dy, rotation, count) {
  const radius = Math.hypot(dx, dy);
  if (radius < WHEEL.base || radius > WHEEL.ring) return -1;
  const step = 360 / count;
  const local = (Math.atan2(dy, dx) * 180) / Math.PI - rotation;
  return ((Math.round(local / step) % count) + count) % count;
}

/** The petal nearest the notch for a rotor rotation, clamped to the month. */
export const indexAtRotation = (rotation, count) => clampIndex(Math.round(-rotation / (360 / count)), count);

/** The petal a key move lands on: `{ delta }` steps or `{ edge: 'first' | 'last' }`. */
export function moveIndex(index, count, { delta = 0, edge = null } = {}) {
  if (edge === 'first') return 0;
  if (edge === 'last') return count - 1;
  return clampIndex(index + delta, count);
}

const round = value => Math.round(value * 10) / 10;

/** Annular sector path for the hover underlay of the petal at the notch. */
export function sectorPath(count, inner = WHEEL.inner + 4, outer = 272) {
  const half = 180 / count;
  const [x1, y1] = polar(-half, inner);
  const [x2, y2] = polar(-half, outer);
  const [x3, y3] = polar(half, outer);
  const [x4, y4] = polar(half, inner);
  return `M${round(x1)} ${round(y1)}L${round(x2)} ${round(y2)}A${outer} ${outer} 0 0 1 ${round(x3)} ${round(y3)}`
    + `L${round(x4)} ${round(y4)}A${inner} ${inner} 0 0 0 ${round(x1)} ${round(y1)}Z`;
}
