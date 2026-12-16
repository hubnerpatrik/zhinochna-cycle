// garden/flower-heart.js — the heart of every Variant D flower, drawn once. Pure markup.
// ─────────────────────────────────────────────
// The v3 flower heart (frozen by Patrik, 2026-12-16): a ring of yellow florets and an inner
// ring of pink ones round a dark disc dusted with pollen. The day petals (the outer rays) and
// the pale back row are drawn by each scene from recorded data. Painted with presentation
// attributes reaching the shared gradients (garden/petal-paint.js) and token variables,
// because page styles do not reach inside a <use> copy while custom properties still inherit.
// Fixed units: centred on the origin, sized for day petals whose base sits at HEART_RADIUS.

import { rayPetalPath } from './ray-petal.js';

/** Where the day petals start; the heart fills the circle inside it. */
export const HEART_RADIUS = 160;

const round = value => Math.round(value * 10) / 10;
const R = HEART_RADIUS / 22; // the v3 prototype drew the heart for petals starting at 22

const ring = (count, path, attrs, offset = 0) => Array.from({ length: count }, (_, index) => `<path ${attrs} d="${path}" transform="rotate(${round(offset + (index * 360) / count)})"/>`).join('');

const FLORET = rayPetalPath({ length: 10 * R, half: 1.7 * R, start: 9.5 * R });
const INNER_FLORET = rayPetalPath({ length: 6.5 * R, half: 1.5 * R, start: 9 * R });

const pollen = Array.from({ length: 34 }, (_, index) => {
  const angle = index * 2.4;
  const radius = (3 + (index % 5) * 1.5) * R;
  return `<circle cx="${round(Math.cos(angle) * radius)}" cy="${round(Math.sin(angle) * radius)}" r="${round(0.42 * R)}"/>`;
}).join('');

/** The flower heart as an SVG fragment. */
export const FLOWER_HEART = '<g class="d-bloom">'
  + ring(40, FLORET, 'fill="url(#d-pg-floret)"')
  + ring(30, INNER_FLORET, 'fill="url(#d-pg-floret2)"', 5)
  + `<circle r="${round(10.5 * R)}" fill="url(#d-pg-disc)"/>`
  + `<g fill="var(--d-pg-pollen, #f2e2bd)" fill-opacity="0.75">${pollen}</g>`
  + '</g>';
