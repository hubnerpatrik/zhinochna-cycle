// garden/v3/day-ruler.js — the garden's day overview and its month-by-month wheel. Pure.
// ─────────────────────────────────────────────
// Beside the focused garden head a thin stem rises with one small leaf per day of that
// month: day 1 at the bottom, the last day at the top, leaves alternating sides. A leaf
// takes the same look as the day's petal (only what the user recorded), future days are
// dashed, and today carries a double ring and its label. The wheel moves the garden one
// whole month per gesture, so a fast spin or a trackpad fling never skips months.

import { petalPath } from './geometry.js';
import { petalState } from './petal-look.js';

const GAP = 8; // stem length per day, in garden units
const LEAF = [13, 5.2]; // leaf length and width, in garden units
const fixed = value => value.toFixed(1);

/** The overview of a month's `days` beside the head at `pose` (gardenPose), `unit` = unitOf. */
export function dayRuler(days, pose, unit) {
  if (!days?.length) return { marks: [], today: null };
  const radius = pose.s * 100;
  const x = pose.x - radius * 1.5;
  const bottom = pose.y + radius * 0.7;
  const marks = days.map((day, i) => {
    const side = i % 2 ? 1 : -1;
    return { key: day.key, day: day.day, x, y: bottom - (6 + i * GAP) * unit, side, state: petalState(day), isToday: Boolean(day.isToday) };
  });
  return {
    marks,
    today: marks.find(mark => mark.isToday) ?? null,
    stem: { x, from: bottom, to: marks[marks.length - 1].y - 6 * unit },
    unit,
  };
}

/** The overview as SVG markup (aria-hidden decoration; the head text says it in words). */
export function rulerMarkup(ruler, todayWord) {
  if (!ruler.marks.length) return '';
  const { marks, today, stem, unit: u } = ruler;
  const leaf = petalPath(LEAF[0] * u, LEAF[1] * u, 0);
  const parts = [`<path class="v3-ruler-stem" d="M${fixed(stem.x)},${fixed(stem.from)}V${fixed(stem.to)}"/>`];
  for (const mark of marks) {
    parts.push(`<path class="v3-mark is-${mark.state}" d="${leaf}" transform="translate(${fixed(mark.x)} ${fixed(mark.y)}) rotate(${mark.side * 58})"/>`);
  }
  if (today) {
    const cx = today.x + today.side * 7 * u;
    const cy = today.y - 5 * u;
    parts.push(`<circle class="v3-ruler-ring" cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(7.5 * u)}"/><circle class="v3-ruler-ring" cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(4.4 * u)}"/>`);
    parts.push(`<text class="v3-ruler-today" x="${fixed(stem.x - 22 * u)}" y="${fixed(today.y)}" text-anchor="end" dominant-baseline="middle">${today.day} · ${todayWord}</text>`);
  }
  const first = marks[0];
  const last = marks[marks.length - 1];
  parts.push(`<text class="v3-ruler-n" x="${fixed(stem.x + 12 * u)}" y="${fixed(first.y + 4 * u)}">${first.day}</text>`);
  parts.push(`<text class="v3-ruler-n" x="${fixed(stem.x + 12 * u)}" y="${fixed(last.y - 2 * u)}">${last.day}</text>`);
  return `<g class="v3-ruler-g">${parts.join('')}</g>`;
}

/**
 * A wheel gate: feed it each wheel delta with its time; it answers +1 (back in time), −1
 * (forward) or 0. One gesture moves one month: after a step it waits for the wheel to rest
 * `quiet` ms, so a quick spin or a trackpad fling with its momentum counts once.
 */
export function createMonthGate({ step = 55, quiet = 160 } = {}) {
  let sum = 0;
  let last = -Infinity;
  let locked = false;
  return (delta, now) => {
    if (now - last > quiet) { locked = false; sum = 0; }
    last = now;
    if (locked) return 0;
    sum += delta;
    if (Math.abs(sum) < step) return 0;
    locked = true;
    const direction = Math.sign(sum);
    sum = 0;
    return direction;
  };
}
