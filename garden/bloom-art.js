// garden/bloom-art.js — the flower heart as one reusable piece of SVG. Pure markup.
// ─────────────────────────────────────────────
// A placeholder for the illustrator's concept art: swap this one constant and every scene
// that draws it follows. Inlined rather than `<use>`d, so the D stylesheet reaches its parts.
// Disc and inner ray florets only; the outer ray petals are the days, drawn by each scene
// from recorded data.

import { rayPetalPath } from './ray-petal.js';

const round = value => Math.round(value * 10) / 10;
const RAY = rayPetalPath({ length: 64, half: 13, start: 112 });

const rays = Array.from({ length: 26 }, (_, index) => `<g transform="rotate(${round((index * 360) / 26)})">`
  + `<path class="d-gb-ray" d="${RAY}" transform="translate(-4 3)"/><path class="d-gb-ray-line" d="${RAY}"/></g>`).join('');

const TINY = rayPetalPath({ length: 24, half: 6, start: 50 });
const tiny = Array.from({ length: 28 }, (_, index) => `<path class="d-gb-tiny" d="${TINY}" transform="rotate(${round((index * 360) / 28)})"/>`).join('');

const florets = Array.from({ length: 30 }, (_, index) => {
  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 58 + (index % 3) * 13;
  return `<circle class="d-gb-floret" cx="${round(Math.sin(angle) * radius)}" cy="${round(-Math.cos(angle) * radius)}" r="${index % 2 ? 3 : 4}"/>`;
}).join('');

/** The flower heart, 400 units wide, centred on the origin (place it with a transform). */
export const BLOOM_ART = '<g class="d-bloom">'
  + rays
  + '<circle class="d-gb-disc-shadow" r="128" transform="translate(-7 5)"/><circle class="d-gb-disc" r="128"/>'
  + '<circle class="d-gb-ring" r="100"/>'
  + tiny
  + florets
  + '<circle class="d-gb-eye" r="46" transform="translate(4 -3)"/><circle class="d-gb-eye-line" r="46"/>'
  + '</g>';
