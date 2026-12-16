// garden/garden-art.js — markup of the garden scene (Z-Garden-V1 "Diagonála"). Pure.
// ─────────────────────────────────────────────
// Static parts only: the positions along the rod change every frame while scrolling, so
// garden/garden-scene.js writes them as SVG attributes. A month is one group — its coil,
// rising stem, leaf and head — so it can later come away from the rod in one piece. The
// head is the gerbera placeholder (one symbol, to be swapped for the illustrator's art)
// with the month's days as data petals. The art is decoration; a list of real buttons
// carries the months for keyboards and screen readers. Every word is escaped.

import { t } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { SCENE, HEAD_UNITS, petalTurn, rodOutline } from './garden-layout.js';
import { monthLabel, titleLine, todayLine, monthNumber, monthName } from './garden-model.js';
import { rayPetalPath } from './ray-petal.js';

const round = value => Math.round(value * 100) / 100;

// The gerbera placeholder: inner ray florets, the disc with its seed dots, the eye. Painted with
// presentation attributes: page styles do not reach inside a <use> copy. Colours of d-tokens.css.
const INK = Object.freeze({ ink: '#2a2326', paper: '#fffaf2', teal: '#5f8f8b', rose: '#c98f96', blush: '#ebc0c5' });
const INNER_RAY = rayPetalPath({ length: 64, half: 13, start: 112 });
const GERBERA = '<symbol id="d-garden-gerbera" viewBox="-200 -200 400 400" overflow="visible">'
  + Array.from({ length: 26 }, (_, index) => `<g transform="rotate(${round((index * 360) / 26)})">`
    + `<path fill="${INK.blush}" transform="translate(-4 3)" d="${INNER_RAY}"/><path fill="none" stroke="${INK.ink}" stroke-width="1.2" d="${INNER_RAY}"/></g>`).join('')
  + `<circle fill="${INK.teal}" r="128" transform="translate(-7 5)"/><circle fill="${INK.paper}" stroke="${INK.ink}" stroke-width="2" r="128"/>`
  + `<circle fill="none" stroke="${INK.ink}" stroke-dasharray="2 5" r="100"/>`
  + Array.from({ length: 28 }, (_, index) => `<path fill="${INK.blush}" stroke="${INK.ink}" stroke-width="0.8" transform="rotate(${round((index * 360) / 28)})" d="${rayPetalPath({ length: 24, half: 6, start: 50 })}"/>`).join('')
  + Array.from({ length: 30 }, (_, index) => {
    const angle = (index * 137.5 * Math.PI) / 180;
    const radius = 58 + (index % 3) * 13;
    return `<circle fill="${INK.ink}" cx="${round(Math.sin(angle) * radius)}" cy="${round(-Math.cos(angle) * radius)}" r="${index % 2 ? 3 : 4}"/>`;
  }).join('')
  + `<circle fill="${INK.rose}" r="46" transform="translate(4 -3)"/><circle fill="none" stroke="${INK.ink}" stroke-width="1.5" r="46"/></symbol>`;

// One day petal of a head, in head units (outer radius 270), pointing up.
const DAY_PETAL = rayPetalPath({ length: 118, half: 17, start: 146 });
const LEAF = 'M0 0C68 -38 148 -34 220 8C148 18 68 18 0 0Z';
const BUD = '<path class="d-gb-sheath" d="M0 -160C-26 -190 -30 -250 0 -300C30 -250 26 -190 0 -160Z"/>'
  + '<path class="d-gb-petal" d="M0 -164C-40 -184 -48 -232 -14 -272C-20 -230 -14 -196 0 -164ZM0 -164C40 -184 48 -232 14 -272C20 -230 14 -196 0 -164Z"/>'
  + '<path class="d-gb-calyx" d="M-16 -160C-8 -150 8 -150 16 -160L8 -168L-8 -168Z"/>';
const BRUSH = '<path d="M0 12C200 2 520 8 820 4C880 2 930 10 962 6L948 22L1000 30L958 44L990 58L944 70L972 86L900 92C640 98 300 96 0 92Z"/>'
  + '<path class="d-gb-fray" d="M80 98L380 101M460 -1L700 -3M560 99L760 101"/>';

const defs = () => `<defs>${GERBERA}
  <path id="d-garden-day" d="${DAY_PETAL}" vector-effect="non-scaling-stroke"/>
  <pattern id="d-garden-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-garden-hatch-line" d="M0 0V6"/></pattern>
  <clipPath id="d-garden-reveal"><circle class="d-garden-reveal" cx="-40" cy="900" r="1900"/></clipPath>
</defs>`;

/** The "DNES" tag: an ink arrow-flag wide enough for the word. */
function todayTag() {
  const word = t('today');
  const half = Math.max(23, Math.round(word.length * 5.2 + 10));
  return `<g class="d-gm-today"><path d="M${-half} -10H${half - 4}L${half} -4L${half - 4} 10H${-half}L${4 - half} 0Z"/>`
    + `<text class="d-cap" y="4" text-anchor="middle">${escapeHtml(word)}</text></g>`;
}

const stemParts = '<g class="d-gm-rise"><path class="d-gm-ink"/><path class="d-gm-stem"/></g>'
  + '<g class="d-gm-front"><path class="d-gm-halo"/><path class="d-gm-ink"/><path class="d-gm-stem"/><path class="d-gm-hi"/></g>';

/** One month: its whole stem and its head (or, for the month to come, a bud). */
export function monthMarkup(month, todayKey = `${month.key}-01`) {
  const classes = ['d-gm', month.isCurrent ? 'is-current' : '', month.isBud ? 'is-bud' : ''].filter(Boolean).join(' ');
  const name = `<text class="d-gm-name" text-anchor="middle"><tspan class="d-gm-num">${monthNumber(month)}</tspan>`
    + `<tspan class="d-gm-word" dx="6">${escapeHtml(monthName(month, todayKey))}</tspan></text>`;
  if (month.isBud) {
    return `<g class="${classes}" data-index="${month.index}">${stemParts}<g class="d-gm-bud">${BUD}<circle class="d-gm-ring" cy="-230" r="110"/></g>${name}</g>`;
  }
  const count = month.petals.length;
  const turn = day => `rotate(${round(petalTurn(day, count))})`;
  const shadows = month.petals.map((_, index) => `<use href="#d-garden-day" transform="${turn(index + 1)}"/>`).join('');
  const petals = month.petals.map((look, index) => `<use href="#d-garden-day" class="d-gp ${look}" transform="${turn(index + 1)}"/>`
    + (look.startsWith('mark') ? `<use href="#d-garden-day" class="d-gp-hx" transform="${turn(index + 1)}"/>` : '')).join('');
  return `<g class="${classes}" data-index="${month.index}">${stemParts}`
    + `<g class="d-gm-leaf"><path class="d-gm-leaf-shade" transform="translate(-6 6)" d="${LEAF}"/><path class="d-gm-leaf-fill" d="${LEAF}"/>`
    + `<path class="d-gm-leaf-line" d="${LEAF}M0 0L188 6"/></g>`
    + `<g class="d-gm-head"><g class="d-gm-shadows" transform="translate(-7 5)">${shadows}</g><g class="d-gm-petals">${petals}</g>`
    + `<use href="#d-garden-gerbera" x="-200" y="-200" width="400" height="400"/><circle class="d-gm-ring" r="${HEAD_UNITS + 34}"/></g>`
    + (month.isCurrent && month.todayDay > 0 ? todayTag() : '')
    + `${name}</g>`;
}

/**
 * The parts of a month's coil that pass behind the rod. They live in a layer under the rod
 * (cheaper than masking every month), keyed by the month like its group above the rod.
 */
export const backMarkup = month => `<g class="d-gm-back${month.isBud ? ' is-bud' : ''}" data-index="${month.index}"><path class="d-gm-ink"/><path class="d-gm-stem"/></g>`;

/** The cycle starts that fall in one month: a notch across the rod, a small leaf and "C6". */
export function startsMarkup(month) {
  return `<g class="d-gs" data-index="${month.index}">${month.starts.map(start => '<g class="d-gs-start">'
    + '<path class="d-gs-leaf"/><path class="d-gs-notch-halo"/><path class="d-gs-notch"/>'
    + `<text class="d-gs-label" text-anchor="middle" dominant-baseline="central">${escapeHtml(t('C', 'cycle'))}${start.cycle}</text></g>`).join('')}</g>`;
}

/** Spoken label of a month button: name, year, cycles and the recorded counts. */
export function monthButtonLabel(month) {
  const label = monthLabel(month);
  return [`${label.name} ${label.year}`, label.cycles, label.summary].filter(Boolean).join(', ');
}

/** Inner HTML of the big label beside the hovered (or focused) month. */
export function labelMarkup(month) {
  const label = monthLabel(month);
  return `<p class="d-gl-title"><span class="d-gl-name">${escapeHtml(label.name)}</span> <span class="d-gl-year">${escapeHtml(label.year)}</span>`
    + (label.cycles ? ` <span class="d-cap d-gl-cycles">· ${escapeHtml(label.cycles)}</span>` : '') + '</p>'
    + `<p class="d-gl-summary">${escapeHtml(label.summary)}</p>`
    + `<button type="button" class="d-gl-open" data-month="${month.key}" tabindex="-1">${escapeHtml(t('Open the flower'))} <span aria-hidden="true">›</span></button>`;
}

const LEGEND = [
  ['bleed', t => t('bleeding', 'legend')],
  ['mark', t => t('your mark')],
  ['recorded', t => t('recorded', 'legend')],
  ['future', t => t('still to come')],
];

function legendMarkup(scene) {
  const lastCycle = scene.months.flatMap(month => month.starts).at(-1)?.cycle ?? 1;
  const leaf = '<path d="M-9 0C-5 -4 4 -5 9 0C4 5 -5 4 -9 0Z"/>';
  return `<ul class="d-garden-legend" aria-label="${escapeHtml(t('Legend'))}">${LEGEND.map(([look, words]) => `<li><svg class="d-gl-key ${look}" viewBox="-11 -7 22 14" aria-hidden="true" focusable="false">${leaf}</svg>${escapeHtml(words(t))}</li>`).join('')}`
    + `<li><svg class="d-gl-key start" viewBox="-7 -7 14 14" aria-hidden="true" focusable="false"><path d="M0 -7V7"/></svg>${escapeHtml(`${t('C', 'cycle')}${lastCycle} = ${t('cycle start')}`)}</li></ul>`;
}

/** The whole garden scene, without positions (garden/garden-scene.js places everything). */
export function gardenMarkup(scene) {
  const focus = scene.months[scene.focusIndex];
  const rod = rodOutline();
  const buttons = scene.months.map(month => `<li><button type="button" class="d-gm-button" data-month="${month.key}" data-index="${month.index}"`
    + ` tabindex="${month.index === scene.focusIndex ? 0 : -1}"${month.isCurrent ? ' aria-current="date"' : ''}`
    + ` aria-label="${escapeHtml(monthButtonLabel(month))}">${escapeHtml(monthLabel(month).name)} ${month.year}</button></li>`).join('');
  const title = titleLine(scene);
  const view = `viewBox="0 0 ${SCENE.width} ${SCENE.height}" preserveAspectRatio="xMidYMid slice"`;
  return `<section class="d-garden" aria-labelledby="dGardenTitle">
  <ol class="d-gm-list" aria-labelledby="dGardenTitle">${buttons}</ol>
  <svg class="d-garden-ground" ${view} aria-hidden="true" focusable="false">
    <defs><radialGradient id="d-garden-light"><stop offset="0" class="d-garden-light-in"/><stop offset="1" class="d-garden-light-out"/></radialGradient></defs>
    <ellipse class="d-garden-light" cx="760" cy="420" rx="620" ry="420"/>
    <path class="d-garden-slab" d="M1250 0L1440 0L1440 900L930 900Z"/>
    <path class="d-garden-slab-deep" d="M1316 0L1440 0L1440 900L1006 900Z"/>
    <g class="d-garden-rings"><circle class="d-gr-1"/><circle class="d-gr-2"/><circle class="d-gr-3"/></g>
  </svg>
  <svg class="d-garden-art" ${view} aria-hidden="true" focusable="false">
    ${defs()}
    <g class="d-garden-brushes"><g class="d-gb-at"><g class="d-gb">${BRUSH}</g></g><g class="d-gb-at"><g class="d-gb">${BRUSH}</g></g></g>
    <g class="d-garden-backs"></g>
    <g class="d-garden-rod" clip-path="url(#d-garden-reveal)">
      <path class="d-garden-rod-shade" transform="translate(-6 6)" d="${rod.body}"/><path class="d-garden-rod-body" d="${rod.body}"/>
      <path class="d-garden-rod-dry" d="${rod.dry}"/><path class="d-garden-rod-tail" d="${rod.tail}"/>
    </g>
    <g class="d-garden-starts"></g>
    <g class="d-garden-months"></g>
    <g class="d-garden-lead"><path/><circle r="3.5"/></g>
    <g class="d-garden-label-at"><foreignObject x="0" y="0" width="760" height="190"><div class="d-gl">${focus ? labelMarkup(focus) : ''}</div></foreignObject></g>
  </svg>
  <header class="d-garden-head">
    <p class="d-cap d-garden-kicker">${escapeHtml(t('Garden'))}</p>
    <h2 class="d-garden-map" id="dGardenTitle">${escapeHtml(scene.mapName)}</h2>
    ${title ? `<p class="d-garden-since">${escapeHtml(title)}</p>` : ''}
  </header>
  <button type="button" class="d-garden-cta" data-action="today" data-day="${escapeHtml(scene.today.key)}">`
    + `<span class="d-garden-cta-word">${escapeHtml(t('Write today'))}</span><span class="d-garden-cta-day">${escapeHtml(todayLine(scene.today))}</span></button>
  ${legendMarkup(scene)}
</section>`;
}
