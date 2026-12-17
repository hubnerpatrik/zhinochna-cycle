// garden/v3/day-ruler.js — the garden's day overview and its month-by-month wheel. Pure.
// ─────────────────────────────────────────────
// Above the focused garden head a thin stem arches over the flower with one small leaf per
// day of that month: day 1 on the left, the last day on the right. A leaf takes the same
// look as the day's petal (only what the user recorded), future days are dashed, and today
// carries a double ring and its label. The wheel moves the garden one whole month per
// gesture, so a fast spin or a trackpad fling never skips months.

import { petalPath } from './geometry.js';
import { petalState } from './petal-look.js';

const FROM = -162; // the arc's ends, in degrees (−90 = straight up)
const TO = -18;
const LEAF = [15, 6.2]; // leaf length and width, in garden units
const fixed = value => value.toFixed(1);
const rad = degrees => (degrees * Math.PI) / 180;

/** The overview of a month's `days` above the head at `pose` (gardenPose), `unit` = unitOf. */
export function dayRuler(days, pose, unit) {
  if (!days?.length) return { marks: [], today: null };
  const radius = pose.s * 100 * 1.2 + 12 * unit;
  const span = TO - FROM;
  const marks = days.map((day, i) => {
    const angle = FROM + (span * (i + 0.5)) / days.length;
    const side = i % 2 ? 1 : -1;
    return {
      key: day.key,
      day: day.day,
      x: pose.x + Math.cos(rad(angle)) * radius,
      y: pose.y + Math.sin(rad(angle)) * radius,
      angle,
      side,
      state: petalState(day),
      isToday: Boolean(day.isToday),
    };
  });
  return { marks, today: marks.find(mark => mark.isToday) ?? null, arc: { x: pose.x, y: pose.y, radius }, unit };
}

const arcPoint = (arc, angle, grow = 0) => [arc.x + Math.cos(rad(angle)) * (arc.radius + grow), arc.y + Math.sin(rad(angle)) * (arc.radius + grow)];

/** The overview as SVG markup (aria-hidden decoration; the head text says it in words). */
export function rulerMarkup(ruler, todayWord) {
  if (!ruler.marks.length) return '';
  const { marks, today, arc, unit: u } = ruler;
  // smaller heads have a shorter arc: their leaves shrink with it so days never crowd
  const fit = Math.max(0.75, Math.min(1, arc.radius / (130 * u)));
  const leaf = petalPath(LEAF[0] * u * fit, LEAF[1] * u * fit, 0);
  const [x0, y0] = arcPoint(arc, FROM - 3);
  const [x1, y1] = arcPoint(arc, TO + 3);
  // two thin halo rings behind the head, the outer one with a tick scale (every 6°, longer every 30°)
  const inner = arc.radius - 26 * u;
  const outer = arc.radius + 20 * u;
  const ticks = [];
  for (let degrees = 0; degrees < 360; degrees += 6) {
    const long = degrees % 30 === 0;
    const [ax, ay] = arcPoint(arc, degrees, 20 * u);
    const [bx, by] = arcPoint(arc, degrees, (long ? 28 : 24) * u);
    ticks.push(`M${fixed(ax)},${fixed(ay)}L${fixed(bx)},${fixed(by)}`);
  }
  const halo = `<circle class="v3-dial" cx="${fixed(arc.x)}" cy="${fixed(arc.y)}" r="${fixed(inner)}"/><circle class="v3-dial" cx="${fixed(arc.x)}" cy="${fixed(arc.y)}" r="${fixed(outer)}"/><path class="v3-dial-ticks" d="${ticks.join('')}"/>`;
  const parts = [halo, `<path class="v3-ruler-stem" d="M${fixed(x0)},${fixed(y0)}A${fixed(arc.radius)},${fixed(arc.radius)} 0 0 1 ${fixed(x1)},${fixed(y1)}"/>`];
  for (const mark of marks) {
    // the leaf grows outward from the stem, tilted along it to alternate sides
    const turn = mark.angle + 90 + mark.side * 34;
    parts.push(`<path class="v3-mark is-${mark.state}" d="${leaf}" transform="translate(${fixed(mark.x)} ${fixed(mark.y)}) rotate(${fixed(turn)})"/>`);
  }
  if (today) {
    const [cx, cy] = arcPoint(arc, today.angle, 8 * u);
    // the label sits just inside the arc, between it and the head, clear of the window's top
    const [lx, ly] = arcPoint(arc, today.angle, -13 * u);
    const anchor = lx < arc.x - 40 * u ? 'start' : lx > arc.x + 40 * u ? 'end' : 'middle';
    parts.push(`<circle class="v3-ruler-ring" cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(9 * u)}"/><circle class="v3-ruler-ring" cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(5.2 * u)}"/>`);
    parts.push(`<text class="v3-ruler-today" x="${fixed(lx)}" y="${fixed(ly)}" text-anchor="${anchor}" dominant-baseline="middle"><tspan class="v3-ruler-tn">${today.day}</tspan> · ${todayWord}</text>`);
  }
  const first = marks[0];
  const last = marks[marks.length - 1];
  const [fx, fy] = arcPoint(arc, FROM - 9);
  const [lx2, ly2] = arcPoint(arc, TO + 9);
  parts.push(`<text class="v3-ruler-n" x="${fixed(fx)}" y="${fixed(fy)}" text-anchor="middle" dominant-baseline="middle">${first.day}</text>`);
  parts.push(`<text class="v3-ruler-n" x="${fixed(lx2)}" y="${fixed(ly2)}" text-anchor="middle" dominant-baseline="middle">${last.day}</text>`);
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
