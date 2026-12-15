// garden/petal-art.js — one day drawn as a petal, and its spoken label. Pure markup.
// ─────────────────────────────────────────────
// A petal encodes recorded data only (bleeding with drops, the user's own mark with a ring
// and hatching, a temperature dot, the cycle-start bar); today and the days still to come are
// calendar facts. Every fill has a drawn edge and a shape cue, so colour never stands alone.
// The same shape is drawn small on a day button and big on the day's own scene, so the FLIP
// flight between them only scales one view box.

import { t, getLocale } from '../i18n.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';
import { WHEEL } from './petal-geometry.js';
import { formatTemperature } from './petal-slip.js';

const { center: C, base: BASE } = WHEEL;
const PETAL = 'c28 -15 100 -22 150 0c-50 22 -122 15 -150 0Z';
const DROPS = { heavy: 3, medium: 2, light: 1 };

/** The classes of a petal: recorded data, the calendar facts and the selection. */
export function petalClasses(day) {
  const classes = ['d-pc'];
  if (day.isFuture) classes.push('future');
  if (day.hasTemp) classes.push('temp');
  if (day.bleeding === 'menstruation') classes.push('bleed', ...(DROPS[day.intensity] ? [day.intensity] : []));
  if (day.bleeding === 'spotting') classes.push('spotting');
  if (day.userMark) classes.push('mark');
  if (day.isCycleStart) classes.push('start');
  if (day.isToday) classes.push('today');
  if (day.isSelected) classes.push('selected');
  return classes;
}

const dateWords = key => new Intl.DateTimeFormat(getLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' })
  .format(new Date(`${key}T12:00:00`));
const cycleWords = day => (day.cycle == null || day.isFuture ? null : `${t('cycle', 'status')} ${day.cycle}, ${t('day', 'status')} ${day.cycleDay}`);

/** A short spoken summary: "út 15. 12., cyklus 7, den 14". */
export const dayAnnouncement = day => [dateWords(day.key), cycleWords(day)].filter(Boolean).join(', ');

/** The spoken label of a day button: date, cycle day and the recorded facts only. */
export function dayOptionLabel(day) {
  const parts = [dateWords(day.key), cycleWords(day)];
  if (day.hasTemp) parts.push(`${formatTemperature(day.temp)} °C`);
  else parts.push(day.isFuture ? t('nothing yet') : t('temperature not recorded'));
  if (day.bleeding === 'menstruation') {
    parts.push(BLEEDING_LABELS[day.intensity] && day.intensity !== 'spotting' ? `${t('Period')} · ${t(BLEEDING_LABELS[day.intensity])}` : t('Period'));
  }
  if (day.bleeding === 'spotting') parts.push(t('Spotting'));
  if (day.userMark) parts.push(t('your mark'));
  if (day.isCycleStart) parts.push(t('cycle start'));
  if (day.isToday) parts.push(t('today'));
  return parts.filter(Boolean).join(', ');
}

const drop = (x, y) => `M${x + 5} ${y}C${x + 1} ${y + 3} ${x - 3} ${y + 3} ${x - 3} ${y}C${x - 3} ${y - 3} ${x + 1} ${y - 3} ${x + 5} ${y}Z`;

/** The shape of one day's petal, lying along 0° with its base at (C + BASE, C). */
function petalShape(day, idSuffix = '') {
  const bx = C + BASE;
  const drops = Array.from({ length: DROPS[day.intensity] && day.bleeding === 'menstruation' ? DROPS[day.intensity] : 0 }, (_, index) => drop(bx + 100 + 12 * index, C)).join('');
  return `<g class="${petalClasses(day).join(' ')}" id="d-pc-${day.key}${idSuffix}">`
    + `<path class="d-ps" d="M${bx} ${C}${PETAL}"/><path class="d-hx" d="M${bx} ${C}${PETAL}"/>`
    + `<circle class="d-tdot" cx="${bx + 78}" cy="${C}" r="3"/>${drops ? `<path class="d-drop" d="${drops}"/>` : ''}`
    + `<circle class="d-spot" cx="${bx + 112}" cy="${C}" r="3.2"/><circle class="d-mk" cx="${bx + 128}" cy="${C}" r="4"/>`
    + `<rect class="d-cs" x="${bx + 6}" y="${C - 9}" width="3" height="18"/></g>`;
}

/** The view box that frames one petal lying along 0°: small on a day button, big on the day scene. */
export const PETAL_BOX = Object.freeze({ x: C + BASE - 4, y: C - 26, width: 158, height: 52 });
const viewBox = `${PETAL_BOX.x} ${PETAL_BOX.y} ${PETAL_BOX.width} ${PETAL_BOX.height}`;

/** Hatch patterns shared by every petal on the page; drawn once in a hidden SVG. */
export const PETAL_DEFS = '<svg class="d-defs" aria-hidden="true" focusable="false"><defs>'
  + '<pattern id="d-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-hatch-line" d="M0 0V5"/></pattern>'
  + '<pattern id="d-hatch-big" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-hatch-line" d="M0 0V2"/></pattern>'
  + '</defs></svg>';

/** The small petal on a day button. */
export const smallPetalMarkup = day => `<svg class="d-small-petal" viewBox="${viewBox}" aria-hidden="true" focusable="false">${petalShape(day)}</svg>`;

/** The big petal of the day scene: outline, fill and hatch only. */
export const bigPetalMarkup = day => `<svg class="d-big-petal" viewBox="${viewBox}" aria-hidden="true" focusable="false">${petalShape({ ...day, isSelected: false }, '-big')}</svg>`;
