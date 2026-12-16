// garden/garden-layout.js — where things sit in the garden scene (Z-Garden-V1 "Diagonála"). Pure.
// ─────────────────────────────────────────────
// The scene is drawn in a 1440 × 900 view box. One ink rod rises from the bottom-left corner
// to the right edge. Every month is a slot along it: its stem coils around the rod between
// `xa` and `xb`, then rises to a head of radius `r` centred `lift` above the rod at `hx`.
// Slot 6 is the month in focus (the biggest head, just right of centre); older months sit
// left in smaller slots, the next month (a bud) to the right. A fractional slot is a blend
// of its neighbours, so scrolling slides every month smoothly along the rod.

export const SCENE = Object.freeze({ width: 1440, height: 900 });
export const FOCUS_SLOT = 6;
/** Outer radius of a month head in head units (the head symbol and its day petals). */
export const HEAD_UNITS = 270;
/** One month per this many pixels of wheel delta, or of drag along the rod. */
export const WHEEL_PER_MONTH = 240;
export const DRAG_PER_MONTH = 200;
/** Unit vector along the rod at its middle, for projecting a drag onto it. */
export const ROD_DIRECTION = Object.freeze([0.906, -0.423]);

// The V1 composition, slot by slot, plus two slots right of the focus.
const SLOTS = Object.freeze([
  { xa: 24, xb: 92, turns: 1.5, hx: 106, lift: 150, r: 41, w: 3.4, bend: 10 },
  { xa: 110, xb: 180, turns: 1.5, hx: 194, lift: 184, r: 47, w: 3.6, bend: -12 },
  { xa: 198, xb: 276, turns: 2, hx: 292, lift: 218, r: 54, w: 3.9, bend: 12 },
  { xa: 294, xb: 384, turns: 2, hx: 402, lift: 250, r: 62, w: 4.2, bend: -14 },
  { xa: 402, xb: 504, turns: 2, hx: 522, lift: 282, r: 71, w: 4.6, bend: 14 },
  { xa: 522, xb: 638, turns: 2.5, hx: 658, lift: 318, r: 83, w: 5.0, bend: -16 },
  { xa: 690, xb: 880, turns: 2.5, hx: 902, lift: 262, r: 146, w: 6.2, bend: 10 },
  { xa: 1040, xb: 1150, turns: 2, hx: 1172, lift: 250, r: 76, w: 4.6, bend: -12 },
  { xa: 1330, xb: 1420, turns: 2, hx: 1440, lift: 230, r: 64, w: 4.2, bend: 12 },
]);
const LEFT_STEP = 96; // slots left of slot 0 keep shrinking off the left edge
const RIGHT_STEP = 300; // slots right of the last one walk off the right edge
// Slots inside this range are drawn; everything else is off screen.
const DRAWN = Object.freeze({ min: -1.4, max: 9.4 });

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Height of the rod's centre line at `x`. */
export function rodY(x) {
  const s = Math.max(0, (x + 30) / 1490);
  return 856 - 558 * s ** 1.22;
}

/** Brush width of the rod at `x`: thick at the corner, thinner to the right. */
export const rodWidth = x => 19 - 10 * clamp((x + 30) / 1490, 0, 1);

/** Point, unit tangent and unit normal (pointing up-left, above the rod) at `x`. */
export function rodFrame(x) {
  const h = 0.5;
  const slope = (rodY(x + h) - rodY(x - h)) / (2 * h);
  const length = Math.hypot(1, slope);
  return { point: [x, rodY(x)], tangent: [1 / length, slope / length], normal: [slope / length, -1 / length] };
}

/** The slot at a (possibly fractional) position `q`. */
export function slotAt(q) {
  const last = SLOTS.length - 1;
  if (q >= last) {
    const shift = RIGHT_STEP * (q - last);
    const base = SLOTS[last];
    return { ...base, xa: base.xa + shift, xb: base.xb + shift, hx: base.hx + shift };
  }
  if (q < 0) {
    const shift = LEFT_STEP * q;
    const base = SLOTS[0];
    const shrink = Math.max(0.4, 1 + 0.18 * q);
    return { ...base, xa: base.xa + shift, xb: base.xb + shift, hx: base.hx + shift, r: base.r * shrink, lift: base.lift * shrink };
  }
  const index = Math.floor(q);
  const fraction = q - index;
  const a = SLOTS[index];
  const b = SLOTS[index + 1];
  return Object.fromEntries(Object.keys(a).map(key => [key, a[key] + (b[key] - a[key]) * fraction]));
}

/** Slot position of month `index` while month `focus` (fractional while moving) is in focus. */
export const slotPosition = (index, focus) => index - focus + FOCUS_SLOT;

/** The slot of month `index` while month `focus` is in focus. */
export const monthSlot = (index, focus) => slotAt(slotPosition(index, focus));

/** Indices of the months drawn for `focus`, as { first, last } (empty when last < first). */
export function visibleRange(count, focus) {
  const first = Math.max(0, Math.ceil(focus - FOCUS_SLOT + DRAWN.min));
  const last = Math.min(count - 1, Math.floor(focus - FOCUS_SLOT + DRAWN.max));
  return { first, last };
}

/** Where scrolling may settle: from the oldest month to the month of today. */
export function clampFocus(value, maxFocus, { rubber = false } = {}) {
  if (!rubber) return clamp(Math.round(value), 0, Math.max(0, maxFocus));
  const over = (edge, distance) => edge + Math.sign(distance) * (1 - Math.exp(-Math.abs(distance))) * 0.4;
  if (value < 0) return over(0, value);
  if (value > maxFocus) return over(maxFocus, value - maxFocus);
  return value;
}

/**
 * Where a wheel or drag gesture that started on month `from` settles: a small nudge stays,
 * anything more moves at least one month in its direction, so one wheel notch is one month.
 */
export function settleFrom(from, value) {
  const moved = value - from;
  if (Math.abs(moved) < 0.15) return from;
  return from + Math.sign(moved) * Math.max(1, Math.round(Math.abs(moved)));
}

/** Head centre (unlifted) of a slot. */
export const headCentre = slot => [slot.hx, rodY(slot.hx) - slot.lift];

const round = value => Math.round(value * 10) / 10;
const pointText = ([x, y]) => `${round(x)} ${round(y)}`;
const polyline = run => `M${run.map(pointText).join('L')}`;

/**
 * The coil of a stem around the rod, grown to `grow` (0–1, for the entrance). Points where
 * the stem passes in front of the rod form the `front` runs, behind it the `back` runs.
 * Returns path data for both, a highlight along the middle of every front run, the last
 * point and the rod tangent where the coil ends.
 */
export function coilPaths(slot, stemWidth = slot.w, grow = 1) {
  const steps = Math.max(40, Math.round((slot.xb - slot.xa) / 1.5));
  const runs = { front: [], back: [] };
  let run = null;
  let side = null;
  let last = null;
  for (let step = 0; step <= steps; step += 1) {
    const u = step / steps;
    if (u > grow + 1e-9) break;
    const x = slot.xa + (slot.xb - slot.xa) * u;
    const { point, normal } = rodFrame(x);
    const radius = rodWidth(x) / 2 + stemWidth / 2 + 3.5;
    const phase = 2 * Math.PI * slot.turns * (u - 1) + Math.PI / 2;
    const offset = radius * Math.sin(phase);
    const here = [point[0] + normal[0] * offset, point[1] + normal[1] * offset];
    const nextSide = Math.cos(phase) >= 0 ? 'front' : 'back';
    if (nextSide !== side) {
      if (run && run.length > 1) runs[side].push(run);
      run = last ? [last] : [];
      side = nextSide;
    }
    run.push(here);
    last = here;
  }
  if (run && run.length > 1) runs[side].push(run);
  const toPath = list => list.map(polyline).join('');
  const highlight = runs.front.map(item => {
    const from = Math.floor(item.length * 0.3);
    const to = Math.max(from + 2, Math.ceil(item.length * 0.7));
    return polyline(item.slice(from, to));
  }).join('');
  return {
    front: toPath(runs.front),
    back: toPath(runs.back),
    highlight,
    end: last ?? rodFrame(slot.xa).point,
    tangent: rodFrame(slot.xb).tangent,
    frontRuns: runs.front.length,
    backRuns: runs.back.length,
  };
}

const bezier = (a, b, c, d, t) => {
  const u = 1 - t;
  return [0, 1].map(axis => u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis]);
};

/**
 * The stem from the end of the coil up into the head: it leaves along the rod, then turns up.
 * `head` is where it meets the head; `grow` (0–1) draws part of it. `at(t)` gives a point on it.
 */
export function risePath(end, tangent, head, slot, grow = 1) {
  const c1 = [end[0] + tangent[0] * 30 - slot.bend * 0.6, end[1] + tangent[1] * 30 - 14];
  const c2 = [head[0] + slot.bend, head[1] + (end[1] - head[1]) * 0.6];
  const at = t => bezier(end, c1, c2, head, t);
  const points = [];
  if (grow > 0) for (let step = 0; step <= 22; step += 1) points.push(at((step / 22) * Math.min(1, grow)));
  return { d: points.length ? polyline(points) : '', points, at };
}

/**
 * A cycle start on the rod at `fraction` (0–1) of the month's coil: a notch across the rod,
 * a small leaf hanging below it and the place of its "C6" label.
 */
export function startMark(slot, fraction) {
  const x = slot.xa + (slot.xb - slot.xa) * fraction;
  const { point: p, tangent: t, normal: n } = rodFrame(x);
  const half = rodWidth(x) / 2 + 5;
  const along = (distance, shift = 0) => [p[0] - n[0] * distance + t[0] * shift, p[1] - n[1] * distance + t[1] * shift];
  const base = along(half + 2);
  const tip = along(half + 20, 8);
  const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2];
  const sideA = [mid[0] + t[0] * 7, mid[1] + t[1] * 7];
  const sideB = [mid[0] - t[0] * 6, mid[1] - t[1] * 6];
  const label = along(half + 36, 10);
  return {
    x,
    notch: `M${pointText(along(-half))}L${pointText(along(half))}`,
    leaf: `M${pointText(base)}Q${pointText(sideA)} ${pointText(tip)}Q${pointText(sideB)} ${pointText(base)}Z`,
    label: label.map(round),
  };
}

/** Angle (degrees, clockwise from up) of day `day` (1-based) on a head of `count` petals. */
export const petalTurn = (day, count) => ((day - 0.5) * 360) / count;

/**
 * Hit score of a pointer at `point` against one drawn month (head centre, radius, rising stem
 * points, coil span): below 1 is a hit, lower is closer. Generous on purpose.
 */
export function hitScore(point, month) {
  const [x, y] = point;
  let score = Math.hypot(x - month.head[0], y - month.head[1]) / (month.radius + 38);
  for (let index = 0; index < month.rise.length; index += 2) {
    score = Math.min(score, Math.hypot(x - month.rise[index][0], y - month.rise[index][1]) / 30);
  }
  if (x > month.xa - 8 && x < month.xb + 8 && Math.abs(y - rodY(x)) < 30) score = Math.min(score, 0.8);
  return score;
}

/** The month under `point`, or -1: the best hit score below 1. */
export function hitMonth(point, months) {
  let best = -1;
  let bestScore = 1;
  for (const month of months) {
    const score = hitScore(point, month);
    if (score < bestScore) {
      bestScore = score;
      best = month.index;
    }
  }
  return best;
}

/** The rod outline as a brush stroke (thick start, wobbly edges, dry tapered end). */
export function rodOutline() {
  const wobble = x => Math.sin(x * 0.031) * 0.9 + Math.sin(x * 0.113 + 1.3) * 0.6;
  const upper = [];
  const lower = [];
  for (let x = -40; x <= 1470; x += 6) {
    const { point, normal } = rodFrame(x);
    const half = rodWidth(x) / 2;
    const taper = x > 1340 ? Math.max(0.15, 1 - (x - 1340) / 160) : 1;
    const a = (half + wobble(x)) * taper;
    const b = (half - wobble(x + 50) * 0.7) * taper;
    upper.push([point[0] + normal[0] * a, point[1] + normal[1] * a]);
    lower.push([point[0] - normal[0] * b, point[1] - normal[1] * b]);
  }
  const line = (from, to, shift) => {
    const points = [];
    for (let x = from; x <= to; x += 8) {
      const { point, normal } = rodFrame(x);
      points.push([point[0] + normal[0] * shift, point[1] + normal[1] * shift]);
    }
    return polyline(points);
  };
  return {
    body: `M${upper.map(pointText).join('L')}L${lower.reverse().map(pointText).join('L')}Z`,
    dry: line(0, 1340, 1.5),
    tail: line(1330, 1470, -9),
  };
}
