// garden/meadow/meadow-words.js — the words the meadow shows, from the model. Pure.
// ─────────────────────────────────────────────
// Dates and month names come from Intl in the reader's language; every other word goes
// through t(). Nothing here judges a day: facts only repeat what the user recorded.

import { t, getLocale } from '../../i18n.js';
import { formatTemperature } from '../petal-slip.js';
import { OBSERVATION_LABELS } from '../../ui/observation-labels.js';

const date = key => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10) || 1));
const words = (key, options) => new Intl.DateTimeFormat(getLocale(), options).format(date(key));
const capital = text => (text ? text[0].toLocaleUpperCase(getLocale()) + text.slice(1) : text);

/** "Prosinec": a month's name standing alone. */
export const monthTitle = monthKey => capital(words(`${monthKey}-01`, { month: 'long' }));

/** "prosince": the month as it follows a day number (genitive where the language has one). */
export function monthAfterDay(dayKey) {
  const parts = new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'long' }).formatToParts(date(dayKey));
  return parts.find(part => part.type === 'month')?.value ?? '';
}

/** "středa". */
export const weekday = dayKey => words(dayKey, { weekday: 'long' });

/** "Středa 16. prosince 2026". */
export const longDate = dayKey => capital(words(dayKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

/** "15. 12.": a short date without the year. */
export const shortDate = dayKey => words(dayKey, { day: 'numeric', month: 'numeric' });

/** "cyklus 7 · den 15", or '' before the first cycle. */
export const cycleWords = day => (day?.cycle == null || day.isFuture ? '' : `${t('cycle', 'status')} ${day.cycle} · ${t('day', 'status')} ${day.cycleDay}`);

/** What a month says in the garden's info block. */
export function monthFacts(month) {
  const past = month.days.filter(day => !day.isFuture);
  const recorded = past.filter(day => day.hasRecord);
  const last = recorded.at(-1) ?? null;
  const cycles = [...new Set(past.map(day => day.cycle).filter(cycle => cycle != null))];
  return { recorded: recorded.length, lastKey: last?.key ?? null, cycle: cycles.at(-1) ?? null };
}

/**
 * The facts of one day under its headline: each { text, kind } with kind '' | 'bleed' | 'mark'.
 * `entry` is the stored record of the day.
 */
export function dayFacts(day, entry) {
  if (day.isFuture) return [{ text: t('still to come'), kind: '' }];
  if (!day.hasRecord) return [{ text: t('nothing recorded yet'), kind: '' }];
  const facts = [{ text: day.temp != null ? `${t('temperature', 'summary')} ${formatTemperature(day.temp)} °C` : t('temperature not recorded'), kind: '' }];
  if (day.bleeding) facts.push({ text: t('bleeding', 'legend'), kind: 'bleed' });
  const sensation = OBSERVATION_LABELS.sensation[entry?.sensation];
  if (entry?.sensation && sensation) facts.push({ text: `${t('mucus', 'summary')}: ${t(sensation).toLocaleLowerCase(getLocale())}`, kind: '' });
  if (day.userMark) facts.push({ text: t('your mark'), kind: 'mark' });
  return facts;
}

/** What a screen reader hears for one petal: the date, the cycle day and what was recorded. */
export const dayLabel = (day, entry) => [longDate(day.key), cycleWords(day), ...dayFacts(day, entry).map(fact => fact.text)]
  .filter(Boolean).join(', ');
