// garden/spring/underline.js — the garden's one underline: a dry-brush swathe behind a word.
// ─────────────────────────────────────────────
// Shared by every place in the new look that marks a word as hovered, focused or chosen (title
// menu, the garden's map name, the month's weekday and Open petal, day page rows, drop-down
// options). One element, three states, all switched by classes:
//   off   – nothing
//   hover – a thin frayed stroke under the word and a crisp hairline, drawn in from the left
//   on    – the full swathe drawn over it (with its spatter); the hairline stays
// The look of "on" comes in three variations, picked by `data-underline` on <html> (default A):
//   A – swathe + a crisp hairline through its lower part that overshoots the frayed tail
//       (snow inside the paint, ink past it)
//   B – swathe with a snow strip through its middle: the word sits on the strip in ink
//   C – a lighter, lower dry stroke with more spatter and no hairline
// Shapes are baked once (torn edges in the path, no live SVG filters) and stretched to the box;
// motion is transform/opacity only (styles/spring/underline.css).

import { rng } from './atl.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 400;
const TOP = 13;
const BOTTOM = 47;
const f = n => Number(Math.min(W, Math.max(0, n)).toFixed(1));
const fy = n => Number(Math.min(60, Math.max(0, n)).toFixed(1));

/** Smooth 1-D wobble: a few sines with seeded phases (cheap, stable, no lattice artefacts). */
function wobble(r) {
  const waves = [[0.019, 1.1], [0.047, 0.55], [0.13, 0.28]].map(([k, a]) => [k, a, r() * Math.PI * 2]);
  return x => waves.reduce((sum, [k, a, p]) => sum + a * Math.sin(x * k + p), 0);
}

/** A ragged horizontal edge from x0 to x1 (step ~4 units) with the odd bristle sticking out. */
function edge(r, x0, x1, base, outward) {
  const wave = wobble(r);
  const out = [];
  const dir = Math.sign(x1 - x0);
  const steps = Math.max(2, Math.round(Math.abs(x1 - x0) / 4));
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps + (i && i < steps ? (r() - 0.5) * 2 * dir : 0);
    let y = base + wave(x) + (r() - 0.5) * 0.9;
    if (i && i < steps && r() < 0.1) y += outward * (1.6 + r() * 2.4); // a stray hair
    out.push([x, y]);
  }
  return out;
}

/**
 * Fingers of a dry end, from the corner at y0 to y1 (top → bottom on the right, bottom → top on
 * the left): each bristle tapers to a tip at `tipX()`, the notches between them sit at `notchX()`.
 */
function fingers(r, count, y0, y1, tipX, notchX) {
  const out = [];
  // Uneven bristle widths: some clumps are fat, some are single hairs.
  const widths = Array.from({ length: count }, () => 0.35 + r() * 1.3);
  const total = widths.reduce((a, b) => a + b, 0);
  let y = y0;
  widths.forEach((w, i) => {
    const span = ((y1 - y0) * w) / total;
    out.push([tipX(w), y + span * (0.3 + r() * 0.4)]);
    y += span;
    if (i < count - 1) out.push([notchX(), y]);
  });
  return out;
}

const poly = pts => `M ${pts.map(([x, y]) => `${f(x)} ${fy(y)}`).join(' L ')} Z`;

function drop(x, y, rx, ry) {
  // A blob of 8 points: wet paint, a little lopsided.
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    const k = i % 3 === 0 ? 1.15 : 0.92;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
  return poly(pts);
}

/** One baked underline: { body, streaks, spatter, spatterExtra, strip }. */
function bake(seed) {
  const r = rng(seed * 37 + 11);
  const headX = 18 + r() * 6;
  const tailX = 328 + r() * 14;
  const top = edge(r, headX, tailX, TOP + 0.5, -1);
  const bottom = edge(r, tailX, headX, BOTTOM - 0.5, 1);
  const tail = fingers(r, 7 + Math.floor(r() * 4), top.at(-1)[1], bottom[0][1],
    w => (w < 0.7 ? 372 + r() * 27 : 346 + r() * 44), () => tailX - 6 + r() * 26);
  // The longest bristle always runs out to the end of the box.
  const longest = tail.filter((_, i) => i % 2 === 0).reduce((a, b) => (b[0] > a[0] ? b : a));
  longest[0] = 390 + r() * 9;
  const head = fingers(r, 4 + Math.floor(r() * 3), bottom.at(-1)[1], top[0][1],
    w => (w < 0.7 ? 1 + r() * 7 : 6 + r() * 10), () => headX - r() * 4);
  const body = poly([...top, ...tail, ...bottom, ...head]);

  // Dry streaks: thin pale slivers along the stroke (shown on the big ribbons only).
  const streaks = Array.from({ length: 5 }, () => {
    const y = TOP + 5 + r() * (BOTTOM - TOP - 10);
    const x0 = 40 + r() * 160;
    const x1 = Math.min(396, x0 + 90 + r() * 170);
    const h = 0.5 + r() * 0.8;
    return `M ${f(x0)} ${fy(y)} L ${f(x1)} ${fy(y + (r() - 0.5) * 2)} L ${f(x1 - 30)} ${fy(y + h)} L ${f(x0 + 12)} ${fy(y + h * 1.4)} Z`;
  }).join(' ');

  // Spatter flicked off the ends: a few drops always, more for the lighter variation.
  const flick = (n, near) => Array.from({ length: n }, () => {
    const right = near === 'tail' || r() > 0.3;
    const x = right ? 340 + r() * 52 : 4 + r() * 30;
    const above = r() > 0.5;
    const y = above ? 3 + r() * 8 : 50 + r() * 7;
    const rad = 0.8 + r() * 1.9;
    return drop(x, y, rad * 1.3, rad);
  });
  const spatter = flick(4, 'tail');
  const spatterExtra = flick(7, 'both');

  // Variant B's snow strip, in its own 100 × 100 box: ends torn in a few zig-zags.
  const sr = rng(seed * 53 + 7);
  const left = Array.from({ length: 5 }, (_, i) => [7 + sr() * 4, 100 - i * 25]);
  const right = Array.from({ length: 5 }, (_, i) => [88 + sr() * 5, i * 25]);
  const strip = `M ${[[left.at(-1)[0] + 2, 0], ...right, ...left].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(0)}`).join(' L ')} Z`;

  return { body, streaks, spatter, spatterExtra, strip };
}

export const UNDERLINE_SHAPES = Object.freeze([1, 2, 3, 4].map(bake));

export function underlineShape(seed = 0) {
  const n = UNDERLINE_SHAPES.length;
  return UNDERLINE_SHAPES[((Math.trunc(seed) % n) + n) % n];
}

/** The state an item's underline shows: chosen or focused → on, pointer over it → hover. */
export function underlineState({ selected = false, focused = false, hovered = false } = {}) {
  if (selected || focused) return 'on';
  return hovered ? 'hover' : 'off';
}

/** Draws `underline` in (off → on) after `delay` ms, on the next frame so the transition runs. */
export function paintIn(underline, delay = 0) {
  const run = () => requestAnimationFrame(() => underline.update({ state: 'on' }));
  if (delay > 0) setTimeout(run, delay); else run();
}

function svg(className, paths, color, viewBox = `0 0 ${W} 60`) {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('preserveAspectRatio', 'none');
  el.setAttribute('focusable', 'false');
  el.setAttribute('class', className);
  for (const [d, cls] of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    if (cls) path.setAttribute('class', cls);
    else path.setAttribute('fill', color);
    el.append(path);
  }
  return el;
}

function span(className, ...children) {
  const el = document.createElement('span');
  el.className = className;
  el.append(...children);
  return el;
}

const STATE_CLASSES = { off: [], hover: ['is-hover'], on: ['is-hover', 'is-on'] };

/**
 * The underline element. Position and size it with `className` (it is absolutely positioned and
 * stretches the shape to its box, like the old brush stroke). `size: 'lg'` keeps the dry streaks
 * (big title ribbons). `color` is the paint (any CSS colour, also a var()). `hover: false` leaves
 * out the thin stroke for places that only go off ↔ on (one painted layer less to raster).
 */
export function createUnderline(props = {}) {
  const state = { color: 'var(--g-teal)', seed: 0, state: 'off', size: 'md', hover: true, className: '', ...props };
  const el = span('');
  el.setAttribute('aria-hidden', 'true');
  let built = '';

  const build = () => {
    const shape = underlineShape(state.seed);
    const thin = state.hover && span('gs-ul-layer gs-ul-thin', span('gs-ul-in', svg('gs-ul-art', [[shape.body]], state.color)));
    const full = span('gs-ul-layer gs-ul-full', span('gs-ul-in',
      svg('gs-ul-art', [[shape.body], [shape.streaks, 'gs-ul-streaks']], state.color),
      svg('gs-ul-spatter', [...shape.spatter.map(d => [d]), ...shape.spatterExtra.map(d => [d, 'gs-ul-extra'])], state.color),
    ));
    const strip = svg('gs-ul-strip', [[shape.strip, 'gs-ul-strip-paper']], '', '0 0 100 100');
    el.replaceChildren(...(state.hover ? [thin] : []), full, strip, span('gs-ul-rule'));
    // The extra spatter of variation C takes the paint colour like the rest.
    for (const path of el.querySelectorAll('.gs-ul-extra')) path.setAttribute('fill', state.color);
  };

  const render = () => {
    const key = `${state.seed}|${state.color}`;
    if (key !== built) { built = key; build(); }
    el.className = ['gs-ul', `gs-ul--${state.size}`, ...(STATE_CLASSES[state.state] || []), state.className].filter(Boolean).join(' ');
  };

  render();
  return {
    el,
    update(partial) { Object.assign(state, partial); render(); },
  };
}
