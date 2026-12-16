// garden/flower-heart.js — the heart of every Variant D flower, drawn once. Pure markup.
// ─────────────────────────────────────────────
// Two layers of inner ray petals, a ring of pale florets round a dark centre, like the real
// flower. The day petals (the outer rays) are drawn by each scene from recorded data. Painted
// with presentation attributes and CSS variables, because page styles do not reach inside a
// <use> copy, while custom properties still inherit into it. Fixed units: 400 wide, centred
// on the origin, outermost ray at 176.

import { rayPetalPath } from './ray-petal.js';

const round = value => Math.round(value * 10) / 10;
const INK = 'var(--d-ink, #2a2326)';
const DEEP = 'var(--d-ink-deep, #1c1618)';

const ring = (count, path, attrs, offset = 0) => Array.from({ length: count }, (_, index) => `<path ${attrs} d="${path}" transform="rotate(${round(offset + (index * 360) / count)})"/>`).join('');

const OUTER_RAY = rayPetalPath({ length: 70, half: 15, start: 104 });
const INNER_RAY = rayPetalPath({ length: 62, half: 13, start: 96 });
const FLORET = rayPetalPath({ length: 30, half: 7, start: 52 });
const INNER_FLORET = rayPetalPath({ length: 20, half: 5, start: 38 });

const seeds = Array.from({ length: 34 }, (_, index) => {
  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 6 + 3.2 * Math.sqrt(index + 1) * 1.7;
  return `<circle cx="${round(Math.sin(angle) * radius)}" cy="${round(-Math.cos(angle) * radius)}" r="${index % 3 ? 1.6 : 2.2}"/>`;
}).join('');

/** The flower heart as an SVG fragment. */
export const FLOWER_HEART = '<g class="d-bloom">'
  + ring(26, OUTER_RAY, `fill="var(--d-blush, #ebc0c5)" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`)
  + ring(26, INNER_RAY, `fill="var(--d-field-rose, #e3bcc0)" stroke="${INK}" stroke-width="1" stroke-linejoin="round"`, 6.9)
  + `<circle r="62" fill="${DEEP}"/>`
  + ring(24, FLORET, `fill="var(--d-sand, #e0d3be)" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"`)
  + ring(18, INNER_FLORET, 'fill="var(--d-rose, #c98f96)" stroke="var(--d-ink, #2a2326)" stroke-width="0.8" stroke-linejoin="round"', 10)
  + `<circle r="40" fill="${DEEP}"/>`
  + `<g fill="var(--d-paper, #fbf6ec)" fill-opacity="0.55">${seeds}</g>`
  + '</g>';
