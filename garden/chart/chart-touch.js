// garden/chart/chart-touch.js — the decisions behind the chart's touch gestures, kept apart from
// the DOM so they can be tested: which zoom level a pinch lands on, when a swipe steps a cycle,
// how far touch tools zoom in, and how tall a cell is on a short landscape screen.

/** A held finger that moves less than this (px) still counts as held. Under Chrome's ~15 px pan slop. */
export const PRESS_SLOP = 8;
/** How long (ms) a finger rests on the plot before it starts reading days. */
export const PRESS_MS = 320;
/** A day this wide (px) is easy to hit with a fingertip. */
export const TOUCH_COLUMN = 28;
/** Coverline hit areas grow by this much for a finger. */
export const TOUCH_REACH = 1.8;

const SWIPE_MIN = 56;
const SWIPE_MAX_MS = 700;
const MIN_STEP = 18;
const MAX_STEP = 24;
const TARGET_PLOT = 380;
const SHORT_MIN_STEP = 10;
/** Room above and below the plot on a short screen: the HUD, the compact heading, the dock. */
const SHORT_CHROME = 130;
const SHORT_SCREEN = 520;

/**
 * The zoom level whose day width is nearest to the width the fingers asked for: the width at
 * `from` times the pinch `scale`. `widthAt(level)` gives a level's day width.
 */
export function pinchLevel(widthAt, count, from, scale) {
  const wanted = widthAt(from) * scale;
  let best = from;
  for (let level = 0; level < count; level += 1) {
    if (Math.abs(widthAt(level) - wanted) < Math.abs(widthAt(best) - wanted)) best = level;
  }
  return best;
}

/** +1 (next cycle), -1 (the one before) or 0 for a finger that travelled `dx`, `dy` in `dt` ms. */
export function swipeStep({ dx, dy, dt }) {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5 || dt > SWIPE_MAX_MS) return 0;
  return dx < 0 ? 1 : -1;
}

/** The first level from `from` up whose days are at least `min` px wide, else the last level. */
export function touchLevel(widthAt, count, from, min = TOUCH_COLUMN) {
  for (let level = from; level < count; level += 1) if (widthAt(level) >= min) return level;
  return count - 1;
}

/**
 * The height of one 0.05 °C cell. The plot fills about 380 px, never under 18 px a cell; on a
 * short screen (a phone on its side) it shrinks to fit under the heading unless a tool is on,
 * because the tools need cells big enough to tap.
 */
export function plotStep(slots, { viewportHeight = Infinity, tool = false } = {}) {
  const usual = Math.min(MAX_STEP, Math.max(MIN_STEP, TARGET_PLOT / slots));
  if (tool || viewportHeight >= SHORT_SCREEN) return usual;
  return Math.min(usual, Math.max(SHORT_MIN_STEP, (viewportHeight - SHORT_CHROME) / slots));
}
