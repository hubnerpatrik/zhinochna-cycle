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
import { rayPetalPath } from './ray-petal.js';

const { center: C, base: BASE } = WHEEL;
const PETAL = rayPetalPath({ length: 150, half: 13, start: C + BASE, cross: C, axis: 'right' });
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
    + `<path class="d-ps" d="${PETAL}"/><path class="d-hx" d="${PETAL}"/>`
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

// ─── the petal of the day scene (DD-Petal) ───

// A long ray petal: long and narrow, a short stalk at the base, sides nearly parallel, a rounded tip.
const BODY_SHAPE = rayPetalPath({ length: 960, half: 168, start: 20, cross: 170, axis: 'right' });
const MARK_BLOB = 'M900 156C922 148 944 154 952 170C944 186 922 192 900 184C892 176 892 164 900 156Z';
const bodyDrop = (x, y) => `M${x} ${y - 5}C${x + 3} ${y - 1} ${x + 3} ${y + 3} ${x} ${y + 3}C${x - 3} ${y + 3} ${x - 3} ${y - 1} ${x} ${y - 5}Z`;
const BODY_VEINS = ['M20 170C300 168 640 166 960 170',
  'M30 166C200 140 360 80 740 64M30 174C200 200 360 260 740 276M50 162C180 120 280 40 450 30M50 178C180 220 280 300 450 310'];

/**
 * The big petal the day lies on: a soft rose body with veins. The day's recorded data sits on it as
 * the same cues the small petal uses (drops, mark blob, temperature dot, cycle-start bar).
 */
export function petalBodyMarkup(day) {
  const drops = day.bleeding === 'menstruation' ? DROPS[day.intensity] ?? 0 : 0;
  const cues = [
    day.userMark && !day.isFuture ? `<path class="d-body-mark" d="${MARK_BLOB}"/><path class="d-body-mark-hatch" d="${MARK_BLOB}"/><circle class="d-body-mark-core" cx="922" cy="170" r="7"/>` : '',
    day.hasTemp ? '<circle class="d-body-temp" cx="330" cy="174" r="4"/>' : '',
    drops ? `<path class="d-body-drop" d="${Array.from({ length: drops }, (_, index) => bodyDrop(110 + index * 16, 176)).join('')}"/>` : '',
    day.isCycleStart ? '<rect class="d-body-start" x="36" y="154" width="4" height="32"/>' : '',
  ].join('');
  return `<svg class="d-petal-body${day.isFuture ? ' is-future' : ''}" viewBox="0 0 1000 340" aria-hidden="true" focusable="false">`
    + '<defs><linearGradient id="d-body-sheen" x1="0" x2="0" y1="0" y2="1"><stop class="d-sheen-edge" offset="0"/><stop class="d-sheen-mid" offset="0.5"/><stop class="d-sheen-edge" offset="1"/></linearGradient><pattern id="d-body-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-hatch-line" d="M0 0V6"/></pattern></defs>'
    + '<g transform="rotate(-4 500 170)">'
    + `<path class="d-body-shadow" d="${BODY_SHAPE}" transform="translate(10 12)"/><path class="d-body-fill" d="${BODY_SHAPE}"/>`
    + `<g class="d-body-veins"><path d="${BODY_VEINS[0]}"/><path d="${BODY_VEINS[1]}"/></g>${cues}</g></svg>`;
}

const LEAF = rayPetalPath({ length: 78, half: 20, start: 3, cross: 24, axis: 'right' });

/** The small petal on a neighbouring-day button, coloured by the day's own data. */
export const leafMarkup = day => `<svg class="d-leaf-shape" viewBox="0 0 84 48" aria-hidden="true" focusable="false"><g class="${petalClasses({ ...day, isToday: false, isSelected: false }).join(' ')}"><path class="d-ps" d="${LEAF}"/></g></svg>`;

const MINI_PETAL = rayPetalPath({ length: 96, half: 7, start: 28 });

/** The month as a small flower, the selected day's petal missing: the way back to the flower. */
export function miniFlowerMarkup(days, selectedKey) {
  const step = 360 / days.length;
  const selected = Math.max(0, days.findIndex(day => day.key === selectedKey));
  const petals = days.map((day, index) => (index === selected ? ''
    : `<g class="${petalClasses({ ...day, isSelected: false, isToday: false }).join(' ')}" transform="rotate(${((index - selected) * step + 59).toFixed(1)})"><path class="d-ps" d="${MINI_PETAL}"/></g>`)).join('');
  return `<svg class="d-mini-flower" viewBox="-136 -136 272 272" aria-hidden="true" focusable="false">`
    + `<circle class="d-mini-ring" r="132"/>${petals}`
    + `<path class="d-mini-gap" d="${MINI_PETAL}" transform="rotate(59)"/><circle class="d-mini-core" r="24"/>`
    + `<text class="d-mini-day" y="8" text-anchor="middle">${Number(selectedKey.slice(8))}</text></svg>`;
}
