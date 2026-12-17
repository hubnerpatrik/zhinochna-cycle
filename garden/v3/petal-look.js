// garden/v3/petal-look.js — how one day's petal looks, from what the user recorded. Pure.
// ─────────────────────────────────────────────
// v3 paints every month alike; only the user's own data changes a petal: bleeding (spotting
// has its own pale tone and a dotted edge), the user's mark, a record of any kind, nothing
// recorded, or a day still to come. No verdicts, no predictions.

/** The look of a model day (garden/month-flower-model.js). */
export function petalState(day) {
  if (day.isFuture) return 'future';
  if (day.bleeding === 'spotting') return 'spot';
  if (day.bleeding === 'menstruation') return 'bleed';
  if (day.userMark) return 'mark';
  return day.hasRecord ? 'rec' : 'empty';
}

/** Every look, in legend order. */
export const PETAL_STATES = Object.freeze(['bleed', 'spot', 'mark', 'rec', 'empty', 'future']);
