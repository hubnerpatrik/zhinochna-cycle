// garden/auth-look.js — the stage behind the sign-in screens in the new look (Variant D, ?ui=d).
// ─────────────────────────────────────────────
// A title-screen composition in the garden's language: an ink slab slammed across the paper,
// giant slanted display words, torn crimson/teal/mustard paint, an astrolabe ring with ticks,
// paper tags and a hollow day numeral. Purely decorative (aria-hidden, no pointer events) and
// independent of the sign-in markup, which views/auth.js keeps rendering into #authRoot: the
// stage lives in <body> and shows only while body.auth-locked (styles/spring/auth.css).
// Loaded lazily by bootstrap.js; it must not touch the store or any account data.

import { onLanguageChange, t } from '../i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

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

// Torn paint shapes (viewBox 0 0 200 140), drawn once by hand.
const BLOTS = {
  crimson: 'M14 62C6 40 30 22 52 26S80 4 108 10s34 22 58 16 34 10 30 32-22 22-16 40-14 34-40 30-34 16-58 10-30 10-48-2-30-8-36-26 10-30 4-48Z',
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

/** The astrolabe: outer tick ring, numbered rim, inner dashed ring, crosshair and a pointer. */
function astrolabe(parent) {
  const host = el('div', 'ga-ring', parent);
  const art = svg('svg', { viewBox: '-200 -200 400 400' }, host);
  const outer = svg('g', { class: 'ga-ring-outer' }, art);
  svg('circle', { r: 196, class: 'ga-ring-line' }, outer);
  svg('circle', { r: 184, class: 'ga-ring-line' }, outer);
  for (let i = 0; i < 120; i += 1) {
    const angle = (i / 120) * Math.PI * 2;
    const long = i % 10 === 0;
    const inner = long ? 172 : (i % 5 === 0 ? 178 : 181);
    svg('line', {
      x1: (Math.cos(angle) * inner).toFixed(2), y1: (Math.sin(angle) * inner).toFixed(2),
      x2: (Math.cos(angle) * 184).toFixed(2), y2: (Math.sin(angle) * 184).toFixed(2),
      class: long ? 'ga-ring-tick is-long' : 'ga-ring-tick',
    }, outer);
  }
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * 360;
    const label = svg('text', { class: 'ga-ring-label', transform: `rotate(${angle}) translate(0 -156)`, 'text-anchor': 'middle' }, outer);
    label.textContent = roman(i + 1);
  }
  const inner = svg('g', { class: 'ga-ring-inner' }, art);
  svg('circle', { r: 128, class: 'ga-ring-line is-dashed' }, inner);
  svg('circle', { r: 70, class: 'ga-ring-line' }, inner);
  svg('circle', { r: 6, class: 'ga-ring-hub' }, inner);
  svg('line', { x1: -200, y1: 0, x2: 200, y2: 0, class: 'ga-ring-line is-faint' }, inner);
  svg('line', { x1: 0, y1: -200, x2: 0, y2: 200, class: 'ga-ring-line is-faint' }, inner);
  svg('path', { d: 'M0 -128L9 0 0 22-9 0Z', class: 'ga-ring-needle' }, inner);
  return host;
}

function build() {
  const look = el('div', 'ga-look');
  look.setAttribute('aria-hidden', 'true');

  // Fine construction hairlines across the whole sheet.
  const lines = svg('svg', { class: 'ga-hair', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, look);
  [[0, 78, 100, 22], [0, 96, 64, 0], [22, 100, 100, 50], [0, 30, 100, 36]].forEach(([x1, y1, x2, y2]) => svg('line', { x1, y1, x2, y2 }, lines));

  blot('teal', look);
  astrolabe(look);
  blot('crimson', look);
  blot('mustard', look);
  el('div', 'ga-slab', look);
  el('div', 'ga-slab-edge', look);

  const numeral = el('div', 'ga-numeral', look);
  numeral.textContent = String(new Date().getDate()).padStart(2, '0');

  const words = el('div', 'ga-words', look);
  const motto = el('div', 'ga-motto', look);
  const caption = el('div', 'ga-caption', look);
  const tagA = el('div', 'ga-tag ga-tag-a', look);
  el('div', 'ga-tag ga-tag-b', look);

  // Sakura flecks drifting through the light.
  for (let i = 0; i < 7; i += 1) el('i', `ga-petal ga-petal-${i}`, look);

  const year = roman(new Date().getFullYear());
  const label = () => {
    const name = t('CYCLE GARDEN');
    words.replaceChildren(...name.split(/\s+/).filter(Boolean).map((word, index) => {
      const line = el('span', index === 0 ? 'ga-word is-lead' : 'ga-word');
      line.textContent = word;
      return line;
    }));
    caption.textContent = `${name} · ${year}`;
    motto.textContent = t('ONE PETAL · ONE DAY');
    tagA.textContent = year;
  };
  label();
  onLanguageChange(label);
  return look;
}

let mounted = false;

export function mountAuthLook() {
  if (mounted || !document.body) return;
  mounted = true;
  const look = build();
  document.body.prepend(look);
  // The first arrival is the full slam; later screen changes (sign-in ↔ create account) only snap the sheet.
  document.body.classList.add('ga-arriving');
  setTimeout(() => document.body.classList.remove('ga-arriving'), 900);
}
