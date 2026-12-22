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
  svg('path', { d: 'M0 -196L5 -150 0 -142-5 -150Z', class: 'ga-ring-needle' }, inner);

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

/** Brush swath with ragged ends, like a lit menu entry. */
function swath(className) {
  const host = el('span', className);
  const art = svg('svg', { viewBox: '0 0 400 60', preserveAspectRatio: 'none' }, host);
  svg('path', {
    d: 'M0 9 L18 6 L14 3 L46 5 L120 2 L210 6 L300 1 L352 4 L344 8 L372 7 L366 12 L398 15 L380 21 L394 27 '
      + 'L376 32 L392 40 L370 46 L384 52 L350 55 L300 59 L220 54 L140 58 L60 55 L22 58 L28 53 L0 52 Z',
  }, art);
  for (const [cx, cy, r] of [[384, 4, 1.6], [396, 34, 1.1], [362, 58, 1.3]]) svg('circle', { cx, cy, r }, art);
  return host;
}

// Torn paint shapes (viewBox 0 0 200 140), drawn once by hand.
const BLOTS = {
  teal: 'M30 30C46 8 78 18 96 8s50 2 62 22 36 28 26 52-30 18-34 38-38 18-58 6-36 4-52-10-34-8-36-32 14-24 4-40 4-28 22-36Z',
  mustard: 'M20 70c-4-22 18-40 40-38s30-22 56-18 46 18 42 40-26 24-34 40-40 14-58 4-42-6-46-28Z',
};
const SPLATS = [[188, 18, 5], [176, 128, 3.4], [8, 120, 4], [104, 136, 2.6], [194, 70, 2.2]];

function blot(kind, parent) {
  const host = el('div', `ga-blot ga-blot-${kind}`, parent);
  const art = svg('svg', { viewBox: '0 0 200 140', preserveAspectRatio: 'none' }, host);
  svg('path', { d: BLOTS[kind] }, art);
  for (const [cx, cy, r] of SPLATS) svg('circle', { cx, cy, r }, art);
  return host;
}

/**
 * Sets the giant title: the words stacked, letters of mixed scale (initials large, a few bumped up), the swath behind the last word, a hairline slash at its baseline and the motto chip
 * hanging under its right end. Kept in one box so they stay aligned at every size and language.
 */
function setTitle(target, swathEl, name, motto) {
  let count = 0;
  const words = name.split(/\s+/).filter(Boolean).map((word, w, all) => {
    const line = el('span', w < all.length - 1 ? 'ga-title-word is-lead' : 'ga-title-word');
    [...word].forEach((letter, i) => {
      const bump = i === 0 ? ' is-cap' : ((i * 7 + w * 3) % 5 === 2 ? ' is-up' : '');
      const span = el('span', `ga-letter ga-scatter-${count % 6}${bump}`, line);
      span.textContent = letter;
      count += 1;
    });
    return line;
  });
  words.at(-1)?.append(el('span', 'ga-slash'));
  const chip = el('span', 'ga-chip');
  chip.textContent = motto;
  target.replaceChildren(swathEl, ...words, chip);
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
    setTitle(title, swathEl, name, motto);
    rimPath.textContent = `${motto} · ${name} · ${year} · `.repeat(2);
    caption.textContent = `${name} · ${year}`;
  };
  label();
  onLanguageChange(label);
  return look;
}

// ── the way in: a Metaphor scene change from the sign-in to the garden ──────────────────────────
// Plays once, right after a submitted form opens the app (body.auth-locked goes away). Built from
// the reference's devices: a snow slash bar crosses the sheet (map list wipe), the title's letters
// scatter (menu → screen), crimson ink floods in from the top-right corner with splats ahead of it
// and a teal brush stroke painted over it (results ink spread), the gerbera rides the flood to where
// the garden's own flower stands, and the scene opens under it in a ring wipe with hairline rings at
// its edge (black → menu ring wipe). A fixed overlay above the garden (aria-hidden, no pointer
// events): a click or key press runs it 3.5× faster, and it removes itself at the end.

const EXIT_SPEEDUP = 3.5;
const GARDEN_WAIT_MS = 2500;
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';
const EASE_FLOOD = 'cubic-bezier(0.45, 0.05, 0.25, 1)';
const EASE_RING = 'cubic-bezier(0.42, 0.12, 0.2, 1)';
const EASE_PAINT = 'cubic-bezier(0.2, 0.9, 0.25, 1.15)';

// The flood's ragged leading edge (bottom of a 100 × 100 sheet) and the splats running ahead of it.
const FLOOD_EDGE = 'M0 0H100V90C97 93 95 89 92 92C90 94 91 99 88 99.5C85 100 86 94 83 93C80 92 78 96 74 95'
  + 'C70 94 70 90 66 91C62 92 63 98 59 98C56 98 57 93 53 92C49 91 47 95 43 94.5C40 94 38 99.5 35 99'
  + 'C32 98.5 33 93 29 92.5C25 92 24 96 20 95.5C16 95 16 91 12 91.5C8 92 9 97 5 96.5C2 96 2 92 0 92Z';
const FLOOD_SPLATS = [[12, 101.5, 1.1], [33, 102.4, 0.7], [57, 101.8, 1.3], [61, 104.2, 0.5], [83, 102, 0.9], [22, 104, 0.45]];

/** The point where the garden's title flower will stand, with its petal radius, or null until it is laid out. */
function gardenFlower() {
  const sway = document.querySelector('#garden-stage .gs-title .g-sway');
  const box = sway?.closest('.gs-title-abs')?.getBoundingClientRect();
  if (!box || box.width < 1) return null;
  // The garden draws its gerbera in a 220-unit view box with 100-unit petals.
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, radius: box.width * (100 / 220) };
}

const ringPath = (w, h, x, y, r) => `path(evenodd, "M0 0H${w}V${h}H0Z M${f(x - r)} ${f(y)} `
  + `A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)} A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z")`;

function playExit(look) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const w = innerWidth;
  const h = innerHeight;
  const overlay = el('div', 'ga-exit');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.inert = true;
  const scene = el('div', 'ga-exit-scene', overlay);

  // The sign-in as it stood: the stage moves in, the form is copied without ids, names or typed values.
  const lookIndex = [...document.body.children].indexOf(look);
  scene.append(look);
  const card = document.getElementById('authRoot')?.cloneNode(true);
  if (card) {
    card.removeAttribute('id');
    card.removeAttribute('aria-live');
    card.classList.remove('hidden');
    card.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    card.querySelectorAll('[name]').forEach(node => node.removeAttribute('name'));
    card.querySelectorAll('input').forEach(input => { input.value = ''; });
    scene.append(card);
  }
  document.body.append(overlay);
  if (card) card.scrollTop = shellScroll;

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

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    removeEventListener('pointerdown', speedUp, { capture: true });
    removeEventListener('keydown', speedUp, { capture: true });
    for (const animation of animations) animation.cancel();
    // The stage goes back where it was, for a later sign-in screen (an expired session).
    if (bloom && bloom.parentNode !== look) look.querySelector('.ga-title')?.before(bloom);
    document.body.insertBefore(look, document.body.children[lookIndex] ?? null);
    overlay.remove();
  };

  if (reduce) {
    run(overlay, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' }).finished.then(finish, finish);
    return;
  }

  // The flood's sheet: a square a little larger than the screen's diagonal, its ragged edge facing
  // the bottom-left corner, sliding along that diagonal from off-screen until it covers everything.
  const diagonal = Math.hypot(w, h);
  const ux = -w / diagonal;
  const uy = h / diagonal;
  const side = diagonal * 1.18;
  const angle = Math.atan2(-ux, uy) * (180 / Math.PI);
  const cover = el('div', 'ga-exit-cover', overlay);
  const flood = el('div', 'ga-exit-flood', cover);
  flood.style.cssText = `width:${f(side)}px;height:${f(side)}px;margin:${f(-side / 2)}px 0 0 ${f(-side / 2)}px`;
  const floodArt = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, flood);
  svg('path', { d: FLOOD_EDGE }, floodArt);
  for (const [cx, cy, r] of FLOOD_SPLATS) svg('circle', { cx, cy, r }, floodArt);
  const at = edge => {
    const shift = edge - side / 2;
    return `translate(${f(ux * shift)}px, ${f(uy * shift)}px) rotate(${f(angle)}deg)`;
  };

  // The slash bar crosses left → right; the title scatters; the form is swallowed by the ink.
  const slash = el('div', 'ga-exit-slash', overlay);
  run(slash, [{ transform: 'translateX(-30vw) skewX(-16deg)' }, { transform: 'translateX(130vw) skewX(-16deg)' }],
    { duration: 380, easing: 'cubic-bezier(0.35, 0.1, 0.65, 0.9)' });
  look.querySelectorAll('.ga-letter').forEach((letter, i) => {
    const turn = ((i * 47) % 7) - 3;
    run(letter, [{ transform: 'none', opacity: 1 },
      { transform: `translate(${f(turn * 0.22)}em, ${f(((i * 31) % 5) * 0.18 - 0.5)}em) rotate(${turn * 22}deg) scale(1.25)`, opacity: 0 }],
    { duration: 300, delay: 40 + (i % 5) * 22, easing: EASE_IN });
  });
  for (const [node, delay] of [[look.querySelector('.ga-swath'), 60], [look.querySelector('.ga-slash'), 0]]) {
    run(node, [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(0.2)', opacity: 0 }], { duration: 260, delay, easing: EASE_IN });
  }
  for (const node of look.querySelectorAll('.ga-chip, .ga-blot, .ga-caption')) {
    run(node, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.7)' }], { duration: 220, delay: 80, easing: EASE_IN });
  }
  run(card?.querySelector('.auth-card'), [{ transform: 'none' }, { transform: 'translate(-18px, 26px) rotate(-2deg) scale(0.96)' }],
    { duration: 520, delay: 60, easing: EASE_IN });
  const floodIn = run(flood, [{ transform: at(-diagonal * 0.5 - side * 0.04) }, { transform: at(diagonal * 0.5 + side * 0.1) }],
    { duration: 640, delay: 90, easing: EASE_FLOOD });

  // A teal brush stroke is painted over the ink through the garden's flower, a snow hairline under it.
  const band = el('div', 'ga-exit-band', cover);
  const stroke = swath('ga-exit-stroke');
  band.append(stroke);
  const snowLine = el('i', 'ga-exit-hairline', band);

  // The flower goes above everything; a gust blows it away while the flood comes in.
  const lift = el('div', 'ga-exit-lift', overlay);
  if (bloom) lift.append(bloom);
  const start = bloom?.getBoundingClientRect();
  const from = start ? { x: start.left + start.width / 2, y: start.top + start.height / 2, radius: start.width * (PETAL_LENGTH * 1.22 / 400) } : null;
  if (from) {
    // A gust takes the whole flower: a small pull back, then it is blown off the screen, turning.
    const away = Math.max(w, h) * 0.75 + from.radius * 2.6;
    const dx = w + away * 0.35 - from.x;
    const dy = -from.y - away * 0.55;
    run(bloom, [{ transform: 'none', opacity: 1 },
      { transform: `translate(${f(-dx * 0.03)}px, ${f(-dy * 0.03)}px) rotate(-8deg)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${f(dx * 0.45)}px, ${f(dy * 0.45)}px) rotate(120deg) scale(1.08)`, opacity: 1, offset: 0.65 },
      { transform: `translate(${f(dx)}px, ${f(dy)}px) rotate(260deg) scale(1.2)`, opacity: 0.9 }],
    { duration: 900, easing: 'cubic-bezier(0.45, 0, 0.6, 0.4)' });
  }
  const clock = run(overlay, [], { duration: 60000 });
  const elapsed = () => Number(clock.currentTime) || 0;

  (async () => {
    // The garden lays out its title screen while the flood comes in; wait for it, never forever.
    let target = gardenFlower();
    const giveUp = performance.now() + GARDEN_WAIT_MS;
    while (!target && performance.now() < giveUp) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      target = gardenFlower();
    }
    target ??= { x: w / 2, y: h / 2, radius: from?.radius ?? Math.min(w, h) / 3 };
    // Painted along the garden menu's slant, starting under the flood's trailing edge.
    band.style.cssText = `left:${f(target.x)}px;top:${f(target.y)}px;rotate:${w < 960 ? -18 : -12}deg`;
    run(stroke, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.06)', offset: 0.7 }, { transform: 'scaleX(1)' }],
      { duration: 380, delay: Math.max(0, 400 - elapsed()), easing: EASE_PAINT });
    // Three hairline rings come up where the garden's flower will open, one after another (title ring reveal).
    const halo = svg('svg', { class: 'ga-exit-rings', viewBox: `0 0 ${w} ${h}` }, lift);
    [1.14, 1.27, 1.42].forEach((size, i) => {
      const ring = svg('circle', { cx: f(target.x), cy: f(target.y), r: f(target.radius * size), class: i === 1 ? 'is-snow' : 'is-snow is-thin' }, halo);
      run(ring, [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0.6 }],
        { duration: 300, delay: Math.max(0, 440 - elapsed()) + i * 60, easing: 'ease-out' });
    });
    run(snowLine, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 280, delay: Math.max(0, 540 - elapsed()), easing: EASE_OUT });

    await Promise.all([floodIn?.finished.catch(() => {}), wait(Math.max(0, 640 - elapsed()))]);
    if (done) return;
    // Covered: the sign-in is gone behind the ink.
    scene.hidden = true;

    // The ring wipe: a hole opens from the garden flower's rim and hairline rings ride its edge.
    const reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([cx, cy]) => Math.hypot(cx - target.x, cy - target.y))) + 24;
    const ringDuration = 700;
    const rim = target.radius * 0.92;
    const open = run(cover, [{ clipPath: ringPath(w, h, target.x, target.y, rim) }, { clipPath: ringPath(w, h, target.x, target.y, reach) }],
      { duration: ringDuration, easing: EASE_RING });
    const rings = svg('svg', { class: 'ga-exit-rings', viewBox: `0 0 ${w} ${h}` }, overlay);
    [[1, 0, 'is-edge'], [1.05, 30, 'is-snow'], [1.12, 90, 'is-snow is-thin']].forEach(([lead, delay, kind]) => {
      const ring = svg('circle', { cx: f(target.x), cy: f(target.y), r: f(reach), class: kind }, rings);
      ring.style.transformOrigin = `${f(target.x)}px ${f(target.y)}px`;
      run(ring, [{ transform: `scale(${f(rim / reach)})`, opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.9, offset: 0.7 },
        { transform: `scale(${f(lead)})`, opacity: 0 }], { duration: ringDuration, delay, easing: EASE_RING });
    });
    // The rings over the ink fade as the hole opens onto the garden's own flower.
    lift.style.transformOrigin = `${f(target.x)}px ${f(target.y)}px`;
    run(lift, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.04)' }],
      { duration: 240, delay: 90, easing: 'ease-in-out' });
    await open?.finished.catch(() => {});
    finish();
  })().catch(finish);
}

let mounted = false;
let armedAt = -Infinity;
let shellScroll = 0;

/** A form was sent from the sign-in screens: the next opening of the app is a sign-in. */
function arm(event) {
  if (!event.target?.closest?.('#authRoot')) return;
  armedAt = performance.now();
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
    if (!opened || performance.now() - armedAt > 120000) return;
    armedAt = -Infinity;
    if (document.documentElement.classList.contains('theme-d')) playExit(look);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
