// garden/spring/underline.js — the garden's one underline: a dry-brush swathe behind a word.
// ─────────────────────────────────────────────
// Shared by every place in the new look that marks a word as hovered, focused or chosen. One
// language everywhere (a torn swathe in the place's colour, a crisp hairline, frayed ends and a
// few drops of spatter); each kind of place gets its own combination of those pieces:
//   title   – title menu words: big streaked swathe, a snow line through it at the baseline and
//             an ink hairline that runs far on past the tail (the caption tag hangs from it)
//   heading – the garden's map name: the same, plus spatter at both ends; paints in after the
//             name has landed
//   row     – day page rows: a slimmer swathe behind the label (the row adds its ▶), and the
//             row's own hairline lit in ink from the label to the row's end
//   option  – choice lists and menus in dialogs (drop-downs, language, time picker, Settings):
//             swathe with the snow line through it, ink past its tail
//   label   – small caps labels (weekday, Open petal): compact swathe with spatter, no hairline
// States, switched by classes: off – nothing; hover – the swathe drawn in from the left, faded (a
// soft brush stroke, no hairline); on – the full swathe, then the hairline shooting on past the tail.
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

/** One baked underline: { body, streaks, spatter, spatterExtra }. */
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

  // Dry streaks: thin pale slivers along the stroke (the dry brush of the swathes; small labels go without).
  const streaks = Array.from({ length: 5 }, () => {
    const y = TOP + 5 + r() * (BOTTOM - TOP - 10);
    const x0 = 40 + r() * 160;
    const x1 = Math.min(396, x0 + 90 + r() * 170);
    const h = 0.5 + r() * 0.8;
    return `M ${f(x0)} ${fy(y)} L ${f(x1)} ${fy(y + (r() - 0.5) * 2)} L ${f(x1 - 30)} ${fy(y + h)} L ${f(x0 + 12)} ${fy(y + h * 1.4)} Z`;
  }).join(' ');

  // Spatter flicked off the ends: a few drops by the tail always, more at both ends for the
  // places that want a splashier swathe (headings, small labels).
  const flick = (n, near) => Array.from({ length: n }, () => {
    const right = near === 'tail' || r() > 0.3;
    const x = right ? 340 + r() * 52 : 4 + r() * 30;
    const above = r() > 0.5;
    const y = above ? 3 + r() * 8 : 50 + r() * 7;
    const rad = 0.8 + r() * 1.9;
    return drop(x, y, rad * 1.3, rad);
  });
  const spatter = flick(4, 'tail');
  const spatterExtra = flick(5, 'both');

  return { body, streaks, spatter, spatterExtra };
}

export const UNDERLINE_SHAPES = Object.freeze([1, 2, 3, 4].map(bake));

export function underlineShape(seed = 0) {
  const n = UNDERLINE_SHAPES.length;
  return UNDERLINE_SHAPES[((Math.trunc(seed) % n) + n) % n];
}

/** The pieces each kind of place combines (see the header). */
export const UNDERLINE_KINDS = Object.freeze({
  title: Object.freeze({ streaks: true, line: true, shine: true, extra: false }),
  heading: Object.freeze({ streaks: true, line: true, shine: true, extra: true }),
  row: Object.freeze({ streaks: true, line: true, shine: false, extra: false }),
  option: Object.freeze({ streaks: true, line: true, shine: true, extra: false }),
  label: Object.freeze({ streaks: false, line: false, shine: false, extra: true }),
});

/** The state an item's underline shows: chosen or focused → on, pointer over it → hover. */
export function underlineState({ selected = false, focused = false, hovered = false } = {}) {
  if (selected || focused) return 'on';
  return hovered ? 'hover' : 'off';
}

function svg(className, paths, color) {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', `0 0 ${W} 60`);
  el.setAttribute('preserveAspectRatio', 'none');
  el.setAttribute('focusable', 'false');
  el.setAttribute('class', className);
  for (const [d, cls] of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', color);
    if (cls) path.setAttribute('class', cls);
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
 * The underline element, absolutely positioned: its box is placed by `className` per place and
 * the swathe stretches to it (rows move the swathe inside a wider box, see underline.css).
 * `kind` picks the combination (UNDERLINE_KINDS), `color` the paint (any CSS colour, also a
 * var()), `seed` one of the baked shapes. update({ state }) switches at once; paintIn(delay)
 * draws the swathe in after `delay` ms, and any later update or paintIn cancels a pending one.
 */
export function createUnderline(props = {}) {
  const state = { kind: 'option', color: 'var(--g-teal)', seed: 0, state: 'off', className: '', ...props };
  const parts = UNDERLINE_KINDS[state.kind];
  if (!parts) throw new Error(`Unknown underline kind: ${state.kind}`);
  const el = span('');
  el.setAttribute('aria-hidden', 'true');
  let built = '';
  let timer = 0;
  let frame = 0;

  const build = () => {
    const shape = underlineShape(state.seed);
    const art = [[shape.body], ...(parts.streaks ? [[shape.streaks, 'gs-ul-streaks']] : [])];
    const drops = [...shape.spatter.map(d => [d]), ...(parts.extra ? shape.spatterExtra.map(d => [d, 'gs-ul-extra']) : [])];
    const paint = span('gs-ul-paint',
      span('gs-ul-layer', span('gs-ul-in', svg('gs-ul-art', art, state.color), svg('gs-ul-spatter', drops, state.color))),
      ...(parts.shine ? [span('gs-ul-shine')] : []));
    // The ink hairline sits under the paint: inside the swathe the paint (and its snow line)
    // covers it, past the tail and between the frayed fingers it shows.
    el.replaceChildren(...(parts.line ? [span('gs-ul-line')] : []), paint);
  };

  const render = () => {
    const key = `${state.seed}|${state.color}`;
    if (key !== built) { built = key; build(); }
    el.className = ['gs-ul', `gs-ul--${state.kind}`, ...(STATE_CLASSES[state.state] || []), state.className].filter(Boolean).join(' ');
  };

  const cancel = () => {
    if (timer) clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    timer = 0;
    frame = 0;
  };

  render();
  return {
    el,
    update(partial) {
      cancel();
      Object.assign(state, partial);
      render();
    },
    paintIn(delay = 0) {
      cancel();
      // Two frames: a freshly inserted element must be styled "off" once, or nothing transitions.
      const run = () => {
        timer = 0;
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            frame = 0;
            state.state = 'on';
            render();
          });
        });
      };
      if (delay > 0) timer = setTimeout(run, delay);
      else run();
    },
  };
}

// ── hosts ──
// Lists, menus and pickers in the garden's dialogs bind an underline to the item's own state:
//   choice – a list of values (drop-downs, language, time picker): the chosen one (aria-selected,
//            aria-pressed or aria-checked) sits on the swathe; the pointer or the keyboard cursor
//            gets the faded swathe (Metaphor: the cursor rides over a list, the chosen
//            entry keeps its paint).
//   cursor – a menu of actions (Settings, the chart's tools): no value to keep, so the item under
//            the pointer or the keyboard focus gets the swathe, as on the title menu.
// Keyboard focus shows exactly what the pointer shows; touch never leaves a hover behind.

const CHOSEN_ATTRS = ['aria-selected', 'aria-pressed', 'aria-checked'];

/** The state of a bound item's underline. */
export function hostUnderlineState({ mode = 'choice', chosen = false, pointer = false, focused = false } = {}) {
  const cursor = pointer || focused;
  if (mode === 'cursor') return cursor ? 'on' : 'off';
  if (chosen) return 'on';
  return cursor ? 'hover' : 'off';
}

const canHover = () => globalThis.matchMedia?.('(hover: hover)')?.matches ?? true;

/**
 * Puts an underline (createUnderline `props`) first in `host` and keeps it in step with the
 * pointer, :focus-visible and the host's aria-selected / aria-pressed / aria-checked.
 * → { underline, sync(), destroy() }
 */
export function attachUnderline(host, props = {}, { mode = 'choice' } = {}) {
  const underline = createUnderline(props);
  host.prepend(underline.el);
  let pointer = canHover() && Boolean(host.matches?.(':hover'));
  let focused = Boolean(host.matches?.(':focus-visible'));
  const chosen = () => CHOSEN_ATTRS.some(name => host.getAttribute(name) === 'true');
  const sync = () => {
    const next = hostUnderlineState({ mode, chosen: chosen(), pointer, focused });
    if (next !== current) { current = next; underline.update({ state: next }); }
  };
  let current = null;
  const handlers = {
    pointerenter: event => { if (event.pointerType === 'touch') return; pointer = true; sync(); },
    pointerleave: () => { pointer = false; sync(); },
    focus: () => { focused = Boolean(host.matches?.(':focus-visible')); sync(); },
    blur: () => { focused = false; sync(); },
  };
  for (const [type, fn] of Object.entries(handlers)) host.addEventListener(type, fn);
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
  observer?.observe(host, { attributes: true, attributeFilter: CHOSEN_ATTRS });
  sync();
  return {
    underline,
    sync,
    destroy() {
      for (const [type, fn] of Object.entries(handlers)) host.removeEventListener(type, fn);
      observer?.disconnect();
    },
  };
}
