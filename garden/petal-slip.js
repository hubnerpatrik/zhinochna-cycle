// garden/petal-slip.js — the day card beside the wheel and the detached petal view.
// ─────────────────────────────────────────────
// Read-only facts of one day, worded like the classic Day Info (observation-labels.js,
// bleeding-icons.js, the time-adjusted temperature from core.js). slipRows() and
// slipHeader() are pure; the markup functions escape every value, user notes included.

import { t, getLocale } from '../i18n.js';
import { getAdjustedTemp } from '../core.js';
import { escapeHtml } from '../views/view-utils.js';
import { OBSERVATION_LABELS } from '../ui/observation-labels.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';
import { paddedNumeral } from '../shell/status.js';

export const EMPTY = '—';

/** "36,55" in the reader's language. */
export function formatTemperature(value) {
  return new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

/** The bleeding of a day in words ("Period · Heavy", "Spotting"), or null when none is recorded. */
export function bleedingWords(entry = {}) {
  if (entry.bleeding === 'menstruation') {
    const intensity = BLEEDING_LABELS[entry.bleedingIntensity];
    return intensity && entry.bleedingIntensity !== 'spotting' ? `${t('Period')} · ${t(intensity)}` : t('Period');
  }
  if (entry.bleeding === 'spotting') return t('Spotting');
  if (entry.bleeding === 'none') return t('None');
  return null;
}

const words = (entry, fields) => fields
  .map(([field, labels, context]) => {
    const value = entry[field];
    if (value == null || value === '' || !labels[value]) return null;
    if (field === 'color' && value === 'other' && entry.colorOther) return entry.colorOther;
    return t(labels[value], context);
  })
  .filter(Boolean)
  .join(' · ');

const row = (id, label, value, extra = {}) => ({ id, label: t(label), value: value || EMPTY, muted: !value, ...extra });

/** The rows of the day card: temperature, bleeding, mucus, cervix, the user mark, the note. */
export function slipRows(entry = {}, { usualMeasurementTime = null, isFuture = false, userMark = false } = {}) {
  const data = entry ?? {};
  const temp = Number.isFinite(data.temp) ? data.temp : null;
  let tempText = null;
  let adjusted = null;
  if (temp != null) {
    tempText = `${formatTemperature(temp)} °C${data.measurementTime ? ` · ${data.measurementTime}` : ''}`;
    const value = getAdjustedTemp(temp, data.measurementTime, usualMeasurementTime);
    if (value != null) adjusted = `${t('adjusted for')} ${usualMeasurementTime} → ${formatTemperature(value)} °C`;
  }
  const note = typeof data.other === 'string' ? data.other.trim() : '';
  const rows = [
    row('temp', 'Temperature', tempText ?? (isFuture ? t('nothing yet') : null), adjusted ? { adjusted } : {}),
    row('bleeding', 'Bleeding', bleedingWords(data)),
    row('mucus', 'Mucus', words(data, [
      ['sensation', OBSERVATION_LABELS.sensation], ['consistency', OBSERVATION_LABELS.consistency], ['color', OBSERVATION_LABELS.color],
    ])),
    row('cervix', 'Cervix', words(data, [
      ['cervixFirmness', OBSERVATION_LABELS.cervixFirmness, 'cervix'], ['cervixHeight', OBSERVATION_LABELS.cervixHeight, 'cervix'],
      ['cervixOpenness', OBSERVATION_LABELS.cervixOpenness, 'cervix'],
    ])),
    row('mark', 'Mark', userMark ? t('your mark') : null),
    row('note', 'Note', note || null),
  ];
  return rows;
}

const formatParts = (date, options) => Object.fromEntries(new Intl.DateTimeFormat(getLocale(), options)
  .formatToParts(date).map(part => [part.type, part.value]));

/** The card heading of a model day: day numeral, month and weekday in words, cycle and day. */
export function slipHeader(day) {
  const date = new Date(`${day.key}T12:00:00`);
  const parts = formatParts(date, { day: 'numeric', month: 'long', weekday: 'long' });
  return {
    key: day.key,
    day: day.day,
    month: parts.month ?? '',
    weekday: parts.weekday ?? '',
    year: date.getFullYear(),
    // A day that has not happened yet gets no cycle count.
    cycle: day.isFuture ? null : day.cycle,
    cycleDay: day.isFuture ? null : day.cycleDay,
    isToday: day.isToday,
    isFuture: day.isFuture,
  };
}

const numeral = (value, digits) => {
  const { pad, digits: significant } = paddedNumeral(value, digits);
  return `<span class="d-num">${pad ? `<span class="d-pad" aria-hidden="true">${pad}</span>` : ''}${escapeHtml(significant)}</span>`;
};

function cycleLine(header) {
  if (header.cycle == null) return `<span class="d-slip-cycle d-muted">${escapeHtml(t('nothing yet'))}</span>`;
  return `<span class="d-slip-cycle"><span class="d-cap">${escapeHtml(t('cycle', 'status'))}</span>${numeral(header.cycle, 2)}`
    + `<span class="d-cap">· ${escapeHtml(t('day', 'status'))}</span>${numeral(header.cycleDay, 3)}</span>`;
}

const ADJUSTED_GLYPH = '<svg class="d-adjusted-glyph" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><rect x="1.5" y="1.5" width="9" height="9"/></svg>';

function rowsMarkup(rows) {
  return rows.map(item => `<div class="d-row" data-row="${escapeHtml(item.id)}">`
    + `<dt class="d-cap">${escapeHtml(item.label)}</dt>`
    + `<dd class="d-value${item.muted ? ' d-muted' : ''}">${escapeHtml(item.value)}</dd>`
    + (item.adjusted ? `<dd class="d-adjusted">${ADJUSTED_GLYPH}${escapeHtml(item.adjusted)}</dd>` : '')
    + '</div>').join('');
}

const todayTag = header => (header.isToday ? `<span class="d-today-chip d-cap">${escapeHtml(t('today'))}</span>` : '');

/** The day card beside the wheel (DD-Map). Not modal: a labelled section. */
export function cardMarkup({ header, rows }) {
  return `<section class="d-card" aria-labelledby="dCardTitle">
    <div class="d-card-offset" aria-hidden="true"></div>
    <div class="d-card-sheet" aria-hidden="true"></div>
    <header class="d-card-head">
      <p class="d-cap d-card-kicker">${escapeHtml(t('Petal', 'card'))}</p>
      <h2 class="d-card-title" id="dCardTitle"><span class="d-card-day">${escapeHtml(String(header.day))}</span>`
    + `<span class="d-card-sub"><span class="d-card-month">${escapeHtml(`${header.month} · ${header.weekday}`)}</span>${cycleLine(header)}</span></h2>
      ${todayTag(header)}
    </header>
    <dl class="d-rows">${rowsMarkup(rows)}</dl>
    <div class="d-card-actions">
      <button type="button" class="d-brush-button" data-action="open"><span>${escapeHtml(t('Open petal'))}</span></button>
      <button type="button" class="d-line-button" data-action="edit">${escapeHtml(t('Edit day'))}</button>
    </div>
  </section>`;
}

/** The detached petal: the day as its own screen (DD-Petal). The big petal shape is added by the view. */
export function detachedMarkup({ header, rows }) {
  return `<section class="d-detached-body" aria-labelledby="dDetachedTitle">
    <button type="button" class="d-back" data-action="close">‹ ${escapeHtml(t('Back to the flower'))}</button>
    <div class="d-detached-head">
      <p class="d-cap d-detached-kicker">${escapeHtml(t('Detached petal'))}</p>
      <h2 class="d-detached-title" id="dDetachedTitle" tabindex="-1"><span class="d-detached-day">${escapeHtml(String(header.day))}</span>`
    + `<span class="d-detached-date">${escapeHtml(`${header.month} ${header.year}`)} <i>${escapeHtml(header.weekday)}</i></span></h2>
      ${cycleLine(header)}
      ${todayTag(header)}
    </div>
    <dl class="d-rows d-detached-rows">${rowsMarkup(rows)}</dl>
    <div class="d-detached-actions">
      <button type="button" class="d-line-button" data-action="edit">${escapeHtml(t('Edit day'))}</button>
      <button type="button" class="d-text-button" data-action="close">${escapeHtml(t('Close'))}</button>
    </div>
  </section>`;
}
