// garden/auth-look.js — the stage behind the sign-in screens in the new look (Variant D, ?ui=d).
// ─────────────────────────────────────────────
// A title screen in the garden's language, built from Metaphor-style devices: a giant ghost title
// cropped by the top edge with letters of mixed scale, a brush swath bleeding off the left edge with
// a small ink chip hanging under it, one hairline slash across the sheet, and the garden's gerbera
// (one petal = one day) as the hero, set in a turning astrolabe with the motto running round its rim.
// The garden's breeze carries small petals across the screen.
//
// Purely decorative (aria-hidden, no pointer events) and independent of the sign-in markup, which
// views/auth.js keeps rendering into #authRoot: the stage lives in <body> and shows only while
// body.auth-locked (styles/spring/auth.css). The flower is an illustration, not data: its petals
// follow a fixed pattern and never read an account. Loaded lazily by bootstrap.js; it must not
// touch the store or any account data, so the petal drawing is kept local here (same shape as
// garden/spring/geometry.js petalPath) instead of importing the garden chunk.

import { onLanguageChange, t } from '../i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// The motto stays in Latin in every language (Patrik's wish).
const MOTTO = 'UNUM PETALUM · UNUS DIES';
const PETALS = 28;
const PETAL_LENGTH = 100;
const PETAL_BASE = 18;
const HUB = 21;

function roman(value) {
  const table = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let rest = value;
  let out = '';
  for (const [size, symbol] of table) while (rest >= size) { out += symbol; rest -= size; }
  return out;
}

function el(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent?.append(node);
  return node;
}

function svg(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  parent?.append(node);
  return node;
}

const f = value => value.toFixed(2);

/** A gerbera ray petal pointing up from the hub with a small notched tip (as in the garden). */
function petalPath(w, L = PETAL_LENGTH, r0 = PETAL_BASE) {
  const mid = -r0 - (L - r0) * 0.3;
  return `M 0 ${-r0} C ${f(w * 0.95)} ${f(mid)}, ${f(w * 1.05)} ${f(-L * 0.8)}, ${f(w * 0.72)} ${f(-L * 0.965)} `
    + `L ${f(w * 0.26)} ${-L} L 0 ${f(-L * 0.972)} L ${f(-w * 0.26)} ${-L} L ${f(-w * 0.72)} ${f(-L * 0.965)} `
    + `C ${f(-w * 1.05)} ${f(-L * 0.8)}, ${f(-w * 0.95)} ${f(mid)}, 0 ${-r0} Z`;
}

/** Fine ink strokes across the base of a petal. */
function baseHatch(w, r0 = PETAL_BASE) {
  let d = '';
  for (let k = 0; k < 4; k += 1) {
    const y = -r0 - 4 - k * 3.2;
    const half = Math.min(w * 0.75, 1.6 + k * 1.3);
    d += `M ${f(-half)} ${f(y)} L ${f(half)} ${f(y - 1.4)} `;
  }
  return d;
}

// The illustration's fixed petal pattern, counted from the top, counter-clockwise.
// crimson = solid crimson with a snow drop, tint = sakura wash, hatch = teal hatching over the wash,
// paper = plain paper, open = dashed outline only.
const PATTERN = ['crimson', 'crimson', 'crimson', 'crimson', 'crimson', 'tint', 'tint', 'tint', 'tint',
  'hatch', 'hatch', 'hatch', 'hatch', 'hatch', 'tint', 'tint', 'tint', 'tint', 'tint', 'tint',
  'paper', 'paper', 'paper', 'open', 'open', 'open', 'open', 'open'];
const RINGED = new Set([1, 5, 7, 9, 11, 13, 15, 17, 19]);

/** One petal's drawing in the garden's ink style. */
function petalArt(kind, w, parent, index = -1) {
  const d = petalPath(w);
  const g = svg('g', { class: `ga-pt is-${kind}` }, parent);
  svg('path', { d, class: 'ga-pt-body' }, g);
  if (kind === 'open') return g;
  if (kind === 'hatch') svg('path', { d, class: 'ga-pt-hatch' }, g);
  svg('path', { d, transform: 'rotate(0.9)', class: 'ga-pt-echo' }, g);
  svg('path', { d: baseHatch(w), class: 'ga-pt-base' }, g);
  svg('line', { x1: 0, y1: -PETAL_BASE - 1, x2: 0, y2: -PETAL_LENGTH * 0.86, class: 'ga-pt-rib' }, g);
  if (kind === 'crimson') svg('path', { d: 'M 0 -84.2 C 1.9 -81, 1.9 -78.6, 0 -77.6 C -1.9 -78.6, -1.9 -81, 0 -84.2 Z', class: 'ga-pt-drop' }, g);
  if (RINGED.has(index)) svg('circle', { cx: 0, cy: -64, r: 2.5, class: 'ga-pt-ring' }, g);
  return g;
}

function defs(parent, id) {
  const box = svg('defs', {}, parent);
  const hatch = svg('pattern', { id: `${id}-hatch`, width: 3.4, height: 3.4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, box);
  svg('line', { x1: 0.8, y1: 0, x2: 0.8, y2: 3.4, class: 'ga-hatch-line' }, hatch);
  const grad = (name, stops) => {
    const node = svg('linearGradient', { id: `${id}-${name}`, x1: 0, y1: 1, x2: 0, y2: 0 }, box);
    for (const [offset, className] of stops) svg('stop', { offset, class: className }, node);
  };
  grad('blood', [['0%', 'ga-stop-crimson'], ['62%', 'ga-stop-crimson'], ['100%', 'ga-stop-blush']]);
  grad('tint', [['0%', 'ga-stop-sakura'], ['68%', 'ga-stop-sakura'], ['100%', 'ga-stop-snow']]);
}

/** The hero: a full gerbera inside the astrolabe, the motto running round the rim. */
function flower(parent) {
  const host = el('div', 'ga-bloom', parent);
  const art = svg('svg', { viewBox: '-200 -200 400 400' }, host);
  defs(art, 'ga');

  // Astrolabe: tick rim with roman numerals and the motto on a circle; turns slowly.
  const outer = svg('g', { class: 'ga-ring-outer' }, art);
  svg('circle', { r: 196, class: 'ga-ring-line' }, outer);
  svg('circle', { r: 184, class: 'ga-ring-line' }, outer);
  for (let i = 0; i < 120; i += 1) {
    const angle = (i / 120) * Math.PI * 2;
    const long = i % 10 === 0;
    const inner = long ? 172 : (i % 5 === 0 ? 178 : 181);
    svg('line', {
      x1: f(Math.cos(angle) * inner), y1: f(Math.sin(angle) * inner),
      x2: f(Math.cos(angle) * 184), y2: f(Math.sin(angle) * 184),
      class: long ? 'ga-ring-tick is-long' : 'ga-ring-tick',
    }, outer);
  }
  for (let i = 0; i < 12; i += 1) {
    const label = svg('text', { class: 'ga-ring-label', transform: `rotate(${i * 30}) translate(0 -158)`, 'text-anchor': 'middle' }, outer);
    label.textContent = roman(i + 1);
  }
  svg('path', { id: 'ga-rim', d: 'M -142 0 A 142 142 0 1 1 142 0 A 142 142 0 1 1 -142 0', class: 'ga-ring-line is-faint' }, outer);
  const rimText = svg('text', { class: 'ga-rim-text' }, outer);
  const rimPath = svg('textPath', { href: '#ga-rim', startOffset: '0' }, rimText);

  const inner = svg('g', { class: 'ga-ring-inner' }, art);
  svg('circle', { r: 132, class: 'ga-ring-line is-dashed' }, inner);
  svg('line', { x1: -200, y1: 0, x2: 200, y2: 0, class: 'ga-ring-line is-faint' }, inner);
  svg('line', { x1: 0, y1: -200, x2: 0, y2: 200, class: 'ga-ring-line is-faint' }, inner);
  // The needle starts turned away from the title, pointing into open paper (auth.css --ga-needle).
  svg('path', { d: 'M0 -170L4 -152 0 -145-4 -152Z', class: 'ga-ring-needle' }, svg('g', { class: 'ga-needle-set' }, inner));

  // The flower: 28 petals unfurl from the hub, then the whole head turns very slowly.
  const head = svg('g', { class: 'ga-head' }, art);
  const turn = svg('g', { transform: 'scale(1.22)' }, svg('g', { class: 'ga-head-turn' }, head));
  const w = Math.min(9, ((360 / PETALS) * Math.PI / 180) * 72 * 0.5);
  PATTERN.forEach((kind, i) => {
    const spoke = svg('g', { transform: `rotate(${f((-i * 360) / PETALS)})` }, turn);
    const unfurl = svg('g', { class: `ga-unfurl ga-unfurl-${i % 4}` }, spoke);
    petalArt(kind, w, unfurl, i);
  });
  // The hub: florets, ink disc, gold seeds on a golden-angle spiral.
  const hub = svg('g', { class: 'ga-hub' }, turn);
  svg('circle', { r: HUB + 9, class: 'ga-hub-halo' }, hub);
  for (let a = 9; a < 360; a += 18) {
    svg('path', { d: 'M 0 -12 C 2.4 -16, 2.6 -21.5, 0 -26.5 C -2.6 -21.5, -2.4 -16, 0 -12 Z', transform: `rotate(${a})`, class: 'ga-floret' }, hub);
  }
  svg('circle', { r: HUB - 4, class: 'ga-disc' }, hub);
  svg('circle', { r: 14.4, class: 'ga-disc-ring' }, hub);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 36; i += 1) {
    const k = (i + 0.5) / 36;
    const d = Math.sqrt(k) * 11.2;
    svg('circle', { cx: f(Math.cos(i * golden) * d), cy: f(Math.sin(i * golden) * d), r: f((0.7 + k * 0.9) * 0.85), class: i % 3 === 0 ? 'ga-seed is-gold' : 'ga-seed' }, hub);
  }
  svg('circle', { r: 3, class: 'ga-eye' }, hub);
  return rimPath;
}

// The garden's breeze (garden/spring/spring-backdrop.js): small sakura and snow petals and thin wind
// streaks drifting left to right. Seeded, so the layout is the same on every load.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const BREEZE_PETALS = (() => {
  const rnd = seeded(20260321);
  return Array.from({ length: 16 }, (_, i) => {
    const dur = 13 + rnd() * 9;
    return {
      left: -6 + rnd() * 72, top: -4 + ((i * 0.37 + rnd() * 0.5) % 1) * 90, size: 15 + Math.round(rnd() * 11),
      snow: i % 3 === 1, dx: 520 + rnd() * 420, dy: 110 + rnd() * 220,
      spin: (rnd() > 0.5 ? 1 : -1) * (220 + rnd() * 360), dur, delay: -rnd() * dur, tilt: Math.round(rnd() * 360),
    };
  });
})();

const BREEZE_STREAKS = (() => {
  const rnd = seeded(5150);
  return Array.from({ length: 7 }, (_, i) => {
    const dur = 6 + rnd() * 5;
    return { top: 8 + i * 12 + rnd() * 7, width: 16 + rnd() * 18, snow: i % 3 === 2, dur, delay: -rnd() * dur, o: i % 3 === 2 ? 0.95 : 0.3 + rnd() * 0.16 };
  });
})();

function breeze(parent) {
  const host = el('div', 'ga-breeze', parent);
  const streaks = el('div', 'ga-streaks', host);
  for (const s of BREEZE_STREAKS) {
    const streak = el('i', `ga-streak${s.snow ? ' is-snow' : ''}`, streaks);
    streak.style.cssText = `top:${s.top}%;width:${s.width.toFixed(1)}vw;--streak-dur:${s.dur.toFixed(2)}s;--streak-o:${s.o.toFixed(2)};animation-delay:${s.delay.toFixed(2)}s`;
  }
  for (const p of BREEZE_PETALS) {
    const drift = el('span', 'ga-drift', host);
    drift.style.cssText = `left:${p.left.toFixed(1)}%;top:${p.top.toFixed(1)}%;width:${p.size}px;height:${p.size}px;`
      + `--dx:calc(${Math.round(p.dx)}px * var(--ga-travel, 1));--dy:calc(${Math.round(p.dy)}px * var(--ga-travel, 1));`
      + `--spin:${Math.round(p.spin)}deg;--drift-dur:${p.dur.toFixed(2)}s;animation-delay:${p.delay.toFixed(2)}s`;
    const art = svg('svg', { viewBox: '-10 -10 20 20', style: `transform:rotate(${p.tilt}deg) scaleX(0.82)` }, drift);
    svg('path', { d: 'M0 9 C -6.5 4, -6.5 -4.5, -2 -8.4 L 0 -6.4 L 2 -8.4 C 6.5 -4.5, 6.5 4, 0 9 Z', class: p.snow ? 'ga-drift-snow' : 'ga-drift-sakura' }, art);
    svg('path', { d: 'M0 7 C -0.6 2, -0.4 -2, 0 -5', class: 'ga-drift-vein' }, art);
  }
  return host;
}

/** Brush swath, the garden's own dry-brush underline (baked from UNDERLINE_SHAPES[0] in
 * garden/spring/underline.js: torn edges, frayed ends, dry streaks, spatter), because this module may
 * not import the garden chunk. */
const SWATH = {
  "body": "M 23 14.7 L 26.4 14.4 L 30.4 14.2 L 35.2 13.9 L 39.6 14 L 42.6 13.9 L 46.9 13.9 L 51.3 14.4 L 54.7 14.8 L 58 14.7 L 61.9 14.2 L 67.3 13.9 L 71.1 14.2 L 74 13.8 L 78.9 13.7 L 82.6 13.7 L 86 14 L 89.9 14.1 L 95.1 14.4 L 98.5 14.2 L 102.9 14.9 L 107.1 14.9 L 110 14.7 L 114.3 14.6 L 119 14.1 L 122.9 14.6 L 126.7 13.8 L 131.4 13.8 L 133.8 14.1 L 138.6 14.2 L 142.8 14.5 L 147.1 14.2 L 150.4 13.9 L 155.6 13.8 L 159.4 13.5 L 162.7 13.4 L 166.3 12.9 L 171.1 12.4 L 173.9 8.6 L 179 11.9 L 182 12.2 L 186.4 9 L 190 12.4 L 194.4 12.6 L 199.1 12.6 L 202.8 12 L 206.3 12.1 L 210.6 9.4 L 214.7 11.5 L 218.4 11.8 L 223 8.5 L 226.4 11.7 L 231.1 12 L 234.1 12.5 L 238.2 12.7 L 242.2 13.1 L 247 13 L 251.4 12.8 L 254.3 12.8 L 258.4 10.4 L 262.9 13 L 266 12.8 L 271.1 13.3 L 275.1 13.2 L 278.8 12.8 L 283.1 13.5 L 286.8 13.7 L 290.7 13.8 L 293.6 13.2 L 298.4 13.3 L 301.9 13.5 L 307 13.1 L 310.5 12.8 L 315.1 12.9 L 317.9 11.1 L 322.6 13.2 L 326.5 13.1 L 330.7 13.5 L 333.8 9.7 L 338.3 13.9 L 388.2 16.4 L 356.4 17.9 L 396.6 18.8 L 356 20.3 L 387.5 21.1 L 334.7 21.8 L 353.5 24.4 L 355.2 27.7 L 376.9 28.1 L 350.4 29 L 347 30.6 L 357.1 33.7 L 351 37.1 L 334.1 39.1 L 395.4 40.2 L 344.3 40.9 L 390.9 41.7 L 346.4 43 L 347.5 45.5 L 338.3 47.7 L 335.1 48 L 329.7 47.2 L 327.1 49.9 L 322.2 49.1 L 318.5 47 L 313.3 46.7 L 310.4 49.2 L 306.6 46.9 L 302.6 47.4 L 298.7 47.4 L 294.2 47.2 L 290.1 47.1 L 285.8 47.6 L 282.2 47.1 L 278.7 47 L 274.4 46.9 L 270.4 47 L 265.9 46.9 L 262 47.1 L 258.1 47.8 L 255.1 50.6 L 250.6 48.1 L 247.1 48.1 L 243.2 48.3 L 237.9 48.2 L 234.6 47.3 L 230.3 47.8 L 226.3 47.3 L 221.6 47.3 L 219.5 47.3 L 215.2 46.5 L 209.7 46.5 L 206.3 46.6 L 202.1 46.3 L 198.3 46.8 L 194.1 46.6 L 190.6 46.2 L 187 46 L 182.4 45.3 L 178.1 45.5 L 175.1 45.3 L 170.8 45.1 L 166.1 45.1 L 162.4 45 L 158.7 45.1 L 154.2 44.8 L 150.2 45.3 L 147.6 45.2 L 141.9 49.5 L 138.4 45.2 L 135.7 45.7 L 130.9 45.1 L 127.2 45.7 L 121.8 49 L 118.4 45 L 114.6 45.2 L 110.9 45.7 L 106.6 46.1 L 102.8 46.7 L 98.6 45.9 L 95.3 46 L 90.1 46.5 L 85.9 45.8 L 82.1 46.4 L 77.9 45.7 L 74.3 46.2 L 70.5 45.4 L 67.7 45.6 L 63.1 46.1 L 59.9 45.6 L 55.1 46.2 L 50 46.5 L 47.8 46.7 L 43.6 46.4 L 38.5 45.9 L 35.8 45.8 L 30.5 46.2 L 28 46 L 23 46 L 7.1 44 L 19.9 40.6 L 7.3 37.2 L 22.1 34.6 L 15.3 28.9 L 20.1 25.1 L 15.1 18.6 Z",
  "streaks": "M 120.9 35 L 260.9 34.2 L 230.9 36 L 132.9 36.3 Z M 157.5 32.6 L 279.5 32.8 L 249.5 33.2 L 169.5 33.5 Z M 103.2 20.6 L 302.1 21 L 272.1 21.4 L 115.2 21.7 Z M 71.1 23.2 L 247.2 22.5 L 217.2 24.3 L 83.1 24.7 Z M 150.5 23.4 L 362 23.3 L 332 24.1 L 162.5 24.4 Z",
  "spatter": "M 350.5 52.7 L 350 53.2 L 349.3 53.4 L 348.5 53.3 L 348.4 52.7 L 348.6 52.1 L 349.3 51.7 L 350 52.1 Z M 344.6 7.8 L 343.4 9.1 L 341.8 9.6 L 339.8 9.4 L 339.5 7.8 L 340.2 6.6 L 341.8 5.6 L 343.4 6.6 Z M 375.2 50.8 L 373.8 52.2 L 371.9 52.8 L 369.6 52.6 L 369.3 50.8 L 370.1 49.4 L 371.9 48.3 L 373.8 49.4 Z M 383.1 55.1 L 382.3 55.9 L 381.3 56.2 L 380 56.1 L 379.8 55.1 L 380.3 54.3 L 381.3 53.7 L 382.3 54.3 Z M 343 56.2 L 342.4 56.8 L 341.7 57.1 L 340.7 57 L 340.6 56.2 L 340.9 55.7 L 341.7 55.2 L 342.4 55.7 Z M 373 55.7 L 372 56.7 L 370.7 57.1 L 369.1 56.9 L 368.9 55.7 L 369.4 54.7 L 370.7 54 L 372 54.7 Z M 368.6 7.9 L 367.7 8.8 L 366.5 9.2 L 365.1 9 L 364.9 7.9 L 365.3 7 L 366.5 6.3 L 367.7 7 Z M 378.3 5.9 L 377.1 7.1 L 375.5 7.6 L 373.5 7.4 L 373.3 5.9 L 373.9 4.7 L 375.5 3.7 L 377.1 4.7 Z M 374.1 7.3 L 373.5 7.9 L 372.7 8.2 L 371.7 8.1 L 371.6 7.3 L 371.9 6.7 L 372.7 6.3 L 373.5 6.7 Z"
};
function swath(className) {
  const host = el('span', className);
  const art = svg('svg', { viewBox: '0 0 400 60', preserveAspectRatio: 'none' }, host);
  svg('path', { d: SWATH.body }, art);
  svg('path', { d: SWATH.streaks, class: 'ga-swath-streaks' }, art);
  svg('path', { d: SWATH.spatter }, art);
  return host;
}

// Torn paint (viewBox 0 0 200 200, stretched): the garden's own blots, so the sign-in and the garden
// share one paint. Baked from roughBlot(29) and roughBlot(42) in garden/spring/atl.js (every second
// edge point, whole units, five drops), because this module may not import the garden chunk.
const BLOTS = {
  teal: {
    body: 'M180 96 177 97 176 98 175 98 174 99 174 100 174 101 175 102 178 103 179 105 180 107 182 109 185 111 188 112 191 114 194 116 196 117 197 118 197 119 196 120 194 121 191 123 188 123 185 123 182 123 180 123 177 124 175 125 174 125 172 126 172 127 171 127 170 128 169 129 169 131 169 133 169 134 169 135 168 137 168 138 168 139 167 140 167 142 166 143 166 144 166 147 167 150 168 153 171 156 173 160 174 162 174 165 174 166 173 167 171 167 168 167 163 166 159 165 155 163 152 162 149 161 146 160 143 159 140 158 137 157 134 157 132 157 130 157 129 158 127 159 125 161 125 163 123 164 121 164 120 163 117 162 115 161 114 159 111 157 108 155 107 153 104 153 102 152 101 152 99 152 98 152 97 152 95 151 94 150 92 149 91 148 90 147 89 146 87 145 85 145 84 144 83 144 82 144 80 145 78 146 77 146 75 146 74 147 72 147 70 147 70 146 68 146 67 146 65 146 64 146 62 146 60 146 59 146 57 147 55 147 53 147 52 147 51 146 50 145 49 144 49 143 49 142 48 140 47 139 46 138 45 137 44 136 43 135 42 134 41 133 40 132 38 132 37 131 36 131 34 130 32 130 30 129 27 129 23 129 19 128 15 128 9 128 5 129 2 128 0 127 -1 126 0 124 1 123 3 121 4 118 6 117 6 115 7 114 7 113 6 111 6 110 6 109 6 107 6 106 6 105 7 104 8 103 9 101 9 100 8 98 7 97 5 96 2 95 -2 93 -7 92 -9 91 -10 91 -10 90 -8 88 -6 87 -2 86 3 85 6 84 9 84 12 83 13 83 14 81 14 80 14 78 14 77 13 75 12 74 11 72 11 71 10 69 9 68 8 66 7 64 7 62 7 60 8 59 8 58 10 56 12 55 15 55 18 55 21 56 26 57 31 59 37 61 41 62 45 63 49 63 52 64 55 64 57 64 58 63 60 63 60 62 61 61 61 60 61 58 61 56 61 53 61 51 61 50 62 50 63 49 65 49 67 49 69 50 71 51 72 51 74 52 76 52 77 52 79 52 80 52 81 51 82 50 83 50 85 50 86 49 88 48 89 48 90 47 92 47 94 47 96 47 98 47 99 48 101 49 102 49 104 49 105 48 107 48 109 47 111 47 113 46 115 46 117 46 118 46 119 46 121 46 122 47 124 48 125 49 127 50 129 51 131 51 133 51 135 51 137 50 140 50 142 50 144 51 146 51 147 50 150 49 152 49 156 48 159 48 162 47 165 46 168 45 172 45 175 44 177 44 179 45 180 46 180 48 179 50 177 53 175 57 172 60 170 63 169 65 168 67 167 69 166 70 164 72 164 74 163 76 163 77 163 78 164 78 165 79 166 79 167 80 168 81 168 81 169 82 169 83 169 85 169 85 169 86 170 87 172 88 174 88 177 89 180 89 183 90 184 91 185 92 185 93 184 94 182 95Z',
    drops: ['M44 13Q44 14 44 15Q44 16 43 17Q42 17 41 18Q40 18 39 17Q39 17 38 16Q37 15 37 14Q36 13 37 12Q37 11 38 11Q38 11 39 10Q40 10 41 10Q42 10 43 11Q44 12 44 13Z', 'M-24 58Q-24 59 -24 60Q-25 61 -25 62Q-26 63 -28 63Q-29 63 -29 63Q-30 63 -30 62Q-31 62 -32 61Q-32 59 -32 58Q-31 58 -31 57Q-30 56 -29 55Q-28 55 -27 55Q-26 55 -25 56Q-25 57 -24 58Z', 'M114 18Q115 19 114 21Q114 22 113 23Q113 24 111 24Q110 25 108 24Q107 24 106 23Q105 22 105 21Q104 19 105 18Q105 17 106 16Q107 15 108 14Q109 14 110 14Q111 14 112 15Q113 16 114 18Z', 'M45 21Q44 23 44 24Q44 24 43 25Q42 26 41 26Q40 26 39 26Q39 25 38 24Q37 23 37 22Q36 21 36 20Q37 18 38 18Q39 17 40 18Q41 18 42 18Q43 18 44 19Q45 20 45 21Z', 'M87 22Q87 23 87 24Q87 26 86 26Q85 27 84 27Q82 28 81 27Q80 27 79 26Q78 26 78 25Q78 24 78 23Q78 22 79 21Q80 20 81 19Q83 19 84 19Q85 19 86 20Q86 20 87 22Z'],
  },
  mustard: {
    body: 'M176 96 176 97 175 98 174 98 173 99 172 100 172 100 171 101 170 101 169 102 168 103 167 104 166 105 165 106 164 107 163 108 162 109 161 110 161 111 160 112 160 113 160 114 161 115 161 115 162 116 163 118 163 120 165 121 166 122 167 124 168 126 169 127 169 128 169 129 168 130 167 131 166 132 165 132 164 133 163 134 162 135 162 136 161 137 159 138 158 139 157 139 156 139 154 139 152 140 151 140 149 140 147 141 147 143 147 146 148 148 149 152 151 156 152 160 152 162 152 164 151 164 149 164 147 163 143 160 138 157 134 154 131 152 128 151 125 150 123 149 121 149 119 150 118 152 117 154 117 157 115 161 114 166 114 171 112 176 111 179 110 181 108 181 106 181 104 179 102 176 100 173 98 169 96 167 95 164 93 161 91 159 89 158 88 155 87 153 85 151 84 150 82 149 81 148 80 147 79 146 77 145 76 144 75 143 74 143 72 143 72 142 70 142 69 142 68 141 67 141 66 141 65 140 64 139 63 138 62 137 61 137 60 136 59 136 58 136 57 135 56 134 55 134 54 134 52 134 50 135 47 135 45 135 42 135 40 135 37 135 34 136 30 136 26 136 23 137 18 137 15 137 15 136 15 134 17 132 19 130 23 128 27 125 31 122 33 120 35 119 36 117 36 116 35 115 33 115 30 113 26 113 21 113 15 112 8 111 1 111 -5 111 -11 110 -15 110 -16 110 -16 109 -13 107 -9 105 -4 102 0 100 2 99 4 98 6 96 7 94 7 94 7 93 6 91 6 90 6 89 5 88 5 87 4 85 4 84 4 83 4 82 4 81 4 80 5 79 6 78 7 77 10 76 11 75 13 75 15 74 18 74 21 74 24 73 27 72 30 71 33 71 34 71 35 70 36 70 38 69 39 68 40 68 41 67 42 66 42 65 43 64 44 63 45 63 46 62 47 62 49 61 50 60 52 60 54 60 55 60 57 60 58 59 60 58 61 58 62 57 62 56 63 56 64 55 65 55 66 54 68 53 69 53 70 52 71 52 73 51 74 51 75 50 76 48 76 47 77 46 78 45 79 45 81 46 83 47 85 48 87 50 89 52 92 54 93 55 95 57 96 57 97 57 99 57 100 56 102 55 103 55 105 54 106 53 108 52 110 52 112 51 113 50 115 49 117 49 120 48 121 47 123 47 125 46 127 45 129 45 132 44 134 44 136 45 138 45 140 46 143 45 145 45 147 45 150 45 153 43 157 42 160 41 163 41 166 39 169 39 173 38 177 38 180 37 183 38 184 39 185 41 185 42 184 44 181 49 176 53 171 59 168 62 166 65 165 67 165 69 166 70 168 71 170 71 173 72 176 72 181 72 184 71 189 69 195 68 202 68 208 67 213 67 216 66 220 68 223 69 224 70 224 71 222 73 219 75 216 78 212 81 207 82 201 84 195 87 191 89 187 91 183 93 180 94 178 95Z',
    drops: ['M-39 95Q-39 96 -39 97Q-38 98 -39 98Q-39 99 -40 99Q-41 99 -42 99Q-43 98 -44 98Q-45 97 -45 96Q-45 96 -45 95Q-45 94 -45 93Q-45 93 -43 93Q-42 93 -41 93Q-40 93 -40 94Q-39 95 -39 95Z', 'M159 188Q159 188 159 188Q159 189 159 189Q158 189 158 189Q158 189 157 189Q156 189 156 189Q155 189 155 188Q155 188 156 187Q156 187 156 187Q156 187 157 186Q158 186 158 186Q159 186 159 187Q159 187 159 188Z', 'M65 173Q65 174 65 175Q64 176 64 176Q63 177 63 177Q62 177 61 177Q61 177 60 176Q59 176 59 175Q59 174 59 174Q59 173 60 173Q60 172 61 172Q62 171 63 171Q64 172 65 172Q65 173 65 173Z', 'M84 176Q84 177 84 178Q84 179 83 180Q82 180 81 181Q80 181 78 180Q77 180 76 179Q75 178 74 177Q74 176 75 175Q75 174 76 173Q77 173 78 172Q79 172 80 173Q81 173 82 174Q83 175 84 176Z', 'M-10 84Q-10 85 -10 86Q-10 87 -11 88Q-12 89 -13 90Q-14 90 -15 90Q-17 90 -17 89Q-18 89 -18 88Q-19 87 -18 86Q-18 85 -17 83Q-16 82 -15 82Q-14 81 -13 81Q-12 82 -11 82Q-10 83 -10 84Z'],
  },
};

function blot(kind, parent) {
  const host = el('div', `ga-blot ga-blot-${kind}`, parent);
  const art = svg('svg', { viewBox: '0 0 200 200', preserveAspectRatio: 'none' }, host);
  for (const d of [BLOTS[kind].body, ...BLOTS[kind].drops]) svg('path', { d }, art);
  return host;
}

/**
 * Sets the giant title: the words stacked, letters of mixed scale (initials large, a few bumped up), the swath behind the last word, a hairline slash at its baseline and the motto chip
 * hanging under its right end. Kept in one box so they stay aligned at every size and language.
 */
function setTitle(target, swathEl, name) {
  let count = 0;
  const words = name.split(/\s+/).filter(Boolean).map((word, w, all) => {
    const line = el('span', w < all.length - 1 ? 'ga-title-word is-lead' : 'ga-title-word');
    [...word].forEach((letter, i) => {
      const bump = i === 0 ? ' is-cap' : '';
      const span = el('span', `ga-letter ga-scatter-${count % 6}${bump}`, line);
      span.textContent = letter;
      count += 1;
    });
    return line;
  });
  words.at(-1)?.append(el('span', 'ga-slash'));
  target.replaceChildren(swathEl, ...words);
}

function build() {
  const look = el('div', 'ga-look');
  look.setAttribute('aria-hidden', 'true');

  // Fine construction hairlines across the whole sheet.
  const lines = svg('svg', { class: 'ga-hair', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, look);
  [[0, 82, 100, 30], [58, 100, 76, 0], [0, 36, 100, 40]].forEach(([x1, y1, x2, y2]) => svg('line', { x1, y1, x2, y2 }, lines));

  blot('teal', look);
  blot('mustard', look);
  const rimPath = flower(look);

  const title = el('div', 'ga-title', look);
  const swathEl = swath('ga-swath');

  // The garden's wind: small petals and streaks drift across, as over the meadow (Patrik).
  breeze(look);

  const caption = el('div', 'ga-caption', look);
  const year = roman(new Date().getFullYear());
  const label = () => {
    const name = t('CYCLE GARDEN');
    const motto = MOTTO;
    setTitle(title, swathEl, name);
    rimPath.textContent = `${motto} · ${name} · ${year} · `.repeat(2);
    caption.textContent = `${name} · ${year}`;
  };
  label();
  onLanguageChange(label);
  return look;
}

// ── the way in: the garden opens round the flower ───────────────────────────────────────────────
// Plays once, right after a submitted form opens the app (body.auth-locked goes away). One idea in
// three calm beats, the gerbera never leaving its place: the sign-in around the flower clears away
// while the flower holds; the flower breathes and the astrolabe answers, its rings turning one
// numeral against each other; then the garden opens in a circle from the flower outward (the
// reference's ring wipe), a hairline riding the edge, and the sign-in flower fades into the garden.
// A fixed overlay above the garden (aria-hidden, inert, no pointer events): a click or key press
// runs it 3.5× faster, and it removes itself at the end.

const EXIT_SPEEDUP = 3.5;
const GARDEN_WAIT_MS = 2500;
const EASE_LEAVE = 'cubic-bezier(0.4, 0, 0.6, 1)';
const EASE_OPEN = 'cubic-bezier(0.45, 0, 0.2, 1)';
// Beats (ms): the sign-in clears, the astrolabe turns, the garden opens.
const CLEAR_MS = 560;
const TURN_AT = 240;
const TURN_MS = 1400;
const OPEN_AT = 1080;
const OPEN_MS = 1150;

/** The garden's title screen is laid out under the overlay (its title flower has a size). */
function gardenReady() {
  const box = document.querySelector('#garden-stage .gs-title .gs-title-abs')?.getBoundingClientRect();
  return Boolean(box && box.width >= 1);
}

const ringPath = (w, h, x, y, r) => `path(evenodd, "M0 0H${w}V${h}H0Z M${f(x - r)} ${f(y)} `
  + `A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)} A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z")`;

// Rotary dial, softened: wind to the finger stop, a beat of rest, then the return in a few
// gentle pulses (each eases in and out with only a breath between) to one numeral past the start.
const DIAL_WIND = 60;
const DIAL_REST = -30;
const DIAL_TICK = 15;
function dialFrames() {
  const frames = [
    [0, 0, 'cubic-bezier(0.4, 0, 0.3, 1)'],
    [0.34, DIAL_WIND, 'linear'],
    [0.4, DIAL_WIND, 'linear'],
  ];
  const ticks = (DIAL_WIND - DIAL_REST) / DIAL_TICK;
  const span = 0.94 - 0.4;
  for (let i = 1; i <= ticks; i += 1) {
    const start = 0.4 + (span * (i - 1)) / ticks;
    const step = span / ticks;
    frames.at(-1)[2] = 'cubic-bezier(0.45, 0, 0.55, 1)';
    frames.push([start + step * 0.88, DIAL_WIND - i * DIAL_TICK, 'linear']);
    frames.push([start + step, DIAL_WIND - i * DIAL_TICK, 'linear']);
  }
  frames.at(-1)[0] = 1;
  return scale => frames.map(([offset, angle, easing]) => ({ offset, rotate: `${f(angle * scale)}deg`, easing }));
}

function playExit(look) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const w = innerWidth;
  const h = innerHeight;
  const narrow = w < 960;
  // Phones share the garden's compact layout (garden/spring/viewport.js), where the two flowers coincide.
  const phone = w <= 640;
  const overlay = el('div', 'ga-exit');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.inert = true;
  const scene = el('div', 'ga-exit-scene', overlay);

  // The sign-in as it stood: the stage moves in, the form is copied without ids or names. It must look
  // exactly as it did, so the e-mail stays and a password shows the same dots from a filler, never the secret.
  // The astrolabe and the flower turn slowly all the time. Moving them into the overlay would
  // restart those turns from zero (a visible jump), so they are held at the angle they show now.
  const turning = [...look.querySelectorAll('.ga-ring-outer, .ga-ring-inner, .ga-head-turn')];
  for (const node of turning) {
    const held = getComputedStyle(node).transform;
    node.style.animation = 'none';
    node.style.transform = held === 'none' ? '' : held;
  }
  // The breeze drifts on CSS loops too: moving the stage would restart every petal and streak at
  // its first frame, so each loop is put back to the moment it showed.
  const drifting = look.querySelector('.ga-breeze')?.getAnimations({ subtree: true })
    .map(animation => [animation.effect?.target, animation.animationName, animation.currentTime]) ?? [];
  const lookIndex = [...document.body.children].indexOf(look);
  scene.append(look);
  const card = document.getElementById('authRoot')?.cloneNode(true);
  if (card) {
    card.removeAttribute('id');
    card.removeAttribute('aria-live');
    card.classList.remove('hidden');
    card.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    card.querySelectorAll('[name]').forEach(node => node.removeAttribute('name'));
    card.querySelectorAll('input').forEach(input => {
      if (input.type === 'password') input.value = '*'.repeat(input.value.length);
      else if (input.type !== 'email') input.value = '';
    });
    scene.append(card);
  }
  document.body.append(overlay);
  for (const animation of look.querySelector('.ga-breeze')?.getAnimations({ subtree: true }) ?? []) {
    const was = drifting.find(([target, name]) => target === animation.effect?.target && name === animation.animationName);
    if (was && was[2] !== null) animation.currentTime = was[2];
  }
  if (card) {
    card.scrollTop = shellScroll;
    // The waiting button breathes from the moment the form was sent; its copy carries on from there
    // instead of starting over.
    const copy = card.getAnimations({ subtree: true }).find(animation => animation.animationName === 'ga-wait');
    if (copy) copy.currentTime = Math.max(0, performance.now() - sentAt);
  }

  const bloom = look.querySelector('.ga-bloom');
  const animations = [];
  let rate = 1;
  const run = (node, keyframes, options) => {
    if (!node) return null;
    const animation = node.animate(keyframes, { fill: 'both', ...options });
    animation.playbackRate = rate;
    animations.push(animation);
    return animation;
  };
  // Timers ride the document timeline too, so a click speeds them up with everything else.
  const wait = ms => run(overlay, [], { duration: ms }).finished.catch(() => {});
  const speedUp = () => { rate = EXIT_SPEEDUP; for (const animation of animations) animation.playbackRate = rate; };
  addEventListener('pointerdown', speedUp, { capture: true, passive: true });
  addEventListener('keydown', speedUp, { capture: true });

  // The garden's menu lettering stays hidden while the sign-in flower is still on screen.
  const root = document.documentElement;
  root.classList.add('ga-handover');
  const releaseLettering = () => {
    root.classList.remove('ga-handover');
    root.classList.add('ga-handed-over');
    setTimeout(() => root.classList.remove('ga-handed-over'), 900);
  };

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (root.classList.contains('ga-handover')) releaseLettering();
    removeEventListener('pointerdown', speedUp, { capture: true });
    removeEventListener('keydown', speedUp, { capture: true });
    for (const animation of animations) animation.cancel();
    for (const node of turning) {
      node.style.removeProperty('animation');
      node.style.removeProperty('transform');
    }
    // The stage goes back where it was, for a later sign-in screen (an expired session).
    if (bloom && bloom.parentNode !== look) look.querySelector('.ga-title')?.before(bloom);
    document.body.insertBefore(look, document.body.children[lookIndex] ?? null);
    overlay.remove();
  };

  if (reduce) {
    run(overlay, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' }).finished.then(finish, finish);
    return;
  }

  // Beat 1: everything round the flower clears away, calmly and in one direction each; the flower holds.
  const away = { duration: CLEAR_MS, easing: EASE_LEAVE };
  // Opacity holds through the first half of the move, so nothing hangs half-transparent over the sheet.
  const leave = to => [{ opacity: 1, transform: 'none' }, { opacity: 0.9, offset: 0.45 }, { opacity: 0, transform: to }];
  run(card, leave(narrow ? 'translateY(10vh)' : 'translateX(9vw)'), away);
  run(look.querySelector('.ga-title'), leave('translateX(-9vw)'), { ...away, delay: 90 });
  for (const node of look.querySelectorAll('.ga-blot, .ga-caption, .ga-breeze')) {
    run(node, [{ opacity: 1 }, { opacity: 0 }], { ...away, delay: 140 });
  }

  // Beat 2: the astrolabe works like an old rotary phone dial. The outer ring is pulled round
  // smoothly to the finger stop, then runs back on its governor in even clicks, one tick at a
  // time, and comes to rest one numeral further on; the inner ring ticks against it. The flower
  // holds its place and only turns a little.
  const total = OPEN_AT + OPEN_MS;
  const head = bloom?.querySelector('.ga-head');
  run(head, [
    { transform: 'none', offset: 0 },
    { transform: 'none', offset: TURN_AT / total },
    { transform: 'rotate(10deg) scale(1.04)', offset: (TURN_AT + TURN_MS) / total },
    { transform: 'rotate(14deg) scale(1.05)' },
  ], { duration: total, easing: 'linear', composite: 'replace' });
  const dial = dialFrames();
  run(bloom?.querySelector('.ga-ring-outer'), dial(1), { duration: TURN_MS, delay: TURN_AT, easing: 'linear' });
  run(bloom?.querySelector('.ga-ring-inner'), dial(-0.5), { duration: TURN_MS, delay: TURN_AT, easing: 'linear' });

  // The opening's edge: an ink hairline with a snow line just inside it, drawn round the flower.
  const box = bloom?.getBoundingClientRect();
  const cx = box ? box.left + box.width / 2 : w / 2;
  const cy = box ? box.top + box.height / 2 : h / 2;
  // The flower's petal tips (the head is drawn at 1.22 × 100 units in a 400-unit view box).
  const tips = box ? box.width * ((PETAL_LENGTH * 1.22) / 400) : Math.min(w, h) / 3;
  const reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy))) + 8;
  const rings = svg('svg', { class: 'ga-exit-rings', viewBox: `0 0 ${w} ${h}` }, overlay);
  const edge = svg('circle', { cx: f(cx), cy: f(cy), r: f(reach), class: 'is-ink' }, rings);
  const inner = svg('circle', { cx: f(cx), cy: f(cy), r: f(reach * 0.985), class: 'is-snow' }, rings);
  // A fine echo ring trails the edge, so the opening reads as concentric hairlines spreading out.
  const echo = svg('circle', { cx: f(cx), cy: f(cy), r: f(reach), class: 'is-echo' }, rings);
  for (const ring of [edge, inner, echo]) ring.style.transformOrigin = `${f(cx)}px ${f(cy)}px`;
  const start = tips * 1.04;
  const ringIn = { duration: 420, delay: OPEN_AT - 420, easing: 'ease-out' };
  for (const ring of [edge, inner]) {
    run(ring, [{ opacity: 0, transform: `scale(${f(start / reach)})` }, { opacity: 1, transform: `scale(${f(start / reach)})` }], ringIn);
  }
  run(echo, [{ opacity: 0, transform: `scale(${f(start / reach)})` }, { opacity: 0, transform: `scale(${f(start / reach)})` }], ringIn);

  (async () => {
    // The garden lays out its title screen under the overlay; the opening waits for it, never forever.
    await wait(OPEN_AT);
    const giveUp = performance.now() + GARDEN_WAIT_MS;
    while (!done && !gardenReady() && performance.now() < giveUp) await new Promise(resolve => requestAnimationFrame(resolve));
    if (done) return;

    // The rest of the sign-in is gone: the flower rises above the sheet so the opening passes under it.
    const lift = el('div', 'ga-exit-lift', overlay);
    overlay.insertBefore(lift, rings.nextSibling);
    if (bloom) lift.append(bloom);

    // Beat 3: the garden opens from the flower outward while the dial is still clicking home,
    // the hairlines riding the edge; every hand-over overlaps the next, so nothing stops.
    const open = { duration: OPEN_MS, easing: EASE_OPEN };
    const opening = run(scene, [{ clipPath: ringPath(w, h, cx, cy, start) }, { clipPath: ringPath(w, h, cx, cy, reach) }], open);
    run(edge, [{ transform: `scale(${f(start / reach)})`, opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 0 }], open);
    run(inner, [{ transform: `scale(${f(start / reach)})`, opacity: 1 }, { opacity: 0.8, offset: 0.5 }, { transform: 'scale(1)', opacity: 0 }], open);
    run(echo, [{ transform: `scale(${f(start / reach)})`, opacity: 0 }, { opacity: 0.7, offset: 0.18 }, { opacity: 0.5, offset: 0.6 },
      { transform: 'scale(0.9)', opacity: 0 }], { ...open, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' });
    // The astrolabe keeps turning as it fades, a step ahead of the flower.
    for (const node of bloom?.querySelectorAll('.ga-ring-outer, .ga-ring-inner') ?? []) {
      run(node, [{ opacity: 1 }, { opacity: 0 }], { duration: OPEN_MS * 0.46, easing: 'ease-in' });
    }
    // As the circle leaves its petal tips, the flower fades into the garden. On a phone the garden's
    // own flower lies exactly under it (auth.css), so one simply becomes the other; elsewhere the garden's
    // flower is across the screen, and this one closes softly round its hub as it goes, the way it opened
    // on arrival, so it never lies over the garden's art.
    if (!phone) {
      bloom?.querySelectorAll('.ga-unfurl').forEach((petal, i) => {
        run(petal, [{ transform: 'none' }, { transform: 'scale(0.62)' }],
          { duration: OPEN_MS * 0.5, delay: (i % 4) * 26, easing: 'cubic-bezier(0.5, 0, 0.75, 0.6)' });
      });
    }
    // The garden's lettering waits until the flower has gone, so the two never lie over each other.
    wait(OPEN_MS * 0.36).then(releaseLettering);
    // Off the phone it holds a little longer and then goes quickly, so it is never long half-seen.
    run(lift, [{ opacity: 1 }, { opacity: 1, offset: phone ? 0.18 : 0.3 }, { opacity: 0 }],
      { duration: OPEN_MS * (phone ? 0.62 : 0.44), easing: 'cubic-bezier(0.4, 0, 0.6, 1)' });
    await opening?.finished.catch(() => {});
    finish();
  })().catch(finish);
}

let mounted = false;
let armedAt = -Infinity;
let sentAt = 0;
let shellScroll = 0;

/** A form was sent from the sign-in screens: the next opening of the app is a sign-in. */
function arm(event) {
  if (!event.target?.closest?.('#authRoot')) return;
  armedAt = performance.now();
  sentAt = armedAt;
  document.body.classList.add('ga-armed');
  shellScroll = document.getElementById('authRoot')?.scrollTop ?? 0;
}

export function mountAuthLook() {
  if (mounted || !document.body) return;
  mounted = true;
  const look = build();
  document.body.prepend(look);
  // The first arrival is the full slam; later screen changes (sign-in ↔ create account) only snap the sheet.
  document.body.classList.add('ga-arriving');
  setTimeout(() => document.body.classList.remove('ga-arriving'), 900);

  // The way in plays when a sent form unlocks the app, never on a restored session.
  document.addEventListener('submit', arm, true);
  let locked = document.body.classList.contains('auth-locked');
  new MutationObserver(() => {
    const now = document.body.classList.contains('auth-locked');
    const opened = locked && !now;
    locked = now;
    if (opened) queueMicrotask(() => document.body.classList.remove('ga-armed'));
    if (!opened || performance.now() - armedAt > 120000) return;
    armedAt = -Infinity;
    if (document.documentElement.classList.contains('theme-d')) playExit(look);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
