// garden/v3/gerbera.js — one month as the v3 gerbera: back petals, a petal per day, florets, disc.
// ─────────────────────────────────────────────
// Built as HTML layers holding small SVG drawings, so the head, its turn and every day label
// can move on the compositor (garden/v3/motion.js). One local unit is one CSS pixel of the
// head at scale 1: the heart has radius 22, a petal is 78 long. Where a head stands, how it
// turns and where its labels point are written by the stage into its own style sheet
// (`poseRules`, `spinRules`), never into inline styles. Petals are painted from recorded data
// only (petal-look.js); every day is a labelled button, every decoration aria-hidden.

import { t } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { formatTemperature } from '../petal-slip.js';
import { HEART, PETAL_LENGTH, PETAL_WIDTH, petalPath, blobPath } from './geometry.js';
import { petalState } from './petal-look.js';
import { dayLabel, monthTitle } from './words.js';
import { poseTransform } from './motion.js';

const PETAL_D = petalPath(PETAL_LENGTH, PETAL_WIDTH);
const SHEEN_D = petalPath(PETAL_LENGTH * 0.7, PETAL_WIDTH * 0.2);
/**
 * The brush swathe painted under the chosen petal (the Flower design's selection): drawn as a
 * stroke of 1000 x 100 running right with a frayed end, then laid along the petal from just
 * inside the heart to past its tip, 30 units wide. Affine, so the curves map point by point.
 */
const BRUSH_D = (() => {
  const raw = 'M0 12 C200 2 520 8 820 4 C880 2 930 10 962 6 L948 22 L1000 30 L958 44 L990 58 L944 70 L972 86 L900 92 C640 98 300 96 0 92Z';
  const from = -14;
  const length = HEART + PETAL_LENGTH + 28 - 14;
  const width = 30;
  return raw.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${((Number(y) - 50) / 100 * width).toFixed(1)},${(from - Number(x) / 1000 * length).toFixed(1)}`);
})();
const BACK_D = petalPath(PETAL_LENGTH * 0.95, PETAL_WIDTH * 0.92);
const FLORET_D = petalPath(10, 3.4);
const FLORET2_D = petalPath(6.5, 3);
/**
 * A gerbera bud, local units with the stem at (0, 6): a tight cone of the gerbera's own petals
 * (same gradient as a recorded petal, so it reads as the next flower) rising from a green cup
 * ringed with pointed bracts.
 */
const BUD_HEAD = (() => {
  const petal = (length, width, x, y, turn, cls) => `<path class="${cls}" d="${petalPath(length, width)}" transform="translate(${x} ${y}) rotate(${turn})"/>`;
  const back = [-14, -7, 0, 7, 14].map(turn => petal(30 - Math.abs(turn) * 0.3, 7.5, turn * 0.3, -12, turn, 'v3-bud-petal is-back')).join('');
  const front = [-9, -3, 3, 9].map(turn => petal(25 - Math.abs(turn) * 0.3, 8, turn * 0.35, -12, turn, 'v3-bud-petal')).join('');
  const cup = '<path class="v3-bud-cup" d="M-13,-15 C-16,-4 -9,6 0,6 C9,6 16,-4 13,-15 C7,-18 -7,-18 -13,-15Z"/>';
  // overlapping green scales on the cup, two rows, all pointing up
  const scale = (x, y, length) => petal(length, 5.4, x, y, x * 1.6, 'v3-bud-bract');
  const bracts = [-9, -4.5, 0, 4.5, 9].map(x => scale(x, -6 + Math.abs(x) * 0.25, 10)).join('')
    + [-6.5, -2, 2, 6.5].map(x => scale(x, 2, 9)).join('');
  const sheen = '<path class="v3-bud-sheen" d="M-9,-8 C-9,-1 -5,3 -1,4"/>';
  return back + front + cup + bracts + sheen;
})();

export const LABEL_RADIUS = HEART + PETAL_LENGTH * 0.6;

/** The paint servers of every petal look; colours come from the --d-pg-* tokens (d-v3.css). */
export function gradientDefs(prefix = 'v3') {
  const linear = (id, stops) => `<linearGradient id="${prefix}-${id}" x1="0" y1="1" x2="0" y2="0">${stops.map(([cls, at]) => `<stop offset="${at}" class="v3-s-${cls}"/>`).join('')}</linearGradient>`;
  const three = name => [[`${name}-0`, 0], [`${name}-1`, 0.5], [`${name}-2`, 1]];
  return linear('rec', [['rec-0', 0], ['rec-1', 0.45], ['rec-2', 1]])
    + linear('bleed', three('bleed')) + linear('spot', three('spot')) + linear('mark', three('mark'))
    + linear('empty', [['empty-0', 0], ['empty-1', 0.6], ['empty-2', 1]]) + linear('future', [['future-0', 0], ['future-2', 1]])
    + linear('back', [['back-0', 0], ['back-2', 1]]) + linear('floret', [['floret-0', 0], ['floret-2', 1]])
    + linear('floret2', [['floret2-0', 0], ['floret2-2', 1]]) + linear('bud', [['bud-0', 0], ['bud-1', 1]]) + linear('bud-cup', [['calyx', 0], ['bud-0', 1]])
    + `<radialGradient id="${prefix}-disk" cx="50%" cy="45%" r="55%"><stop offset="0" class="v3-s-disk-0"/><stop offset=".7" class="v3-s-disk-1"/><stop offset="1" class="v3-s-disk-2"/></radialGradient>`
    + `<linearGradient id="${prefix}-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="v3-s-sheen" stop-opacity="0"/><stop offset=".5" class="v3-s-sheen" stop-opacity=".7"/><stop offset="1" class="v3-s-sheen" stop-opacity="0"/></linearGradient>`;
}

const backMarkup = new Map();
/** Back petals between the day petals (one per day, half a step turned). */
function backPetals(count) {
  if (!backMarkup.has(count)) {
    const step = 360 / count;
    backMarkup.set(count, Array.from({ length: count }, (_, i) => `<path class="v3-backp" d="${BACK_D}" transform="rotate(${(i * step + step / 2).toFixed(2)}) translate(0,${-(HEART - 3)})"/>`).join(''));
  }
  return backMarkup.get(count);
}

const DISK = (() => {
  let markup = '';
  for (let i = 0; i < 40; i += 1) markup += `<path class="v3-floret" d="${FLORET_D}" transform="rotate(${i * 9}) translate(0,-9.5)"/>`;
  for (let i = 0; i < 30; i += 1) markup += `<path class="v3-floret2" d="${FLORET2_D}" transform="rotate(${i * 12 + 5}) translate(0,-9)"/>`;
  markup += '<circle class="v3-disk-core" r="10.5"/>';
  for (let i = 0; i < 34; i += 1) {
    const a = i * 2.4;
    const r = 3 + (i % 5) * 1.5;
    markup += `<circle class="v3-seed" cx="${(Math.cos(a) * r).toFixed(2)}" cy="${(Math.sin(a) * r).toFixed(2)}" r=".42"/>`;
  }
  return markup;
})();

const BOX = 'viewBox="-140 -140 280 280"';

const brushCache = new Map();
/** One brush swathe per day, turned like its petal; the stage marks the chosen and hovered one. */
export function brushMarkup(count) {
  if (!brushCache.has(count)) {
    const step = 360 / count;
    brushCache.set(count, Array.from({ length: count }, (_, i) => `<g class="v3-brush" data-index="${i}" transform="rotate(${(i * step).toFixed(3)})"><path class="v3-bru" d="${BRUSH_D}"/></g>`).join(''));
  }
  return brushCache.get(count);
}

/** Static rules that turn each day petal to its place round a head of `count` days. */
export function petalTurnRules(count) {
  const step = 360 / count;
  return Array.from({ length: count }, (_, i) => `.v3-flower[data-n="${count}"] .v3-petal[data-index="${i}"]{transform:rotate(${(i * step).toFixed(3)}deg)}`).join('');
}

/** The rules that turn a head's `spin` and keep its labels upright under a head turned `rot`. */
export function spinRules(month, count, spin, rot = 0) {
  const step = 360 / count;
  const scope = `.v3-flower[data-month="${month}"]`;
  let rules = `${scope} .v3-spin{transform:rotate(${spin.toFixed(3)}deg)}`;
  for (let i = 0; i < count; i += 1) rules += `${scope} .v3-petal[data-index="${i}"] .v3-lab{transform:rotate(${(-(rot + spin + i * step)).toFixed(3)}deg)}`;
  return rules;
}

/** The transform of a label of day `index` under spin `spin` and head turn `rot`. */
export const labelTransform = (index, count, spin, rot = 0) => `rotate(${(-(rot + spin + index * (360 / count))).toFixed(3)}deg)`;

/** A head's place: its transform rule. */
export const poseRule = (selector, pose) => `${selector}{transform:${poseTransform(pose)}}`;

/**
 * Builds the gerbera of `month` ({ key, days }) into `parent`. `entries` are the stored
 * records (for the facts a screen reader hears). Returns the flower's parts.
 */
export function buildGerbera(document, parent, month, { entries = {}, index = 0, decorative = false } = {}) {
  const count = month.days.length;
  const root = document.createElement('div');
  root.className = 'v3-flower';
  root.dataset.month = month.key;
  root.dataset.n = String(count);
  const petals = month.days.map((day, i) => `<div class="v3-petal" data-index="${i}" data-day="${day.key}"${decorative ? '' : ' role="button" tabindex="-1"'}>`
    + '<div class="v3-pl"><svg class="v3-petal-art" viewBox="-12 -104 24 86" aria-hidden="true" focusable="false">'
    + `<path class="v3-pf" d="${PETAL_D}" transform="translate(0,${-HEART})"/>`
    + `<path class="v3-sh" d="${SHEEN_D}" transform="translate(0,${(-HEART - PETAL_LENGTH * 0.08).toFixed(2)})"/></svg>`
    + '<div class="v3-lab" aria-hidden="true"><span class="v3-lab-in"><b class="v3-tcd d-cap"></b><b class="v3-tnum"></b><i class="v3-tinf"></i></span></div>'
    + '</div></div>').join('');
  root.innerHTML = `<svg class="v3-stem" ${BOX} aria-hidden="true" focusable="false"><path class="v3-stem-path"/></svg>`
    + `<div class="v3-hov"><svg class="v3-blob" ${BOX} aria-hidden="true" focusable="false"><path d="${blobPath(index)}" transform="rotate(-18)"/></svg>`
    + '<div class="v3-grow">'
    + `<svg class="v3-rings" ${BOX} aria-hidden="true" focusable="false"><circle r="107"/><circle r="121"/></svg>`
    + '<div class="v3-spin">'
    + `<svg class="v3-backs" ${BOX} aria-hidden="true" focusable="false">${backPetals(count)}</svg>`
    + (decorative ? '' : `<svg class="v3-brushes" ${BOX} aria-hidden="true" focusable="false">${brushMarkup(count)}</svg>`)
    + `<div class="v3-days" role="group"${decorative ? ' aria-hidden="true"' : ''}>${petals}</div>`
    + `<svg class="v3-disk" ${BOX} aria-hidden="true" focusable="false">${DISK}</svg>`
    + '</div>'
    + (decorative ? '' : '<button type="button" class="v3-hit" tabindex="-1"></button>')
    + '</div></div>';
  parent.append(root);
  const flower = {
    root,
    month,
    count,
    step: 360 / count,
    stem: root.querySelector('.v3-stem-path'),
    hov: root.querySelector('.v3-hov'),
    grow: root.querySelector('.v3-grow'),
    spin: root.querySelector('.v3-spin'),
    days: root.querySelector('.v3-days'),
    hit: root.querySelector('.v3-hit'),
    petals: [...root.querySelectorAll('.v3-petal')].map((element, i) => ({
      element,
      index: i,
      brush: root.querySelector(`.v3-brush[data-index="${i}"]`),
      label: element.querySelector('.v3-lab'),
      cd: element.querySelector('.v3-tcd'),
      num: element.querySelector('.v3-tnum'),
      info: element.querySelector('.v3-tinf'),
      state: 'empty',
    })),
  };
  if (!decorative) {
    flower.days.setAttribute('aria-label', monthTitle(month.key));
    // The garden shows heads, not days: the petals join the tab order only once the flower opens.
    flower.days.setAttribute('aria-hidden', 'true');
  }
  paintGerbera(flower, month, entries);
  return flower;
}

/** Paints every petal of `flower` from `month` (the model) and labels it for assistive tech. */
export function paintGerbera(flower, month, entries = {}) {
  flower.month = month;
  month.days.forEach((day, i) => {
    const petal = flower.petals[i];
    if (!petal) return;
    paintPetal(petal, day, entries[day.key]);
  });
  if (flower.hit) flower.hit.setAttribute('aria-label', monthTitle(month.key));
}

/** One day petal: its look, its three label lines and what a screen reader hears. */
export function paintPetal(petal, day, entry) {
  const state = petalState(day);
  petal.state = state;
  petal.element.dataset.state = state;
  if (petal.brush) petal.brush.dataset.state = state;
  petal.num.textContent = String(day.day);
  petal.cd.textContent = day.cycleDay != null && state !== 'future' ? `${t('C', 'cycle')}${day.cycleDay}` : '';
  petal.info.textContent = state === 'future' ? '' : `${day.temp != null ? formatTemperature(day.temp) : '–'}${['moist', 'wet'].includes(entry?.sensation) ? ' ≈' : ''}`;
  if (petal.element.getAttribute('role') === 'button') petal.element.setAttribute('aria-label', dayLabel(day, entry));
}

/** The bud of the next month: a closed head on a short stem. */
export function buildBud(document, parent, month) {
  const root = document.createElement('div');
  root.className = 'v3-bud';
  root.dataset.month = month.key;
  root.innerHTML = `<svg class="v3-bud-art" ${BOX} aria-hidden="true" focusable="false"><path class="v3-bud-stem"/>`
    + `<g class="v3-bud-head">${BUD_HEAD}</g></svg>`
    + `<button type="button" class="v3-bud-hit" tabindex="-1" aria-label="${escapeHtml(monthTitle(month.key))}"></button>`;
  parent.append(root);
  return { root, stem: root.querySelector('.v3-bud-stem'), head: root.querySelector('.v3-bud-head'), hit: root.querySelector('.v3-bud-hit'), month };
}

/**
 * The v3 paper ground: a warm paper glow, the slanted rose band with its hairline, the grain,
 * and (for the flower scene) the ink band. Gradients live in SVG, their colours in the tokens.
 */
export function groundMarkup({ inkBand = false } = {}) {
  const fill = (id, gradient) => `<svg class="v3-fill" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>${gradient}</defs><rect width="100" height="100" fill="url(#${id})"/></svg>`;
  const paper = fill('v3-paper-wash', '<radialGradient id="v3-paper-wash" cx=".28" cy=".38" r="1" gradientTransform="translate(.28 .38) scale(1.2 .95) translate(-.28 -.38)"><stop offset="0" class="v3-s-paper-0"/><stop offset=".55" class="v3-s-paper-1"/><stop offset="1" class="v3-s-paper-2"/></radialGradient>');
  const band = fill('v3-band-wash', '<linearGradient id="v3-band-wash" x1=".46" y1="0" x2=".54" y2="1"><stop offset="0" class="v3-s-band-0"/><stop offset=".6" class="v3-s-band-1"/><stop offset="1" class="v3-s-band-2"/></linearGradient>');
  const ink = fill('v3-ink-wash', '<linearGradient id="v3-ink-wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="v3-s-ink"/><stop offset="1" class="v3-s-mband"/></linearGradient>');
  return `<div class="v3-bg" aria-hidden="true">${paper}${inkBand ? `<div class="v3-mband">${ink}</div>` : ''}<div class="v3-band">${band}</div><div class="v3-band2"></div><div class="v3-grain"></div></div>`;
}
