// garden/flower-markup.js — markup and facts of the flower scene (one month as half a flower).
// ─────────────────────────────────────────────
// Pure. A petal's tone and marks come only from what the user recorded (bleeding by
// intensity, her own mark, a temperature, the mucus sensation); today, the cycle start and
// the days still to come are calendar facts. No verdicts, no predictions. Every word is
// escaped. The markup is drawn at rest (the arc on the selected day); flower-scene.js then
// moves the same elements through their transform attributes.

import { t, getLocale } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { OBSERVATION_LABELS } from '../ui/observation-labels.js';
import { ARC, petalPlace, pointAt, petalPath, labelAnchor } from './flower-arc.js';
import { dayOptionLabel } from './petal-art.js';
import { formatTemperature, bleedingWords } from './petal-slip.js';
import { BLOOM_ART } from './bloom-art.js';

const f1 = value => Math.round(value * 10) / 10;
const DROPS = { 'bleed-heavy': 3, 'bleed-medium': 2, 'bleed-light': 1 };
const MUCUS = { dry: 1, moist: 2, wet: 3 };
// Distances of the petal content from the tip, at scale 1.
const AT = { number: 48, cycle: 90, temp: 134, mark: 176, mucus: 206 };
export const PETAL_D = petalPath();
const RIB_D = `M0 -40L0 ${-ARC.length + 200}`;
const GHOSTS = 3;

/** The colour tone of a petal, from recorded data only. Bleeding wins over the user's mark. */
export function petalTone(day) {
  if (day.isFuture) return 'future';
  if (day.bleeding === 'menstruation') return `bleed-${['heavy', 'light'].includes(day.intensity) ? day.intensity : 'medium'}`;
  if (day.bleeding === 'spotting') return 'spotting';
  if (day.userMark) return 'mark';
  return day.hasRecord ? 'recorded' : 'empty';
}

/** The mucus symbol: 1 dry (a line), 2 moist (a wave), 3 wet (two waves), 0 none. */
export const mucusLevel = entry => MUCUS[entry?.sensation] ?? 0;

/** What one petal shows. */
export function petalFacts(day, entry) {
  const tone = petalTone(day);
  return {
    tone,
    number: String(day.day),
    cycleDay: day.cycleDay == null ? '' : `d${day.cycleDay}`,
    temp: day.isFuture ? '' : day.hasTemp ? formatTemperature(day.temp) : '–',
    drops: DROPS[tone] ?? 0,
    spotting: tone === 'spotting',
    mucus: day.isFuture ? 0 : mucusLevel(entry),
    isToday: day.isToday,
    isStart: day.isCycleStart,
    hatch: tone === 'mark',
  };
}

// Intl formatters are slow to build; the label is rebuilt on every selection change.
const formatters = new Map();
const formatter = (options) => {
  const key = `${getLocale()}|${JSON.stringify(options)}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(getLocale(), options));
  return formatters.get(key);
};
const dateParts = (key, options) => Object.fromEntries(formatter(options)
  .formatToParts(new Date(`${key}T12:00:00`)).map(part => [part.type, part.value]));

/** The big label beside the selected petal: cycle and day, date words, recorded summary. */
export function selectedLabel(day, entry) {
  const parts = [];
  if (day.isFuture) parts.push(t('nothing recorded yet'));
  else {
    if (day.hasTemp) parts.push(`${t('temperature|summary')} ${formatTemperature(day.temp)}${entry?.measurementTime ? ` ${t('at|time')} ${entry.measurementTime}` : ''}`);
    else parts.push(t('temperature not recorded'));
    const bleeding = day.bleeding ? bleedingWords(entry ?? { bleeding: day.bleeding }) : null;
    if (bleeding) parts.push(bleeding);
    const sensation = OBSERVATION_LABELS.sensation[entry?.sensation];
    if (entry?.sensation && sensation) parts.push(`${t('mucus|summary')}: ${t(sensation).toLocaleLowerCase(getLocale())}`);
    if (day.userMark) parts.push(t('your mark'));
    if (day.isCycleStart) parts.push(t('cycle start'));
  }
  const { month } = dateParts(day.key, { day: 'numeric', month: 'long' });
  const { weekday } = dateParts(day.key, { weekday: 'long' });
  return {
    key: day.key,
    cycle: day.cycle == null ? '' : String(day.cycle).padStart(2, '0'),
    cycleDay: day.cycleDay == null ? '' : String(day.cycleDay).padStart(3, '0'),
    number: String(day.day),
    month,
    weekday,
    summary: parts.join(' · '),
    action: t(day.isFuture ? 'Write the day' : 'Open the petal'),
    isToday: day.isToday,
  };
}

const TODAY_TAG = word => `<g class="d-fp-tagmark"><path d="M-23 -10H19L23 -4L19 10H-23L-19 0Z"/><text y="4" letter-spacing="1.4">${escapeHtml(word.toLocaleUpperCase(getLocale()))}</text></g>`;
const padded = value => {
  const lead = value.match(/^0*/)[0];
  return `<span class="d-fl-pad" aria-hidden="true">${lead}</span>${escapeHtml(value.slice(lead.length))}`;
};

/** The label content; replaced whenever the selection changes. */
export function petalLabelMarkup(label) {
  const tag = label.isToday ? `<svg class="d-fl-tag" viewBox="-25 -11 50 22" aria-hidden="true" focusable="false">${TODAY_TAG(t('today'))}</svg>` : '';
  const cycle = label.cycle
    ? `<span>${escapeHtml(t('cycle', 'status'))} <span class="d-fl-num">${padded(label.cycle)}</span> · ${escapeHtml(t('day', 'status'))} <span class="d-fl-num">${padded(label.cycleDay)}</span></span>`
    : '';
  return `<div class="d-flower-label-inner">`
    + `<div class="d-fl-title"><p class="d-fl-cap d-cap">${tag}${cycle}</p>`
    + `<p class="d-fl-date"><span class="d-fl-day">${escapeHtml(label.number)}.</span><span class="d-fl-month">${escapeHtml(label.month.toLocaleUpperCase(getLocale()))}</span></p></div>`
    + `<div class="d-fl-info"><p class="d-fl-weekday">${escapeHtml(label.weekday)}</p>`
    + `<p class="d-fl-summary">${escapeHtml(label.summary)}</p>`
    + `<button type="button" class="d-flower-open d-underlay" data-action="open-day" data-day="${escapeHtml(label.key)}">${escapeHtml(label.action)} <span aria-hidden="true">›</span></button>`
    + '</div></div>';
}

// ─── geometry → transform attributes (shared with flower-scene.js) ───

const along = (place, distance) => pointAt(place.angle, place.tip - distance * place.scale);
const at = ([x, y], scale = 1) => `translate(${f1(x)} ${f1(y)})${scale === 1 ? '' : ` scale(${scale.toFixed(3)})`}`;

/** Transform attributes of one petal's parts at a place. */
export function petalTransforms(place) {
  const [bx, by] = pointAt(place.angle, place.base);
  return {
    body: `translate(${f1(bx)} ${f1(by)}) rotate(${(place.angle + 90).toFixed(2)}) scale(${place.scale.toFixed(3)})`,
    number: at(along(place, AT.number), place.scale),
    cycle: at(along(place, AT.cycle), place.scale),
    temp: at(along(place, AT.temp), place.scale),
    mark: at(along(place, AT.mark), place.scale),
    mucus: at(along(place, AT.mucus), place.scale),
    tag: at(pointAt(place.angle, place.tip + 26)),
  };
}

/** Ghost petal `j` (1 = the last day) of the previous month, before day 1. */
export function ghostPlace(j, position, selected) {
  const angle = petalPlace(-j, position, selected).angle - 4;
  const scale = 0.74;
  const base = ARC.base + 6;
  const tip = base + ARC.length * scale;
  const [bx, by] = pointAt(angle, base);
  return {
    angle,
    body: `translate(${f1(bx)} ${f1(by)}) rotate(${(angle + 90).toFixed(2)}) scale(${scale})`,
    number: at(pointAt(angle, tip - 46)),
    word: pointAt(angle, tip + 18),
    opacity: Math.max(0, Math.min(1, (angle + 140) / 30)) * 0.85,
  };
}

/** The next month's bud, after the last day. */
export function budPlace(count, position, selected) {
  const angle = petalPlace(count, position, selected).angle + 5;
  return {
    angle,
    body: `${at(pointAt(angle, ARC.base + 10))} rotate(${(angle + 90).toFixed(2)})`,
    word: pointAt(angle, ARC.base + 330),
    shown: angle < 32,
  };
}

/** The brush swathe under the selected petal: rotation, then length and height. */
export function brushTransforms(place) {
  const start = ARC.base - 40;
  const length = place.tip + 190 - start;
  const height = 96 + 70 * place.scale;
  return {
    turn: `translate(${ARC.cx} ${ARC.cy}) rotate(${place.angle.toFixed(2)})`,
    size: `translate(${start} ${f1(-height / 2)}) scale(${(length / 1000).toFixed(4)} ${(height / 100).toFixed(3)})`,
  };
}

/** One tick of the ring per day (and three before day 1), turning with the arc. */
export const tickTurn = angle => `translate(${ARC.cx} ${ARC.cy}) rotate(${angle.toFixed(2)})`;
export const discTurn = position => `translate(${ARC.cx} ${ARC.cy}) rotate(${(-position * ARC.step * 0.5).toFixed(2)})`;

// ─── markup ───

const dropPath = (x, z) => `M${f1(x)} ${f1(-6 * z)}C${f1(x + 4 * z)} ${f1(-z)} ${f1(x + 4 * z)} ${f1(4 * z)} ${f1(x)} ${f1(4 * z)}`
  + `C${f1(x - 4 * z)} ${f1(4 * z)} ${f1(x - 4 * z)} ${f1(-z)} ${f1(x)} ${f1(-6 * z)}Z`;
const wave = y => `M-9 ${y}q4.5 -5 9 0t9 0`;
const MUCUS_D = { 1: 'M-7 0H7', 2: wave(0), 3: `${wave(-3.5)}${wave(3.5)}` };

function petalMarkup(day, entry, index, selected, tabStop) {
  const facts = petalFacts(day, entry);
  const place = petalPlace(index, selected, selected);
  const tr = petalTransforms(place);
  const classes = ['d-fp', facts.tone];
  if (facts.isStart) classes.push('is-start');
  if (facts.isToday) classes.push('is-today');
  if (index === selected) classes.push('is-selected');
  if (place.angle < ARC.visibleFrom || place.angle > ARC.visibleTo) classes.push('is-off');
  const z = 0.95;
  const drops = Array.from({ length: facts.drops }, (_, k) => dropPath((k - (facts.drops - 1) / 2) * 11 * z, z)).join('');
  const mark = drops ? `<path class="d-fp-drops" d="${drops}"/>` : facts.spotting ? '<circle class="d-fp-spot" r="3.8"/>' : '';
  return `<g class="${classes.join(' ')}" role="option" tabindex="${index === tabStop ? 0 : -1}" data-day="${day.key}" data-index="${index}"`
    + ` aria-selected="${index === selected}"${day.isToday ? ' aria-current="date"' : ''} aria-label="${escapeHtml(dayOptionLabel(day))}">`
    + `<g class="d-fp-body" transform="${tr.body}"><path class="d-fp-shadow" d="${PETAL_D}" transform="translate(-7 5)"/>`
    + `<path class="d-fp-shape" d="${PETAL_D}"/><path class="d-fp-hatch" d="${PETAL_D}"/><path class="d-fp-rib" d="${RIB_D}"/>`
    + '<rect class="d-fp-start" x="-16" y="-34" width="32" height="5"/></g>'
    + `<g class="d-fp-number" transform="${tr.number}"><circle class="d-fp-ring" r="23"/><text>${facts.number}</text></g>`
    + `<g class="d-fp-cycle" transform="${tr.cycle}"><text letter-spacing="1">${facts.cycleDay}</text></g>`
    + `<g class="d-fp-temp" transform="${tr.temp}"><text>${escapeHtml(facts.temp)}</text></g>`
    + `<g class="d-fp-mark" transform="${tr.mark}">${mark}</g>`
    + `<g class="d-fp-mucus" transform="${tr.mucus}">${facts.mucus ? `<path d="${MUCUS_D[facts.mucus]}"/>` : ''}</g>`
    + `<g class="d-fp-tag" transform="${tr.tag}">${facts.isToday ? TODAY_TAG(t('today')) : ''}</g>`
    + '</g>';
}

const monthDate = key => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1);
const monthWords = (key, options) => new Intl.DateTimeFormat(getLocale(), options).format(monthDate(key));

const BUD = '<path class="d-fb-stem" d="M0 0C6 -60 -6 -120 0 -170"/>'
  + '<path class="d-fb-core" d="M0 -160C-26 -190 -30 -250 0 -300C30 -250 26 -190 0 -160Z"/>'
  + '<path class="d-fb-sepals" d="M0 -164C-40 -184 -48 -232 -14 -272C-20 -230 -14 -196 0 -164ZM0 -164C40 -184 48 -232 14 -272C20 -230 14 -196 0 -164Z"/>'
  + '<path class="d-fb-calyx" d="M-16 -160C-8 -150 8 -150 16 -160L8 -168L-8 -168Z"/>';

const LEGEND = [
  ['bleed', 'bleeding|legend', '<path d="M-9 0C-5-4 4-5 9 0C4 5-5 4-9 0Z"/>'],
  ['mark', 'your mark', '<path d="M-9 0C-5-4 4-5 9 0C4 5-5 4-9 0Z"/>'],
  ['mucus', 'mucus|legend', '<path d="M-9 1q4.5 -6 9 0t9 0"/>'],
  ['future', 'still to come', '<path d="M-9 0C-5-4 4-5 9 0C4 5-5 4-9 0Z"/>'],
];

/**
 * The whole flower scene of a month model (month-flower-model.js). `entries` are the map
 * records (for the mucus symbol and the summary); `previous` { monthKey, days } and `next`
 * { monthKey } are the neighbour months at the arc ends.
 */
export function flowerSceneMarkup(model, { entries = {}, previous, next } = {}) {
  const count = model.days.length;
  const selected = Math.max(0, model.selectedIndex >= 0 ? model.selectedIndex : model.todayIndex);
  const petals = model.days.map((day, index) => petalMarkup(day, entries[day.key], index, selected, selected)).join('');
  const ticks = [];
  for (let index = -3; index < count; index += 1) {
    const big = model.days[index]?.isCycleStart;
    const angle = petalPlace(index, selected, selected).angle - (index < 0 ? 4 : 0);
    ticks.push(`<g class="d-ft${big ? ' is-start' : ''}" data-index="${index}" transform="${tickTurn(angle)}"><line x1="600" x2="${big ? 640 : 612}"/></g>`);
    if (big) {
      const [x, y] = pointAt(angle, 662);
      ticks.push(`<text class="d-ft-label" data-index="${index}" x="${f1(x)}" y="${f1(y)}">${String(model.days[index].cycle).padStart(2, '0')}</text>`);
    }
  }
  const ghosts = Array.from({ length: GHOSTS }, (_, k) => {
    const g = ghostPlace(k + 1, selected, selected);
    return `<g class="d-fp-ghost" data-ghost="${k + 1}" opacity="${g.opacity.toFixed(2)}"><path d="${PETAL_D}" transform="${g.body}"/>`
      + `<text transform="${g.number}">${previous.days - k}.</text></g>`;
  }).join('');
  const ghostWord = ghostPlace(2, selected, selected);
  const bud = budPlace(count, selected, selected);
  const brush = brushTransforms(petalPlace(selected, selected, selected));
  const anchor = labelAnchor(petalPlace(selected, selected, selected));
  const tone = petalTone(model.days[selected]);
  const brushes = [0, 1].map(k => `<g class="d-fbrush${k ? ' is-idle' : ''}${tone.startsWith('bleed') || tone === 'spotting' ? ' is-teal' : ''}" transform="${brush.turn}">`
    + `<g class="d-fbrush-paint"><g transform="${brush.size}">`
    + '<path d="M0 12C200 2 520 8 820 4C880 2 930 10 962 6L948 22L1000 30L958 44L990 58L944 70L972 86L900 92C640 98 300 96 0 92Z"/>'
    + '<path class="d-fbrush-flick" d="M80 98L380 101M460 -1L700 -3M560 99L760 101"/></g></g></g>').join('');
  const chip = (direction, key) => {
    const word = monthWords(key, { month: 'long', year: 'numeric' });
    const text = direction < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(word)}` : `${escapeHtml(word)} <span aria-hidden="true">›</span>`;
    const label = `${t(direction < 0 ? 'Previous month' : 'Next month')}: ${word}`;
    return `<foreignObject class="d-flower-chip-slot is-hidden" data-chip="${direction}" x="0" y="0" width="320" height="64">`
      + `<button type="button" class="d-flower-chip d-underlay" data-month-step="${direction}" aria-label="${escapeHtml(label)}">${text}</button></foreignObject>`;
  };
  const word = monthWords(model.monthKey, { month: 'long' });
  const monthName = word.charAt(0).toLocaleUpperCase(getLocale()) + word.slice(1);
  const legend = LEGEND.map(([kind, key, path]) => `<li class="is-${kind}"><svg viewBox="-11 -7 22 14" aria-hidden="true" focusable="false">${path}</svg>${escapeHtml(t(...key.split('|')))}</li>`).join('');
  const listLabel = `${t('Days of the month')}`;
  return `<section class="d-flower" aria-labelledby="dFlowerTitle">
    <header class="d-flower-head">
      <button type="button" class="d-flower-back d-underlay" data-action="garden" aria-label="${escapeHtml(t('Back to the garden'))}">
        <svg viewBox="0 0 26 16" aria-hidden="true" focusable="false"><path d="M25 8H4M10 1L3 8L10 15"/></svg>${escapeHtml(t('Garden'))}
      </button>
      <h2 class="d-flower-title" id="dFlowerTitle"><span class="d-flower-title-month">${escapeHtml(monthName)}</span> <span class="d-flower-title-year">${escapeHtml(model.monthKey.slice(0, 4))}</span></h2>
    </header>
    <svg class="d-flower-art" viewBox="0 0 1440 900" preserveAspectRatio="xMinYMid meet" focusable="false">
      <defs>
        <pattern id="d-fp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-fp-hatch-line" d="M0 0V6"/></pattern>
      </defs>
      <g class="d-flower-ground" aria-hidden="true">
        <path class="d-fg-slab" d="M1250 0L3200 0L3200 900L930 900Z"/>
        <path class="d-fg-slab-deep" d="M1316 0L3200 0L3200 900L1006 900Z"/>
        <line class="d-fg-line" x1="1254" y1="-10" x2="924" y2="910"/>
        <circle class="d-fg-ring" cx="${ARC.cx}" cy="${ARC.cy}" r="600"/>
        <circle class="d-fg-ring is-dotted" cx="${ARC.cx}" cy="${ARC.cy}" r="660"/>
        <circle class="d-fg-ring is-dashed" cx="${ARC.cx}" cy="${ARC.cy}" r="1010"/>
        <path class="d-fg-line" d="M760 96L1000 96"/>
      </g>
      <g class="d-flower-stem" aria-hidden="true">
        <path class="d-fs-stem" d="M262 910C236 880 196 868 150 862"/>
        <path class="d-fs-leaf-shadow" d="M232 884C300 846 380 850 452 892C380 902 300 902 232 884Z" transform="translate(-6 6)"/>
        <path class="d-fs-leaf" d="M232 884C300 846 380 850 452 892C380 902 300 902 232 884ZM232 884L420 890"/>
      </g>
      <g class="d-flower-ticks" aria-hidden="true">${ticks.join('')}</g>
      <g class="d-flower-brushes" aria-hidden="true">${brushes}</g>
      <g class="d-flower-ghosts" aria-hidden="true">${ghosts}
        <text class="d-fp-ghost-word" x="${f1(ghostWord.word[0] + 6)}" y="${f1(ghostWord.word[1])}" opacity="${ghostWord.opacity.toFixed(2)}">${escapeHtml(monthWords(previous.monthKey, { month: 'long' }))}</text>
      </g>
      <g class="d-flower-bud${bud.shown ? '' : ' is-off'}" aria-hidden="true"><g class="d-fb" transform="${bud.body}">${BUD}</g>
        <text class="d-fb-word" x="${f1(bud.word[0] + 6)}" y="${f1(bud.word[1] - 6)}">${escapeHtml(monthWords(next.monthKey, { month: 'long' }))}</text>
      </g>
      <g class="d-flower-petals" role="listbox" aria-label="${escapeHtml(listLabel)}" aria-orientation="horizontal">${petals}</g>
      <g class="d-flower-disc" aria-hidden="true" transform="${discTurn(selected)}">${BLOOM_ART}</g>
      <foreignObject class="d-flower-label" x="${f1(anchor.x)}" y="${f1(anchor.y - 300)}" width="780" height="560">
        <div class="d-flower-label-box">${petalLabelMarkup(selectedLabel(model.days[selected], entries[model.days[selected].key]))}</div>
      </foreignObject>
      ${chip(-1, previous.monthKey)}${chip(1, next.monthKey)}
    </svg>
    <ul class="d-flower-legend" aria-label="${escapeHtml(t('Petal legend'))}">${legend}</ul>
  </section>`;
}
