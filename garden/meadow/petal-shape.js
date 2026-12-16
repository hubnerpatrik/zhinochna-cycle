// garden/meadow/petal-shape.js — the outline of one gerbera petal and the flower's proportions.
// ─────────────────────────────────────────────
// Pure. A petal is long, narrow and pointed (Patrik's choice from the Copilot sheets,
// 2026-12-16): narrow at its base, widest a little past the middle, then a pointed tip.
// The same outline serves the garden heads, the flower scene and the landed day petal;
// `bend` curls it while it peels off.

import { brushPath } from './textures.js';

const lerp = (a, b, t) => a + (b - a) * t;

/** Radius of the brown heart, length and width of a day petal, in flower units. */
export const HEART = 25;
export const PETAL_LENGTH = 80;
export const PETAL_WIDTH = 11.5;

/** Half-width of the petal at `s` (0 = base, 1 = tip), as a share of the widest point. */
export function petalProfile(s) {
  if (s < 0.62) return 0.16 + 0.84 * Math.sin((Math.PI / 2) * (s / 0.62)) ** 0.72;
  return Math.max(0, Math.cos((Math.PI / 2) * ((s - 0.62) / 0.38))) ** 0.85;
}

const SAMPLES = [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.58, 0.68, 0.77, 0.85, 0.91, 0.95, 0.975, 0.992];

/** Outline points of a petal with its base at (0, 0), pointing up; `bend` curls it sideways. */
export function petalPoints(length, width, bend = 0) {
  const steps = 40;
  const spine = [];
  let x = 0;
  let y = 0;
  let heading = -Math.PI / 2;
  const ds = length / steps;
  for (let i = 0; i <= steps; i += 1) {
    spine.push([x, y, heading]);
    heading += (bend * (0.4 + 1.2 * (i / steps))) / steps;
    x += Math.cos(heading) * ds;
    y += Math.sin(heading) * ds;
  }
  const at = s => {
    const f = s * steps;
    const i = Math.min(steps - 1, Math.floor(f));
    const t = f - i;
    const [ax, ay, ah] = spine[i];
    const [bx, by, bh] = spine[i + 1];
    return [lerp(ax, bx, t), lerp(ay, by, t), lerp(ah, bh, t)];
  };
  const left = [];
  const right = [];
  for (const s of SAMPLES) {
    const [px, py, h] = at(s);
    const half = (width / 2) * petalProfile(s);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    left.push([px + nx * half, py + ny * half]);
    right.push([px - nx * half, py - ny * half]);
  }
  const [tx, ty] = at(1);
  return left.concat([[tx, ty]], right.reverse());
}

/** A closed Catmull-Rom curve through `points`, as SVG path data. */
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

/** Fine veins along a petal of the standard size, base at (0, 0). */
export const VEINS = `M0,-2 C.4,${-PETAL_LENGTH * 0.3} -.3,${-PETAL_LENGTH * 0.6} 0,${-PETAL_LENGTH * 0.9}`
  + `M-1.6,${-PETAL_LENGTH * 0.12} C-2.1,${-PETAL_LENGTH * 0.4} -1.6,${-PETAL_LENGTH * 0.66} -.6,${-PETAL_LENGTH * 0.86}`
  + `M1.6,${-PETAL_LENGTH * 0.12} C2.1,${-PETAL_LENGTH * 0.4} 1.6,${-PETAL_LENGTH * 0.66} .6,${-PETAL_LENGTH * 0.86}`;

/** The coral brush stroke behind a selected petal: from its middle out past its tip. */
export const SELECTION_STROKE = Object.freeze({
  length: PETAL_LENGTH * 1.05,
  thickness: PETAL_WIDTH * 2.1,
  from: HEART + PETAL_LENGTH * 0.62,
});
export const selectionStrokePath = () => brushPath(SELECTION_STROKE.length, SELECTION_STROKE.thickness,
  { seed: 21, amp: 0.04, inset: 0.08, frayStart: 0.16, frayEnd: 0.03, spatter: 7, steps: 70 });

/** A water drop (bleeding marker) of about 4 units. */
export const DROP = 'M0,-1.9 C1.1,-.4 1.4,.5 1.4,1 C1.4,1.9 .7,2.4 0,2.4 C-.7,2.4 -1.4,1.9 -1.4,1 C-1.4,.5 -1.1,-.4 0,-1.9Z';
