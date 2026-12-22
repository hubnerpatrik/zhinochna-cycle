// garden/spring/day-wheel-model.js — pure geometry of the month flower on the day page.
// ─────────────────────────────────────────────
// The day page leaves the left side of a wide desktop empty. The open month's flower sits there,
// turned so the open day's petal points right, at the pinned specimen card. No DOM: runs under node --test.

/** SVG rotation (deg) the open day's petal is turned to: straight right, towards the specimen card. */
export const WHEEL_POINTS_AT = 90;

const HUD_BOTTOM = 112;
const PAGE_BOTTOM = 22;
const LEFT_MARGIN = 48; // clear of the vertical "the page" caption at the left edge
const CARD_GAP = 64; // between the flower and the specimen tag
const CAPTION = 44; // room for the month caption under the flower
const MIN_SIZE = 220; // below this the petals are too thin to pick
const MAX_SIZE = 640;

/** Left edge of the specimen tag, mirroring the day page layout (styles/spring/day.css + placeSpecimen). */
function specimenLeft(width, height) {
  const panelWidth = Math.min(840, width * 0.6);
  const panelLeft = width - Math.max(24, width * 0.03) - panelWidth;
  const specH = Math.round(Math.max(240, Math.min(400, height - 124 - PAGE_BOTTOM - 110)));
  const cardW = Math.round(specH * 0.35) + 56;
  return panelLeft - (cardW - 14) - 40;
}

/**
 * Square box of the flower (the SVG viewBox spans it), or null where it does not fit.
 * @returns {{ cx: number, cy: number, size: number } | null}
 */
export function wheelBox(width, height, compact) {
  if (compact) return null;
  const right = specimenLeft(width, height) - CARD_GAP;
  const across = right - LEFT_MARGIN;
  const down = height - HUD_BOTTOM - PAGE_BOTTOM - CAPTION;
  const size = Math.floor(Math.min(across, down, MAX_SIZE));
  if (size < MIN_SIZE) return null;
  return {
    cx: Math.round(LEFT_MARGIN + across / 2),
    cy: Math.round(HUD_BOTTOM + down / 2),
    size,
  };
}

/**
 * Rotation (deg) that points petal `index` of `count` at the card, taking the short way
 * round from `previous` (null on the first pose) so stepping over the month seam never spins.
 */
export function wheelTurn(index, count, previous) {
  const target = WHEEL_POINTS_AT + (index * 360) / Math.max(1, count);
  if (previous == null) return target;
  const delta = ((((target - previous) % 360) + 540) % 360) - 180;
  return previous + delta;
}
