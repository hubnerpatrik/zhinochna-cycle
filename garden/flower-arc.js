// garden/flower-arc.js — numbers of the flower scene: one month's days fanned along an arc. Pure.
// ─────────────────────────────────────────────
// The scene is drawn in a 1440×900 view box. Half a flower sits in the bottom-left corner
// (centre ARC.cx, ARC.cy); its outer petals are the days. `position` is the fractional arc
// offset (the day index at the focus angle), `selected` the springing selection (the selected
// petal grows). Positions -1 and `count` are the neighbour months at the arc ends.

export const ARC = Object.freeze({
  cx: 56,
  cy: 846,
  base: 160, // petal base radius
  length: 470, // petal length at scale 1
  width: 74,
  step: 9.4, // degrees between neighbouring days
  focus: -42, // angle of the day at the arc position
  extra: 3.6, // neighbours of the selected petal step aside
  minScale: 0.84,
  growScale: 0.4,
  lift: 26,
  visibleFrom: -140,
  visibleTo: 34,
  hitInner: 96,
  hitOuter: 800,
  hitFrom: -128,
  hitTo: 24,
  wheelPx: 60,
  wheelCap: 240,
  label: Object.freeze({ left: 390, right: 730, top: 292, bottom: 640, gap: 44 }),
});

const radians = degrees => (degrees * Math.PI) / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Angle (degrees, 0 = right, negative = up) of day `index`. */
export const petalAngle = (index, position, selected) => ARC.focus + (index - position) * ARC.step
  + ARC.extra * Math.tanh((index - selected) * 1.6);

/** Point at `angle` degrees and `radius` from the flower centre. */
export const pointAt = (angle, radius) => [ARC.cx + radius * Math.cos(radians(angle)), ARC.cy + radius * Math.sin(radians(angle))];

/** Where petal `index` lies: angle, scale, grow (1 when selected), base and tip radius. */
export function petalPlace(index, position, selected) {
  const grow = Math.max(0, 1 - Math.abs(index - selected));
  const angle = petalAngle(index, position, selected);
  const scale = ARC.minScale + ARC.growScale * grow;
  const base = ARC.base + ARC.lift * grow;
  return { angle, scale, grow, base, tip: base + ARC.length * scale };
}

/** The day nearest the arc position, clamped to the month. */
export const selectedIndex = (position, count) => clamp(Math.round(position), 0, count - 1);

/** Where the arc settles: a day, or one past either end (the neighbour month). */
export const settleIndex = (position, count) => clamp(Math.round(position), -1, count);

/** -1 / 1 when a settled index belongs to the previous / next month, else 0. */
export const wrapDirection = (index, count) => (index < 0 ? -1 : index >= count ? 1 : 0);

/** Past the neighbour petals the arc stretches like rubber (at most 0.6 of a step). */
export function rubberBand(value, count) {
  if (value < -1) return -1 - (1 - Math.exp(-(-1 - value))) * 0.6;
  if (value > count) return count + (1 - Math.exp(-(value - count))) * 0.6;
  return value;
}

/** Petals one wheel event moves: one per 60 px, lines and pages scaled, bursts capped. */
export function wheelPetals({ deltaX = 0, deltaY = 0, deltaMode = 0 }) {
  let delta = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX;
  if (deltaMode === 1) delta *= 33;
  else if (deltaMode === 2) delta *= 300;
  return clamp(delta, -ARC.wheelCap, ARC.wheelCap) / ARC.wheelPx;
}

/** Polar coordinates of a scene point around the flower centre. */
export const polarOf = (x, y) => ({ radius: Math.hypot(x - ARC.cx, y - ARC.cy), angle: (Math.atan2(y - ARC.cy, x - ARC.cx) * 180) / Math.PI });

/** The day under a scene point: generous, everything between the disc and past the tips. */
export function hitIndex(x, y, position, count) {
  const { radius, angle } = polarOf(x, y);
  if (radius < ARC.hitInner || radius > ARC.hitOuter || angle < ARC.hitFrom || angle > ARC.hitTo) return null;
  const index = Math.round(position + (angle - ARC.focus) / ARC.step);
  return index >= 0 && index < count ? index : null;
}

/** One spring step (stiffness k, damping c): a slight overshoot, then rest. */
export function springStep({ x, v }, to, dt, k = 190, c = 23) {
  const velocity = v + (-k * (x - to) - c * v) * dt;
  return { x: x + velocity * dt, v: velocity };
}

/** Where the day label hangs: beyond the selected tip, kept in the free middle of the scene. */
export function labelAnchor(place) {
  const [x, y] = pointAt(place.angle, place.tip + ARC.label.gap);
  return { x: clamp(x, ARC.label.left, ARC.label.right), y: clamp(y, ARC.label.top, ARC.label.bottom) };
}

/** The petal outline, base at the origin, pointing up (-y). */
export function petalPath(width = ARC.width, length = ARC.length) {
  const n = value => Math.round(value * 10) / 10;
  const w = width;
  const l = length;
  return `M0 0C${n(-w * 0.26)} -46 ${n(-w * 0.64)} ${n(-l * 0.56)} ${n(-w * 0.46)} ${n(-l + 24)}Q${n(-w * 0.3)} ${-l} ${n(-w * 0.1)} ${-l + 7}`
    + `L0 ${-l + 15}L${n(w * 0.1)} ${-l + 7}Q${n(w * 0.3)} ${-l} ${n(w * 0.46)} ${-l + 24}C${n(w * 0.64)} ${n(-l * 0.56)} ${n(w * 0.26)} -46 0 0Z`;
}
