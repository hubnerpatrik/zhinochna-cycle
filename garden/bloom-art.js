// garden/bloom-art.js — the flower heart as one reusable piece of SVG. Pure markup.
// ─────────────────────────────────────────────
// A placeholder for the illustrator's concept art: swap this one constant and every scene
// that draws it follows. Inlined rather than `<use>`d, so the D stylesheet reaches its parts.
// Disc and inner ray florets only; the outer ray petals are the days, drawn by each scene
// from recorded data.

import { FLOWER_HEART } from './flower-heart.js';

/** The flower heart, 400 units wide, centred on the origin (place it with a transform). */
export const BLOOM_ART = FLOWER_HEART;
