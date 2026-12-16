// garden/ray-petal.js — the one petal shape of Variant D. Pure.
// ─────────────────────────────────────────────
// A flower ray petal (v3 design, frozen by Patrik on 2026-12-16): narrow at the base, widest a
// little past half its length, rounding into a broad tip with a small notch in the middle, like
// the petals in his photos. The outline is built along a spine, so the same petal can curl
// (`bend`) while it is peeled off. Every Variant D petal draws this one outline at its own size:
// garden heads, the Flower scene, the flower heart and the big day petal.

const n = value => Math.round(value * 10) / 10 + 0; // + 0 turns -0 into 0
const lerp = (a, b, t) => a + (b - a) * t;

/** Width profile along the petal, 0 at the base, 1 at the widest point (s = 0.56), 0 at the tip. */
export function petalProfile(s) {
  if (s < 0.56) return 0.1 + 0.9 * Math.sin((Math.PI / 2) * (s / 0.56)) ** 0.85;
  const u = (s - 0.56) / 0.44;
  return Math.max(0, Math.cos((Math.PI / 2) * u ** 2.4)) ** 0.55;
}

// Where the outline is sampled along the spine (denser at the tip, where the notch is).
const SAMPLES = [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.58, 0.68, 0.77, 0.85, 0.91, 0.95, 0.975, 0.992];
const NOTCH = 0.958;
const SPINE_STEPS = 40;

/** Outline points in petal space: base at the origin, tip towards -y (`along` = -y, `across` = x). */
export function petalPoints(length, half, bend = 0) {
  const spine = [];
  let x = 0;
  let y = 0;
  let angle = -Math.PI / 2;
  const step = length / SPINE_STEPS;
  for (let index = 0; index <= SPINE_STEPS; index += 1) {
    spine.push([x, y, angle]);
    angle += (bend * (0.4 + (1.2 * index) / SPINE_STEPS)) / SPINE_STEPS;
    x += Math.cos(angle) * step;
    y += Math.sin(angle) * step;
  }
  const at = s => {
    const f = s * SPINE_STEPS;
    const index = Math.min(SPINE_STEPS - 1, Math.floor(f));
    const t = f - index;
    const [a, b] = [spine[index], spine[index + 1]];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  };
  const left = [];
  const right = [];
  for (const s of SAMPLES) {
    const [px, py, th] = at(s);
    const w = half * petalProfile(s);
    const [nx, ny] = [-Math.sin(th), Math.cos(th)];
    left.push([px + nx * w, py + ny * w]);
    right.push([px - nx * w, py - ny * w]);
  }
  const notch = at(NOTCH);
  return [...left, [notch[0], notch[1]], ...right.reverse()];
}

/** A closed Catmull-Rom curve through `points`, as cubic Béziers. */
function smoothPath(points, place) {
  const count = points.length;
  const p = index => points[(index + count) % count];
  let d = `M${place(p(0))}`;
  for (let index = 0; index < count; index += 1) {
    const [p0, p1, p2, p3] = [p(index - 1), p(index), p(index + 1), p(index + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${place(c1)} ${place(c2)} ${place(p2)}`;
  }
  return `${d}Z`;
}

/**
 * The outline of a ray petal `length` long and `half` wide on each side of its middle line.
 * `start` is where the base sits along the line, `cross` shifts the middle line sideways;
 * `axis` is 'up' (base at the origin side, tip towards -y) or 'right' (tip towards +x);
 * `bend` curls the petal sideways (radians over its length, 0 = straight).
 */
export function rayPetalPath({ length, half, start = 0, cross = 0, axis = 'up', bend = 0 }) {
  const place = ([x, y]) => {
    const along = start - y;
    const across = cross + x;
    return axis === 'right' ? `${n(along)} ${n(across)}` : `${n(across)} ${n(-along)}`;
  };
  return smoothPath(petalPoints(length, half, bend), place);
}
