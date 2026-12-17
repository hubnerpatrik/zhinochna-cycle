// garden/garden-model.js — what the garden scene shows about each month. Pure.
// ─────────────────────────────────────────────
// Every month of the active map becomes a flower: its days as petals coloured from recorded
// data only (bleeding by intensity, the user's own mark, recorded, not recorded, still to
// come), its recorded counts up to today, the cycle starts that fall in it and the cycles
// that touch it. Nothing here predicts, scores or advises.

import { t, getLocale } from '../i18n.js';
import { cycleModel } from '../cycle-model.js';
import { formatDateKey, getDaysInMonth } from '../date-utils.js';
import { neighbourMonth } from '../shell/scene-route.js';
import { monthFlower } from './month-flower-model.js';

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

/** English singular and plural of every counted phrase; N is the number. */
export const COUNT_FORMS = Object.freeze({
  recorded: ['recorded N day', 'recorded N days'],
  bleeding: ['N day of bleeding', 'N days of bleeding'],
  marks: ['N day with your mark', 'N days with your mark'],
  cycles: ['N cycle', 'N cycles'],
});

/** "zapsáno 15 dní": the counted phrase in the reader's language and plural form. */
export function countWords(kind, count) {
  const category = new Intl.PluralRules(getLocale()).select(count);
  const [one, other] = COUNT_FORMS[kind];
  return t(category === 'one' ? one : other, category).replace('N', String(count));
}

const BLEEDING_SHADES = new Set(['heavy', 'medium', 'light']);

/** The colour class of one day's petal, from recorded data and the calendar only. */
export function petalLook(day) {
  if (day.isFuture) return 'future';
  if (day.bleeding === 'menstruation') return BLEEDING_SHADES.has(day.intensity) ? `bleed ${day.intensity}` : 'bleed';
  if (day.bleeding === 'spotting') return 'spotting';
  if (day.userMark) return 'mark';
  return day.hasRecord ? 'recorded' : 'blank';
}

const monthWords = (key, options) => new Intl.DateTimeFormat(getLocale(), options)
  .format(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1));

/**
 * The garden of one map: months oldest first (the next month last, as a bud), which month
 * opens in focus, how far scrolling may go, the title line and today's place.
 */
export function gardenScene({ entries = {}, fertileRange = null, todayKey, mapName = '' }) {
  const list = gardenMonths({ entries, fertileRange, todayKey });
  const months = list.map((item, index) => {
    const [year, month] = item.key.split('-').map(Number);
    const flower = monthFlower({ entries, fertileRange, year, month: month - 1, todayKey });
    const past = flower.days.filter(day => !day.isFuture);
    return {
      key: item.key,
      index,
      year,
      month,
      isCurrent: item.isCurrent,
      isBud: item.isBud,
      cycles: item.cycles,
      petals: flower.days.map(day => petalLook(day) + (day.isToday ? ' today' : '')),
      todayDay: flower.todayIndex + 1,
      starts: past.filter(day => day.isCycleStart).map(day => ({ day: day.day, cycle: day.cycle })),
      summary: {
        recorded: past.filter(day => day.hasRecord).length,
        bleeding: past.filter(day => day.bleeding === 'menstruation').length,
        marks: past.filter(day => day.userMark).length,
      },
    };
  });
  const current = months.findIndex(month => month.isCurrent);
  const model = cycleModel({ entries, fertileRange });
  const recorded = Object.keys(entries).filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= todayKey).sort();
  const todayMonth = monthFlower({ entries, fertileRange, year: Number(todayKey.slice(0, 4)), month: Number(todayKey.slice(5, 7)) - 1, todayKey });
  const today = todayMonth.days[todayMonth.todayIndex];
  return {
    months,
    focusIndex: Math.max(0, current),
    maxFocus: Math.max(0, current),
    mapName,
    cycleCount: model.starts.filter(key => key <= todayKey).length,
    firstKey: recorded[0] ?? null,
    today: { key: todayKey, cycle: today?.cycle ?? null, cycleDay: today?.cycleDay ?? null },
  };
}

const cycleRange = cycles => {
  if (!cycles.length) return '';
  return `${t('cycle', 'status')} ${cycles.length === 1 ? cycles[0] : `${cycles[0]}–${cycles.at(-1)}`}`;
};

/** The big label of a month: its name, year, cycles and the recorded counts. */
export function monthLabel(month) {
  const { recorded, bleeding, marks } = month.summary;
  const parts = month.isBud ? [t('nothing yet')] : [countWords('recorded', recorded)];
  if (!month.isBud && bleeding) parts.push(countWords('bleeding', bleeding));
  if (!month.isBud && marks) parts.push(countWords('marks', marks));
  return {
    name: monthWords(month.key, { month: 'long' }),
    year: String(month.year),
    cycles: cycleRange(month.cycles),
    summary: parts.join(' · '),
  };
}

const dateWords = (key, options) => new Intl.DateTimeFormat(getLocale(), options).format(new Date(`${key}T12:00:00`));

/** "7 cyklů · zápisy od 7. 6. 2026" under the map name; empty before the first record. */
export function titleLine(scene) {
  if (!scene.firstKey) return '';
  const since = `${t('entries since')} ${dateWords(scene.firstKey, { day: 'numeric', month: 'numeric', year: 'numeric' })}`;
  return [scene.cycleCount ? countWords('cycles', scene.cycleCount) : '', since].filter(Boolean).join(' · ');
}

/** "út 15. 12. · cyklus 7 · den 14" under "Zapsat dnes". */
export function todayLine(today) {
  const parts = [dateWords(today.key, { weekday: 'short', day: 'numeric', month: 'numeric' })];
  if (today.cycle != null) parts.push(`${t('cycle', 'status')} ${today.cycle}`, `${t('day', 'status')} ${today.cycleDay}`);
  return parts.join(' · ');
}

/** Two-digit month number shown before a month's name on the scene. */
export const monthNumber = month => String(month.month).padStart(2, '0');

/** A month's name above its head; the year only when it differs from today's. */
export const monthName = (month, todayKey) => monthWords(month.key, month.key.slice(0, 4) === todayKey.slice(0, 4)
  ? { month: 'long' } : { month: 'long', year: 'numeric' });
