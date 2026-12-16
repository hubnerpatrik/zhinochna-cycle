// garden/petal-paint.js — the paint of the v3 flower. Pure markup.
// ─────────────────────────────────────────────
// Every petal tone is a gradient from a pale base to a deeper tip, like the flowers in Patrik's
// photos. The gradients are drawn once per page (inside PETAL_DEFS) and reached by id from CSS
// (`fill: url(#d-pg-bleed)`). Colours stay tokens (styles/d-tokens.css, --d-pg-*); each stop
// reads its token through a presentation attribute, which inherits from the .theme-d stage.
// Gradients use the petal's own box, so they turn with every petal ("up" petals: base at the
// bottom of the box; "right" petals, the day scene: base on the left).

export const PETAL_TONES = Object.freeze(['recorded', 'bleed', 'heavy', 'light', 'spotting', 'mark', 'empty', 'future', 'back', 'floret', 'floret2']);

const STOPS = [0, 0.5, 1];

const gradient = (tone, suffix, axis) => `<linearGradient id="d-pg-${tone}${suffix}" ${axis}>`
  + STOPS.map((offset, index) => `<stop offset="${offset}" stop-color="var(--d-pg-${tone}-${index})"/>`).join('')
  + '</linearGradient>';

const UP = 'x1="0" y1="1" x2="0" y2="0"';
const RIGHT = 'x1="0" y1="0" x2="1" y2="0"';

/** All petal gradients, both orientations, plus the dark disc. */
export const PETAL_GRADIENTS = PETAL_TONES.map(tone => gradient(tone, '', UP) + gradient(tone, '-x', RIGHT)).join('')
  + '<radialGradient id="d-pg-disc"><stop offset="0" stop-color="var(--d-pg-disc)"/><stop offset="1" stop-color="var(--d-pg-disc-deep)"/></radialGradient>';
