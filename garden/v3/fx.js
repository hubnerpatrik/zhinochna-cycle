// garden/v3/fx.js — the canvas layers of the v3 stage: torn stems, the free petal, bursts.
// ─────────────────────────────────────────────
// What changes shape while it moves (a stem that stretches and tears, a petal that curls and
// unfurls, a burst of specks) is drawn on a canvas each frame of its transition. A canvas
// redraw needs no style or layout work. Colours come from the D tokens, read once.

import { petalPoints, smoothPath, stemPath } from './geometry.js';

/** One full-window canvas; `draw(fn)` clears it and calls fn(context) in window pixels. */
export function createCanvasLayer(canvas, view = globalThis) {
  const context = canvas.getContext('2d');
  let ratio = 1;
  let width = 0;
  let height = 0;
  return {
    resize(w, h) {
      ratio = Math.min(2, view.devicePixelRatio || 1);
      width = w;
      height = h;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    },
    draw(fn) {
      if (!context) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      fn?.(context, width, height);
    },
    clear() { this.draw(null); },
  };
}

/** The colours the canvases paint with, read from the stage's token swatches. */
export function readPaint(swatches, view) {
  const paint = {};
  for (const element of swatches.querySelectorAll('[data-paint]')) paint[element.dataset.paint] = view.getComputedStyle(element).color;
  return paint;
}

const cubicPoint = (p0, p1, p2, p3, u) => {
  const v = 1 - u;
  return [
    v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
    v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1],
  ];
};

/**
 * A stem from under a head at `pose` to its local end `v` (stemPath's curve), stroked
 * `width` window pixels wide. `grown` (0…1) draws only the part nearest the end.
 */
export function drawStem(context, pose, v, { color, width, grown = 1 }) {
  if (grown <= 0) return;
  const d = Math.hypot(v[0], v[1]);
  const p0 = [0, 6];
  const p1 = [0, d * 0.42];
  const p2 = [v[0], v[1] - d * 0.38];
  const p3 = v;
  context.save();
  context.translate(pose.x, pose.y);
  context.rotate((pose.rot * Math.PI) / 180);
  context.scale(pose.s, pose.s);
  context.lineCap = 'round';
  context.strokeStyle = color;
  context.lineWidth = width / pose.s;
  context.beginPath();
  if (grown >= 1) context.stroke(new Path2D(stemPath(v)));
  else {
    const steps = 40;
    for (let i = 0; i <= steps; i += 1) {
      const point = cubicPoint(p0, p1, p2, p3, 1 - grown * (i / steps));
      if (i) context.lineTo(point[0], point[1]);
      else context.moveTo(point[0], point[1]);
    }
    context.stroke();
  }
  context.restore();
}

/**
 * A free petal `at` { x, y, dir, L, Wd, bend, shadow } in look `state` (the stops and edge
 * of that look in `paint`).
 */
export function drawPetal(context, at, state, paint) {
  const bend = at.bend || 0;
  context.save();
  context.translate(at.x, at.y);
  context.rotate(((at.dir + 90) * Math.PI) / 180);
  const body = new Path2D(smoothPath(petalPoints(at.L, at.Wd, bend)));
  const fill = context.createLinearGradient(0, 0, 0, -at.L);
  fill.addColorStop(0, paint[`${state}-0`]);
  fill.addColorStop(state === 'rec' ? 0.45 : 0.5, paint[`${state}-1`] ?? paint[`${state}-0`]);
  fill.addColorStop(1, paint[`${state}-2`]);
  const shadow = at.shadow || 0;
  if (shadow > 0.01) {
    context.shadowColor = `rgba(90, 40, 55, ${(0.08 + 0.2 * shadow).toFixed(3)})`;
    context.shadowBlur = 10 + 22 * shadow;
    context.shadowOffsetY = 6 + 16 * shadow;
  }
  context.fillStyle = fill;
  context.fill(body);
  context.shadowColor = 'transparent';
  context.lineWidth = 1.2;
  context.strokeStyle = paint[`${state}-edge`];
  if (state === 'future' || state === 'spot') context.setLineDash(state === 'spot' ? [1.6, 3] : [6, 4]);
  context.stroke(body);
  context.setLineDash([]);
  context.translate(0, -at.L * 0.08);
  const sheen = new Path2D(smoothPath(petalPoints(at.L * 0.7, at.Wd * 0.2, bend * 0.7)));
  const light = context.createLinearGradient(-at.Wd * 0.1, 0, at.Wd * 0.1, 0);
  light.addColorStop(0, 'rgba(255, 255, 255, 0)');
  light.addColorStop(0.5, 'rgba(255, 255, 255, 0.7)');
  light.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.globalAlpha = 0.55;
  context.fillStyle = light;
  context.fill(sheen);
  context.restore();
}

/** A burst of `count` specks and a ring from (x, y), at progress p (eased e). */
export function drawBurst(context, burst, e, p, unit) {
  context.save();
  for (const speck of burst.specks) {
    context.save();
    context.translate(burst.x + Math.cos(speck.a) * speck.d * e, burst.y + Math.sin(speck.a) * speck.d * e + 10 * p * p * unit);
    context.rotate(((speck.r + 120 * p) * Math.PI) / 180);
    context.globalAlpha = 1 - p;
    context.fillStyle = speck.color;
    context.beginPath();
    context.ellipse(0, 0, 3.2 * unit, 1.6 * unit, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  if (burst.ring) {
    context.globalAlpha = 0.9 * (1 - p);
    context.strokeStyle = burst.ring;
    context.lineWidth = 1.6 * (1 - p) + 0.2;
    context.beginPath();
    context.arc(burst.x, burst.y, 4 + 44 * unit * e, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

/** The specks of a burst (seeded by the caller's random). */
export function makeBurst(x, y, colors, count, distance, ring, unit, random = Math.random) {
  const specks = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + random() * 0.6,
    d: distance * (0.6 + random() * 0.6) * unit,
    r: random() * 180,
    color: colors[i % colors.length],
  }));
  return { x, y, specks, ring };
}
