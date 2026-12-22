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
function setTitle(target, swathEl, name) {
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
const TURN_AT = 300;
const TURN_MS = 1500;
const OPEN_AT = 1300;
const OPEN_MS = 1100;

/** The garden's title screen is laid out under the overlay (its title flower has a size). */
function gardenReady() {
  const box = document.querySelector('#garden-stage .gs-title .gs-title-abs')?.getBoundingClientRect();
  return Boolean(box && box.width >= 1);
}

const ringPath = (w, h, x, y, r) => `path(evenodd, "M0 0H${w}V${h}H0Z M${f(x - r)} ${f(y)} `
  + `A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)} A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z")`;

// Rotary dial: wind to the finger stop, a small knock on the stop, a beat of rest, then the
// return in even ratchet clicks (a quick snap, then a still moment) to one numeral past the start.
const DIAL_WIND = 60;
const DIAL_REST = -30;
const DIAL_TICK = 10;
function dialFrames() {
  const frames = [
    [0, 0, 'cubic-bezier(0.4, 0, 0.3, 1)'],
    [0.3, DIAL_WIND + 1, 'ease-out'],
    [0.34, DIAL_WIND, 'linear'],
    [0.4, DIAL_WIND, 'linear'],
  ];
  const ticks = (DIAL_WIND - DIAL_REST) / DIAL_TICK;
  const span = 0.94 - 0.4;
  for (let i = 1; i <= ticks; i += 1) {
    const start = 0.4 + (span * (i - 1)) / ticks;
    const step = span / ticks;
    frames.at(-1)[2] = 'cubic-bezier(0.35, 0, 0.25, 1)';
    frames.push([start + step * 0.6, DIAL_WIND - i * DIAL_TICK - 0.3, 'ease-out']);
    frames.push([start + step * 0.8, DIAL_WIND - i * DIAL_TICK, 'linear']);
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
  const overlay = el('div', 'ga-exit');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.inert = true;
  const scene = el('div', 'ga-exit-scene', overlay);

  // The sign-in as it stood: the stage moves in, the form is copied without ids, names or typed values.
  // The astrolabe and the flower turn slowly all the time. Moving them into the overlay would
  // restart those turns from zero (a visible jump), so they are held at the angle they show now.
  const turning = [...look.querySelectorAll('.ga-ring-outer, .ga-ring-inner, .ga-head-turn')];
  for (const node of turning) {
    const held = getComputedStyle(node).transform;
    node.style.animation = 'none';
    node.style.transform = held === 'none' ? '' : held;
  }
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
  for (const ring of [edge, inner]) ring.style.transformOrigin = `${f(cx)}px ${f(cy)}px`;
  const start = tips * 1.04;
  const ringIn = { duration: 420, delay: OPEN_AT - 420, easing: 'ease-out' };
  for (const ring of [edge, inner]) {
    run(ring, [{ opacity: 0, transform: `scale(${f(start / reach)})` }, { opacity: 1, transform: `scale(${f(start / reach)})` }], ringIn);
  }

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
    // The astrolabe keeps ticking as it fades; the flower holds a moment longer, then hands over to the garden.
    for (const node of bloom?.querySelectorAll('.ga-ring-outer, .ga-ring-inner') ?? []) {
      run(node, [{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: OPEN_MS * 0.55, easing: 'ease-in-out' });
    }
    // As the circle leaves its petal tips, the flower breathes out into it and is gone before the garden settles.
    lift.style.transformOrigin = `${f(cx)}px ${f(cy)}px`;
    // The garden's lettering waits until the flower has gone, so the two never lie over each other.
    wait(OPEN_MS * 0.42).then(releaseLettering);
    run(lift, [{ opacity: 1, transform: 'none' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: 'scale(1.08)' }],
      { duration: OPEN_MS * 0.6, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' });
    await opening?.finished.catch(() => {});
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
