// garden/spring/garden-model.js — pure derivations from records: petals, month summaries, cycle days.
// ─────────────────────────────────────────────
// Mirrors cycle-model.js: a cycle starts on a recorded menstruation day whose previous day
// is not menstruation. Nothing here predicts or scores anything.

import {
  addDays, dayDifference, dayKeysOfMonth, daysInMonth, longDateLabel, monthKeyOf,
  MONTHS_NOMINATIVE, parseMonthKey, todayKey, weekdayIndex,
} from './dates.js';

export const TONES = Object.freeze(['crimson', 'orange', 'mustard', 'lime', 'teal', 'sakura']);

/** Repo-only fields (chart annotations) that do not make a day "recorded" in the garden. */
const NON_RECORD_FIELDS = new Set(['markers', 'markerColor', 'crossedRows', 'crossedChartTemps']);

export function hasRecord(entry) {
  return Boolean(entry) && Object.keys(entry).some(field => !NON_RECORD_FIELDS.has(field));
}

export function cycleStarts(entries) {
  return Object.keys(entries)
    .sort()
    .filter(key => entries[key]?.bleeding === 'menstruation' && entries[addDays(key, -1)]?.bleeding !== 'menstruation');
}

export function cycleDayOf(dateKey, starts) {
  let last = null;
  for (const s of starts) {
    if (s <= dateKey) last = s;
    else break;
  }
  return last ? dayDifference(dateKey, last) + 1 : null;
}

const BLEEDING_LABEL = Object.freeze({ menstruation: 'period', spotting: 'spotting', none: '' });

/** Screen-reader label of a petal (English source parts; the caller translates). */
export function petalLabelParts(p) {
  const parts = [longDateLabel(p.dateKey)];
  if (p.isToday) parts.push('today');
  if (p.cycleDay) parts.push(`cycle day ${p.cycleDay}`);
  if (p.isFuture) {
    parts.push('future day');
  } else if (!p.hasRecord) {
    parts.push('no record');
  } else {
    if (p.bleeding !== 'none' && BLEEDING_LABEL[p.bleeding]) parts.push(BLEEDING_LABEL[p.bleeding]);
    if (p.temp != null) parts.push(`temperature ${p.temp.toFixed(2)} °C`);
    if (p.hasMucus) parts.push('mucus noted');
    if (p.hasCervix) parts.push('cervix noted');
    if (p.isFertile) parts.push('marked as fertile day');
    if (p.isPeak) parts.push('peak');
    if (p.sex) parts.push('intercourse');
    if (p.hasNote) parts.push('note');
  }
  return parts;
}

export function petalLabel(p) {
  return petalLabelParts(p).join(', ');
}

export function monthPetals(monthKey, entries, today = todayKey()) {
  const starts = cycleStarts(entries);
  return dayKeysOfMonth(monthKey).map((dateKey, i) => {
    const e = entries[dateKey];
    const base = {
      dateKey,
      day: i + 1,
      weekday: weekdayIndex(dateKey),
      isToday: dateKey === today,
      isFuture: dateKey > today,
      hasRecord: hasRecord(e),
      bleeding: e?.bleeding ?? 'none',
      temp: typeof e?.temp === 'number' ? e.temp : null,
      isFertile: e?.isFertile === true,
      isPeak: e?.isPeak === true,
      sex: e?.sex === true,
      hasMucus: Boolean(e && (e.sensation || e.consistency || e.color || e.stretch || e.visible || e.sediment)),
      hasCervix: Boolean(e && (e.cervixFirmness || e.cervixHeight || e.cervixOpenness)),
      hasNote: Boolean(e?.other),
      cycleDay: cycleDayOf(dateKey, starts),
    };
    return { ...base, label: petalLabel(base) };
  });
}

export function monthInfo(monthKey, entries, today = todayKey()) {
  const { year, month } = parseMonthKey(monthKey);
  const prefix = `${monthKey}-`;
  const recordedDays = Object.keys(entries).filter(k => k.startsWith(prefix) && hasRecord(entries[k])).length;
  const current = monthKeyOf(today);
  return {
    monthKey,
    year,
    month,
    nameNominative: MONTHS_NOMINATIVE[month - 1],
    nameGenitive: MONTHS_NOMINATIVE[month - 1],
    daysInMonth: daysInMonth(monthKey),
    isCurrent: monthKey === current,
    isFuture: monthKey > current,
    recordedDays,
    tone: TONES[(year * 12 + month) % TONES.length],
  };
}

/** Accessible label for a month flower (English source). */
export function monthFlowerLabel(info) {
  const name = `${info.nameNominative} ${info.year}`;
  if (info.isFuture) return `${name}, bud, month has not started yet`;
  const days = info.recordedDays === 1 ? '1 recorded day' : `${info.recordedDays} recorded days`;
  return `${name}${info.isCurrent ? ', this month' : ''}, ${days}`;
}
