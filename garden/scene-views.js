// garden/scene-views.js — markup of the garden and flower scenes.
// ─────────────────────────────────────────────
// Phase A placeholders for the visual scenes to come: real buttons in reading order, each
// with the coloured hover underlay (`.d-underlay`). Pure; every word is escaped.

import { t, getLocale } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { cycleModel } from '../cycle-model.js';
import { formatDateKey, getDaysInMonth } from '../date-utils.js';
import { neighbourMonth } from '../shell/scene-route.js';
import { dayOptionLabel, smallPetalMarkup } from './petal-art.js';
import { formatTemperature } from './petal-slip.js';

const monthDate = key => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1);
const monthWords = (key, options) => new Intl.DateTimeFormat(getLocale(), options).format(monthDate(key));

/**
 * The months of a map, oldest first: from the first recorded month to this month, plus the
 * next month as a bud. Each names the cycles that touch it (recorded starts only, no forecast).
 */
export function gardenMonths({ entries = {}, fertileRange = null, todayKey }) {
  const thisMonth = todayKey.slice(0, 7);
  const recorded = Object.keys(entries).filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key)).sort();
  let first = recorded[0]?.slice(0, 7) ?? thisMonth;
  if (first > thisMonth) first = thisMonth;
  const last = neighbourMonth(thisMonth, 1);
  const model = cycleModel({ entries, fertileRange });
  const months = [];
  for (let key = first; key <= last; key = neighbourMonth(key, 1)) {
    const [year, month] = key.split('-').map(Number);
    const cycles = new Set();
    for (let day = 1; day <= getDaysInMonth(year, month - 1); day += 1) {
      const dayKey = formatDateKey(new Date(year, month - 1, day));
      if (dayKey > todayKey) break;
      if (model.cycleDay(dayKey) != null) cycles.add(Number(model.cycleId(dayKey).slice('cycle-'.length)));
    }
    months.push({ key, cycles: [...cycles].sort((a, b) => a - b), isCurrent: key === thisMonth, isBud: key > thisMonth });
  }
  return months;
}

const cycleRange = cycles => {
  if (!cycles.length) return '';
  const span = cycles.length === 1 ? String(cycles[0]) : `${cycles[0]}–${cycles.at(-1)}`;
  return `${t('cycle', 'status')} ${span}`;
};

/** The garden: the map's months as a row of buttons, and "write today". */
export function gardenSceneMarkup({ months, todayKey }) {
  const items = months.map(month => {
    const name = monthWords(month.key, { month: 'long', year: 'numeric' });
    const cycles = cycleRange(month.cycles);
    const classes = `d-month-button d-underlay${month.isBud ? ' is-bud' : ''}`;
    return `<li><button type="button" class="${classes}" data-month="${month.key}"${month.isCurrent ? ' aria-current="date"' : ''}>`
      + `<span class="d-month-name">${escapeHtml(name)}</span>`
      + (cycles ? `<span class="d-month-cycles">${escapeHtml(cycles)}</span>` : '')
      + '</button></li>';
  }).join('');
  return `<section class="d-scene-body d-garden-body" aria-labelledby="dGardenTitle">
    <h2 class="d-sr-only" id="dGardenTitle">${escapeHtml(t('Months of the map'))}</h2>
    <ol class="d-garden-months">${items}</ol>
    <button type="button" class="d-brush-button d-write-today" data-action="today" data-day="${escapeHtml(todayKey)}"><span>${escapeHtml(t('Write today'))}</span></button>
  </section>`;
}

/** The flower: one month's days as petal buttons; the selected day is the one tab stop. */
export function flowerSceneMarkup(model) {
  const monthKey = model.monthKey;
  const selected = Math.max(0, model.selectedIndex >= 0 ? model.selectedIndex : model.todayIndex);
  const steps = [-1, 1].map(direction => {
    const target = neighbourMonth(monthKey, direction);
    const word = monthWords(target, { month: 'long' });
    const text = direction < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(word)}` : `${escapeHtml(word)} <span aria-hidden="true">›</span>`;
    return `<button type="button" class="d-month-step d-underlay" data-month-step="${direction}" aria-label="${escapeHtml(`${t(direction < 0 ? 'Previous month' : 'Next month')}: ${word}`)}">${text}</button>`;
  });
  const days = model.days.map((day, index) => {
    const temp = day.hasTemp ? `<span class="d-day-temp">${escapeHtml(formatTemperature(day.temp))}</span>` : '';
    return `<li><button type="button" class="d-day-button d-underlay${day.isFuture ? ' is-future' : ''}" data-day="${day.key}" data-index="${index}"`
      + ` tabindex="${index === selected ? 0 : -1}"${day.isToday ? ' aria-current="date"' : ''} aria-label="${escapeHtml(dayOptionLabel(day))}">`
      + `${smallPetalMarkup(day)}<span class="d-day-number" aria-hidden="true">${day.day}</span>${temp}</button></li>`;
  }).join('');
  return `<section class="d-scene-body d-flower-body" aria-labelledby="dFlowerTitle">
    <header class="d-flower-head">
      ${steps[0]}
      <h2 class="d-flower-title" id="dFlowerTitle">${escapeHtml(monthWords(monthKey, { month: 'long', year: 'numeric' }))}</h2>
      ${steps[1]}
    </header>
    <ol class="d-flower-days" aria-label="${escapeHtml(t('Days of the month'))}">${days}</ol>
  </section>`;
}
