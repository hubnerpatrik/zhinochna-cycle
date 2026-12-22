// garden/spring/dates.js — date keys and date labels (local time).
// ─────────────────────────────────────────────
// Helpers on "YYYY-MM-DD" / "YYYY-MM" strings. The name lists are English source strings
// (callers pass them through t()); the whole-date labels are already in the current language.

import { getLanguage, getLocale } from '../../i18n.js';

export const MONTHS_NOMINATIVE = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]);

/** Monday-first. */
export const WEEKDAYS = Object.freeze(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
export const WEEKDAYS_SHORT = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

const pad = n => String(n).padStart(2, '0');

export function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey() {
  return toDateKey(new Date());
}

export function monthKeyOf(dateKey) {
  return dateKey.slice(0, 7);
}

export function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function parseMonthKey(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return { year: y, month: m };
}

export function makeMonthKey(year, month) {
  const d = new Date(year, month - 1, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function addMonths(monthKey, delta) {
  const { year, month } = parseMonthKey(monthKey);
  return makeMonthKey(year, month + delta);
}

export function addDays(dateKey, delta) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function daysInMonth(monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

export function dayKeysOfMonth(monthKey) {
  return Array.from({ length: daysInMonth(monthKey) }, (_, i) => `${monthKey}-${pad(i + 1)}`);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(dateKey) {
  return (parseDateKey(dateKey).getDay() + 6) % 7;
}

export function dayDifference(a, b) {
  return Math.round((parseDateKey(a).getTime() - parseDateKey(b).getTime()) / 86_400_000);
}

/** "Friday 18 December 2026" */
export function longDateLabel(dateKey) {
  const d = parseDateKey(dateKey);
  if (getLanguage() !== 'en') return capitalise(new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d));
  return `${WEEKDAYS[weekdayIndex(dateKey)]} ${d.getDate()} ${MONTHS_NOMINATIVE[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Friday 18" (weekday and day, no month), in the current language. */
export function dayOfMonthLabel(dateKey) {
  const d = parseDateKey(dateKey);
  if (getLanguage() !== 'en') return capitalise(new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric' }).format(d));
  return `${WEEKDAYS[weekdayIndex(dateKey)]} ${d.getDate()}`;
}

/** "18 December 2026" (no weekday), in the current language. */
export function dateLabel(dateKey) {
  const d = parseDateKey(dateKey);
  if (getLanguage() !== 'en') return new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  return `${d.getDate()} ${MONTHS_NOMINATIVE[d.getMonth()]} ${d.getFullYear()}`;
}

/** "December 2026", in the current language ("Prosinec 2026"). */
export function monthLabel(monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  if (getLanguage() !== 'en') return capitalise(new Intl.DateTimeFormat(getLocale(), { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1)));
  return `${MONTHS_NOMINATIVE[month - 1]} ${year}`;
}

const capitalise = text => text.charAt(0).toLocaleUpperCase(getLocale()) + text.slice(1);
