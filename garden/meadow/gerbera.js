// garden/meadow/gerbera.js — one month drawn as a gerbera: one petal per day around a brown heart.
// ─────────────────────────────────────────────
// The same element is the month's head in the garden and the big flower of the flower scene:
// scenes only move it (one transform on its group) and spin its petals (one transform), so
// every transition stays on transform and opacity. A back row of petals fills the garden head;
// the flower scene hides it.

import { HEART, PETAL_LENGTH, PETAL_WIDTH, VEINS, DROP, SELECTION_STROKE, petalPath, selectionStrokePath } from './petal-shape.js';
import { petalState, PETAL_PAINT } from './day-look.js';
import { formatTemperature } from '../petal-slip.js';
import { dayLabel } from './meadow-words.js';

const NS = 'http://www.w3.org/2000/svg';
const PETAL_D = petalPath(PETAL_LENGTH, PETAL_WIDTH);
const BACK_D = petalPath(PETAL_LENGTH * 0.93, PETAL_WIDTH * 1.05);
const SHEEN_D = petalPath(PETAL_LENGTH * 0.7, PETAL_WIDTH * 0.2);
const STROKE_D = selectionStrokePath();
const MUCUS_SIGN = ' ≈';

function node(document, tag, attributes = {}, parent = null) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  parent?.append(element);
  return element;
}

const dot = (x, y, r) => `M${(x - r).toFixed(2)},${y.toFixed(2)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;

/** The heart: a dark-brown disc dusted with pollen, a ring of gold dots and a thin gold rim. */
function drawHeart(document, parent) {
  node(document, 'circle', { r: HEART + 0.6, fill: 'none', stroke: '#d8b46a', 'stroke-width': 0.7, opacity: 0.9 }, parent);
  node(document, 'circle', { r: HEART - 1.2, fill: 'url(#dm-disc)' }, parent);
  node(document, 'circle', { r: HEART - 4.6, fill: 'none', stroke: '#e3c27e', 'stroke-width': 0.3, opacity: 0.75 }, parent);
  let ring = '';
  for (let i = 0; i < 64; i += 1) {
    const a = (i / 64) * Math.PI * 2;
    ring += dot(Math.cos(a) * (HEART - 2.7), Math.sin(a) * (HEART - 2.7), 0.62);
  }
  let pollen = '';
  for (let i = 0; i < 120; i += 1) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 120) * (HEART - 6.2);
    pollen += dot(Math.cos(a) * r, Math.sin(a) * r, Number((0.28 + (i % 3) * 0.09).toFixed(2)));
  }
  node(document, 'path', { d: ring, fill: '#ecca7e' }, parent);
  node(document, 'path', { d: pollen, fill: '#e7c587', opacity: 0.7 }, parent);
}

/** Paints one petal from its model day. */
export function paintPetal(petal, day, entry) {
  const state = petalState(day);
  const paint = PETAL_PAINT[state];
  petal.state = state;
  petal.day = day;
  petal.group.classList.remove('st-rec', 'st-empty', 'st-bleed', 'st-spot', 'st-mark', 'st-future');
  petal.group.classList.add(`st-${state}`);
  petal.shape.setAttribute('fill', paint.fill);
  petal.shape.setAttribute('stroke', paint.stroke);
  if (paint.dash) petal.shape.setAttribute('stroke-dasharray', paint.dash);
  else petal.shape.removeAttribute('stroke-dasharray');
  petal.group.setAttribute('aria-label', dayLabel(day, entry));
  petal.number.textContent = String(day.day);
  petal.cycle.textContent = day.cycleDay != null && !day.isFuture ? `D${day.cycleDay}` : '';
  const mucus = ['wet', 'moist'].includes(entry?.sensation) ? MUCUS_SIGN : '';
  petal.info.textContent = day.isFuture ? '' : `${day.temp != null ? formatTemperature(day.temp) : '–'}${mucus}`;
}

/**
 * Builds the gerbera of `month` ({ key, days }) inside `parent`. Returns a handle with the
 * group, its parts and the petals; `paint(month, entries)` repaints it after a save.
 */
export function buildGerbera(document, parent, month, entries = {}) {
  const count = month.days.length;
  const step = 360 / count;
  const group = node(document, 'g', { class: 'dm-flower' }, parent);
  group.dataset.month = month.key;
  const stem = node(document, 'path', { class: 'dm-stem' }, group);
  const sway = node(document, 'g', { class: 'dm-sway' }, group);
  const lift = node(document, 'g', { class: 'dm-lift' }, sway);
  const grow = node(document, 'g', { class: 'dm-grow' }, lift);
  const rings = node(document, 'g', { class: 'dm-rings' }, grow);
  node(document, 'circle', { r: 107 }, rings);
  node(document, 'circle', { r: 121 }, rings);
  const hit = node(document, 'circle', { class: 'dm-hit', r: 104 }, grow);
  const spin = node(document, 'g', { 'aria-hidden': 'true', class: 'dm-spin' }, grow);
  const back = node(document, 'g', { class: 'dm-back' }, spin);
  for (let i = 0; i < count; i += 1) {
    node(document, 'path', { d: BACK_D, transform: `rotate(${(i * step + step / 2).toFixed(2)}) translate(0,${-(HEART - 3)})`, fill: 'url(#dm-back)' }, back);
  }
  const petalsGroup = node(document, 'g', { class: 'dm-days' }, spin);
  const petals = month.days.map((day, i) => {
    const petalGroup = node(document, 'g', { class: 'dm-petal', transform: `rotate(${(i * step).toFixed(2)})` }, petalsGroup);
    petalGroup.dataset.day = day.key;
    petalGroup.dataset.index = String(i);
    petalGroup.setAttribute('role', 'button');
    const body = node(document, 'g', { class: 'dm-pl' }, petalGroup);
    node(document, 'path', { class: 'dm-select', d: STROKE_D, transform: `translate(${-SELECTION_STROKE.thickness / 2},${-SELECTION_STROKE.from}) rotate(-90)` }, body);
    const shape = node(document, 'path', { class: 'dm-pf', d: PETAL_D, transform: `translate(0,${-HEART})` }, body);
    node(document, 'path', { class: 'dm-hatch', d: PETAL_D, transform: `translate(0,${-HEART})` }, body);
    node(document, 'path', { class: 'dm-vein', d: VEINS, transform: `translate(0,${-HEART})` }, body);
    node(document, 'path', { class: 'dm-sheen', d: SHEEN_D, transform: `translate(0,${-HEART - PETAL_LENGTH * 0.08})`, fill: 'url(#dm-sheen)' }, body);
    node(document, 'path', { class: 'dm-drop', d: DROP, transform: `translate(0,${-(HEART + PETAL_LENGTH * 0.84)})` }, body);
    const label = node(document, 'g', { class: 'dm-label', 'aria-hidden': 'true', transform: `translate(0,${-(HEART + PETAL_LENGTH * 0.6)})` }, body);
    const upright = node(document, 'g', {}, label);
    const cycle = node(document, 'text', { class: 'dm-tcd', y: -4.5, 'font-size': 1.3, 'letter-spacing': 0.1 }, upright);
    const number = node(document, 'text', { class: 'dm-tnum', y: 0.6, 'font-size': 4.3 }, upright);
    const info = node(document, 'text', { class: 'dm-tinf', y: 3.6, 'font-size': 1.6 }, upright);
    const petal = { index: i, group: petalGroup, shape, label, upright, cycle, number, info };
    paintPetal(petal, day, entries[day.key]);
    return petal;
  });
  drawHeart(document, spin);
  const flower = {
    month,
    count,
    step,
    group,
    stem,
    sway,
    lift,
    grow,
    hit,
    spin,
    petals,
    spinTurn: 0,
    pose: { x: 0, y: 0, rot: 0, s: 1 },
    anchor: [0, 0],
    paint(next, nextEntries = {}) {
      flower.month = next;
      next.days.forEach((day, i) => { if (petals[i]) paintPetal(petals[i], day, nextEntries[day.key]); });
    },
  };
  return flower;
}

/** Places the whole flower. */
export function setPose(flower, pose) {
  flower.pose = pose;
  flower.group.setAttribute('transform', `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${pose.rot.toFixed(3)}) scale(${pose.s.toFixed(4)})`);
  if (flower.group.classList.contains('is-labelled')) turnLabelsUpright(flower);
}

/** Spins the petals around the heart. */
export function setSpin(flower, turn) {
  flower.spinTurn = turn;
  flower.spin.setAttribute('transform', `rotate(${turn.toFixed(3)})`);
  if (flower.group.classList.contains('is-labelled')) turnLabelsUpright(flower);
}

/** Keeps every petal's numbers upright whatever the flower's turn. */
export function turnLabelsUpright(flower) {
  const base = flower.pose.rot + flower.spinTurn;
  for (const petal of flower.petals) petal.upright.setAttribute('transform', `rotate(${(-(base + petal.index * flower.step)).toFixed(2)})`);
}

/** Converts a window point into the flower's own units. */
export function toLocal(flower, x, y) {
  const { x: tx, y: ty, rot, s } = flower.pose;
  const a = (rot * Math.PI) / 180;
  const dx = x - tx;
  const dy = y - ty;
  return [(dx * Math.cos(a) + dy * Math.sin(a)) / s, (-dx * Math.sin(a) + dy * Math.cos(a)) / s];
}

/** Draws the stem from the head down to its anchor on the line (window point). */
export function drawStem(flower) {
  const [vx, vy] = toLocal(flower, flower.anchor[0], flower.anchor[1]);
  const d = Math.hypot(vx, vy);
  flower.stem.setAttribute('d', `M0,6 C0,${(d * 0.42).toFixed(1)} ${vx.toFixed(1)},${(vy - d * 0.38).toFixed(1)} ${vx.toFixed(1)},${vy.toFixed(1)}`);
}

/** Where petal `index` starts and how it lies, in window units, for a flower at `pose`. */
export function petalInWindow(flower, index, pose = flower.pose) {
  const a = ((pose.rot + flower.spinTurn + index * flower.step) * Math.PI) / 180;
  return {
    x: pose.x + Math.sin(a) * HEART * pose.s,
    y: pose.y - Math.cos(a) * HEART * pose.s,
    dir: -90 + pose.rot + flower.spinTurn + index * flower.step,
    L: PETAL_LENGTH * pose.s,
    Wd: PETAL_WIDTH * pose.s,
  };
}
