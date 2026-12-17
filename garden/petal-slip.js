// garden/petal-slip.js — the facts of one day for the day scene (the detached petal).
// ─────────────────────────────────────────────
// Read-only facts of one day, worded like the classic Day Info (observation-labels.js,
// bleeding-icons.js, the time-adjusted temperature from core.js). slipRows() and
// slipHeader() are pure; the markup functions escape every value, user notes included.

import { t, getLocale } from '../i18n.js';
import { getAdjustedTemp } from '../core.js';
import { OBSERVATION_LABELS } from '../ui/observation-labels.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';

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

/** The rows of the day scene: temperature, bleeding, mucus, cervix, the user mark, the note. */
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
