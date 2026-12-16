// garden/meadow/day-look.js — how one day's petal looks, from what the user recorded. Pure.
// ─────────────────────────────────────────────
// Every month shares one gerbera colour (Patrik, 2026-12-16: "sjednoť barvy"); only the
// user's own data changes a petal: bleeding (spotting has a dotted edge), the user's mark,
// a record of any kind, nothing recorded, or a day still to come. No verdicts, no predictions.

/** The look of a model day (garden/month-flower-model.js). */
export function petalState(day) {
  if (day.isFuture) return 'future';
  if (day.bleeding === 'spotting') return 'spot';
  if (day.bleeding === 'menstruation') return 'bleed';
  if (day.userMark) return 'mark';
  return day.hasRecord ? 'rec' : 'empty';
}

/** The SVG paint server and outline of each look (gradients live in the meadow's <defs>). */
export const PETAL_PAINT = Object.freeze({
  rec: { fill: 'url(#dm-rec)', stroke: 'rgba(110,80,170,.5)' },
  empty: { fill: 'url(#dm-empty)', stroke: 'rgba(150,130,120,.32)' },
  bleed: { fill: 'url(#dm-bleed)', stroke: 'rgba(170,60,80,.6)' },
  spot: { fill: 'url(#dm-spot)', stroke: 'rgba(184,50,74,.85)', dash: '.25 .7' },
  mark: { fill: 'url(#dm-mark)', stroke: 'rgba(80,120,60,.55)' },
  future: { fill: 'url(#dm-future)', stroke: 'rgba(90,75,70,.45)', dash: '1.4 1' },
});

/** Burst colours when a petal of this look is released. */
export const PETAL_SPARKS = Object.freeze({
  bleed: ['#e79aa8', '#f4c7cf'],
  spot: ['#e79aa8', '#f4c7cf'],
  mark: ['#a9cf8a', '#d6ebc1'],
  default: ['#b9a3e8', '#dccff5'],
});

/** The gradients and patterns every petal look uses, as SVG <defs> content. */
export const PETAL_DEFS = [
  ['dm-rec', [['#f6f1fd', 0], ['#dccff5', 0.45], ['#b9a3e8', 1]]],
  ['dm-empty', [['#f6f1fd', 0], ['#f6f1fd', 0.5], ['#dccff5', 1]]],
  ['dm-back', [['#f6f1fd', 0], ['#dccff5', 1]]],
  ['dm-bleed', [['#fdeef0', 0], ['#f4c7cf', 0.45], ['#e79aa8', 1]]],
  ['dm-spot', [['#fff5f6', 0], ['#f9dfe4', 1]]],
  ['dm-mark', [['#f4faee', 0], ['#d6ebc1', 0.5], ['#a9cf8a', 1]]],
  ['dm-future', [['#fdfbf8', 0], ['#f5f0ea', 1]]],
  ['dm-bud', [['#d8ead0', 0], ['#efb7c3', 1]]],
].map(([id, stops]) => `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">${stops.map(([color, at]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`).join('')
  + '<radialGradient id="dm-disc" cx="48%" cy="42%" r="58%"><stop offset="0" stop-color="#7a5038"/><stop offset=".65" stop-color="#5a3a28"/><stop offset="1" stop-color="#3f2819"/></radialGradient>'
  + '<linearGradient id="dm-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
  + '<pattern id="dm-hatch" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><path d="M0 0V2.2" stroke="#6f9a5a" stroke-width=".45" opacity=".6"/></pattern>';
