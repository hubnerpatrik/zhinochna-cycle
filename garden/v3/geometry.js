// garden/v3/geometry.js — where everything of the v3 garden stands. Pure.
// ─────────────────────────────────────────────
// Ported from the frozen prototype v3 (garden-redesign/v3/prototype-v3.html, Patrik,
// 2026-12-16): the gerbera petal, the diagonal rod with its coiled stems, the seven month
// slots that grow toward the current month, and the poses of the flower, day and sign-in
// scenes. All lengths are window pixels for a `width` × `height` window; `unitOf` scales the
// 1440 × 900 reference. The garden scrolls by panning along the rod (older months continue
// on a straight extension of the rod's start, so any number of months keeps v3's spacing).

const lerp = (a, b, t) => a + (b - a) * t;

// ─── the petal: a lancet with its base at (0,0) pointing up; `bend` curls it ───
export const HEART = 22;
export const PETAL_LENGTH = 78;
export const PETAL_WIDTH = 16;

/** Half-width of the petal at `s` (0 base … 1 tip), as a share of the widest point. */
export function petalProfile(s) {
  if (s < 0.56) return 0.1 + 0.9 * Math.sin((Math.PI / 2) * (s / 0.56)) ** 0.85;
  const u = (s - 0.56) / 0.44;
  return Math.max(0, Math.cos((Math.PI / 2) * u ** 2.4)) ** 0.55;
}

const SAMPLES = [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.58, 0.68, 0.77, 0.85, 0.91, 0.95, 0.975, 0.992];

/** Outline points of a petal of `length` and `width`, curled by `bend`. */
export function petalPoints(length, width, bend = 0) {
  const steps = 40;
  const spine = [];
  let x = 0;
  let y = 0;
  let turn = -Math.PI / 2;
  const ds = length / steps;
  for (let i = 0; i <= steps; i += 1) {
    spine.push([x, y, turn]);
    turn += (bend * (0.4 + (1.2 * i) / steps)) / steps;
    x += Math.cos(turn) * ds;
    y += Math.sin(turn) * ds;
  }
  const at = s => {
    const f = s * steps;
    const i = Math.min(steps - 1, Math.floor(f));
    const t = f - i;
    const a = spine[i];
    const b = spine[i + 1];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  };
  const left = [];
  const right = [];
  for (const s of SAMPLES) {
    const [px, py, th] = at(s);
    const w = (width / 2) * petalProfile(s);
    const nx = -Math.sin(th);
    const ny = Math.cos(th);
    left.push([px + nx * w, py + ny * w]);
    right.push([px - nx * w, py - ny * w]);
  }
  const notch = at(0.958);
  return left.concat([[notch[0], notch[1]]], right.reverse());
}

/** A closed Catmull-Rom curve through `points`, as an SVG path. */
export function smoothPath(points) {
  const n = points.length;
  const r = value => value.toFixed(2);
  let d = `M${r(points[0][0])},${r(points[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    d += `C${r(p1[0] + (p2[0] - p0[0]) / 6)},${r(p1[1] + (p2[1] - p0[1]) / 6)} ${r(p2[0] - (p3[0] - p1[0]) / 6)},${r(p2[1] - (p3[1] - p1[1]) / 6)} ${r(p2[0])},${r(p2[1])}`;
  }
  return `${d}Z`;
}

export const petalPath = (length, width, bend = 0) => smoothPath(petalPoints(length, width, bend));

/** The soft hover blob behind a garden head (seeded by the month's place). */
export function blobPath(index) {
  let s = index * 13 + 5;
  const random = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const points = [];
  for (let k = 0; k < 14; k += 1) {
    const a = (k / 14) * Math.PI * 2;
    const r = (k % 2 ? 118 : 128) + random() * 14;
    points.push([Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.62]);
  }
  return smoothPath(points);
}

// ─── the rod ───
export const unitOf = (width, height) => Math.min(width / 1440, height / 900);

/** A point of the rod at `t` (0 its start at the bottom left, 1 its end at the top right). */
export function rodPoint(t, width, height) {
  const A = [-0.03 * width, 1.04 * height];
  const C = [0.5 * width, 0.87 * height];
  const B = [1.05 * width, 0.27 * height];
  if (t < 0) return [A[0] + 2 * (C[0] - A[0]) * t, A[1] + 2 * (C[1] - A[1]) * t];
  const u = 1 - t;
  return [u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], u * u * A[1] + 2 * u * t * C[1] + t * t * B[1]];
}

/** The rod's unit normal at `t`, pointing up and to the left of the rod. */
export function rodNormal(t, width, height) {
  const a = rodPoint(Math.min(1, t) - 0.001, width, height);
  const b = rodPoint(Math.min(1, t + 0.001), width, height);
  let tx = b[0] - a[0];
  let ty = b[1] - a[1];
  const l = Math.hypot(tx, ty);
  tx /= l;
  ty /= l;
  return [ty, -tx];
}

/** The rod as an SVG polyline from `from` to its end. */
export function rodPath(from, width, height) {
  let d = '';
  const steps = Math.max(80, Math.ceil((1 - from) * 80));
  for (let i = 0; i <= steps; i += 1) {
    const p = rodPoint(lerp(from, 1, i / steps), width, height);
    d += `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  }
  return d;
}

/**
 * A stem coiled `turns` times around the rod between `t0` and `t1`: segments in front of and
 * behind the rod, and the end point where the stem leaves the rod.
 */
export function coilSegments(t0, t1, turns, amp, width, height) {
  const points = [];
  const n = 90;
  for (let i = 0; i <= n; i += 1) {
    const s = i / n;
    const t = lerp(t0, t1, s);
    const P = rodPoint(t, width, height);
    const N = rodNormal(t, width, height);
    const phase = s * (turns * Math.PI * 2 + Math.PI / 2);
    const o = amp * Math.sin(phase);
    points.push([P[0] + N[0] * o, P[1] + N[1] * o, Math.cos(phase)]);
  }
  const segments = [];
  let current = null;
  for (const p of points) {
    const front = p[2] >= 0;
    if (!current || current.front !== front) {
      if (current) current.points.push([p[0], p[1]]);
      current = { front, points: [] };
      segments.push(current);
    }
    current.points.push([p[0], p[1]]);
  }
  const end = points[points.length - 1];
  return { segments, end: [end[0], end[1]] };
}

// ─── month slots: d months before the current one (0 current, -1 the bud) ───
const V3_T = [0.765, 0.645, 0.53, 0.415, 0.3, 0.185, 0.07];
const V3_RAD = [98, 66, 60, 55, 51, 47, 44];
const V3_DX = [22, 10, -12, 14, -10, 12, -16];
const V3_SL = [236, 190, 176, 160, 146, 132, 118];
const V3_TILT = [-3, 3, -4, 5, -5, 4, -6];
export const SLOT_STEP = 0.115;
export const BUD_T = 0.885;
export const COIL_LENGTH = 0.05;

/** The v3 slot of a month `d` months before the current one. */
export function slotOf(d) {
  if (d < 0) return { t: BUD_T, rad: 0, dx: 8, sl: 84, tilt: 0, bud: true };
  if (d < V3_T.length) return { t: V3_T[d], rad: V3_RAD[d], dx: V3_DX[d], sl: V3_SL[d], tilt: V3_TILT[d], bud: false };
  const odd = d % 2 === 1;
  return { t: V3_T[V3_T.length - 1] - (d - V3_T.length + 1) * SLOT_STEP, rad: 42, dx: odd ? 12 : -14, sl: 112, tilt: odd ? 4 : -5, bud: false };
}

/** Where the stem of a slot leaves its coil (the end of the coil around the rod). */
export function anchorOf(slot, width, height) {
  const unit = unitOf(width, height);
  return coilSegments(slot.t - (slot.bud ? 0.035 : COIL_LENGTH), slot.t, 3, 10 * unit, width, height).end;
}

/** The head of a month in the garden: { x, y, rot, s, anchor }. */
export function gardenPose(slot, width, height) {
  const unit = unitOf(width, height);
  const anchor = anchorOf(slot, width, height);
  return { x: anchor[0] + slot.dx * unit, y: anchor[1] - slot.sl * unit, rot: slot.tilt, s: (slot.rad * unit) / 100, anchor };
}

// ─── panning along the line ───
/** How many slots the garden may pan back: the oldest month may come to the middle. */
export const panLimit = monthCount => Math.max(0, monthCount - 1 - 3);
export const clampPan = (value, monthCount) => Math.min(panLimit(monthCount), Math.max(0, value));
/** Slots of panning for a wheel delta (down goes back in time). */
export const wheelPan = delta => delta / 240;

/** The shift of the whole line when panned `u` slots back: the rod slides along itself. */
export function panShift(u, width, height) {
  if (!u) return { x: 0, y: 0 };
  const here = rodPoint(V3_T[0], width, height);
  const back = rodPoint(V3_T[0] - u * SLOT_STEP, width, height);
  return { x: here[0] - back[0], y: here[1] - back[1] };
}

// ─── scene poses ───
export const flowerPose = (width, height) => ({ x: 0.035 * width, y: 0.985 * height, rot: 0, s: (0.9 * height) / 100 });
export const dayPose = (width, height) => ({ x: 0.29 * width, y: 0.95 * height, dir: -94, L: 0.8 * height, Wd: 0.34 * 0.8 * height });
export const loginPose = (width, height) => ({ x: 0.27 * width, y: 0.5 * height, rot: -4, s: (0.36 * height) / 100 });

/** A point of a quadratic arc from `a` to `b`, lifted `lift` above both, at eased `e`. */
export function arcPoint(a, b, lift, e) {
  const c = { x: lerp(a.x, b.x, 0.5), y: Math.min(a.y, b.y) - lift };
  const u = 1 - e;
  return { x: u * u * a.x + 2 * u * e * c.x + e * e * b.x, y: u * u * a.y + 2 * u * e * c.y + e * e * b.y };
}

/** `target` plus whole turns, nearest to `current`. */
export const nearestTurn = (current, target) => target + 360 * Math.round((current - target) / 360);
/** Angle `a` toward `b` the short way round, at `t`. */
export const turnLerp = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

export const SELECTED_TURN = 40;
/** The head's turn that points day `index` of `count` up and to the right (nearest to `current`). */
export const selectedTurn = (index, count, current) => nearestTurn(current, SELECTED_TURN - index * (360 / count));
/** Days between `a` and `b` round the head of `count` petals. */
export const wrappedDistance = (a, b, count) => Math.min(Math.abs(a - b), count - Math.abs(a - b));

/** A day petal of a head at `pose` (turned `spin`) as a free petal: base, direction, size. */
export function petalInWindow(index, count, spin, pose) {
  const angle = pose.rot + spin + index * (360 / count);
  const a = (angle * Math.PI) / 180;
  return {
    x: pose.x + Math.sin(a) * HEART * pose.s,
    y: pose.y - Math.cos(a) * HEART * pose.s,
    dir: -90 + angle,
    L: PETAL_LENGTH * pose.s,
    Wd: PETAL_WIDTH * pose.s,
  };
}

/** A pose's local point of window point (`x`, `y`). */
export function toLocal(pose, x, y) {
  const a = (pose.rot * Math.PI) / 180;
  const dx = x - pose.x;
  const dy = y - pose.y;
  return [(dx * Math.cos(a) + dy * Math.sin(a)) / pose.s, (-dx * Math.sin(a) + dy * Math.cos(a)) / pose.s];
}

/** The stem of a head from under its disc to local point `v` (v3 curve). */
export function stemPath(v) {
  const d = Math.hypot(v[0], v[1]);
  return `M0,6 C0,${(d * 0.42).toFixed(1)} ${v[0].toFixed(1)},${(v[1] - d * 0.38).toFixed(1)} ${v[0].toFixed(1)},${v[1].toFixed(1)}`;
}
