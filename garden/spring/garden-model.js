// garden/spring/garden-model.js — pure derivations from records: petals, month summaries, cycle days.
// ─────────────────────────────────────────────
// Cycle starts and cycle days come from cycle-model.js, so both looks and every export
// number the days the same way. Nothing here predicts or scores anything.

import {
  addDays, addMonths, dayKeysOfMonth, daysInMonth, longDateLabel, monthKeyOf,
  MONTHS_NOMINATIVE, parseMonthKey, todayKey, weekdayIndex,
} from './dates.js';
import { t } from '../../i18n.js';
import { monthTone } from './palette.js';
import { cycleDayOf, cycleStarts } from '../../cycle-model.js';

/** Repo-only fields (chart annotations) that do not make a day "recorded" in the garden. */
const NON_RECORD_FIELDS = new Set(['markers', 'markerColor', 'crossedRows', 'crossedChartTemps']);

export function hasRecord(entry) {
  return Boolean(entry) && Object.keys(entry).some(field => !NON_RECORD_FIELDS.has(field));
}

export { cycleDayOf, cycleStarts };

const BLEEDING_LABEL = Object.freeze({ menstruation: 'period', spotting: 'spotting', none: '' });

/** Screen-reader label parts of a petal, already in the current language. */
export function petalLabelParts(p) {
  const parts = [longDateLabel(p.dateKey)];
  if (p.isToday) parts.push(t('today'));
  if (p.cycleDay) parts.push(`${t('cycle day')} ${p.cycleDay}`);
  if (p.isFuture) {
    parts.push(t('future day'));
  } else if (!p.hasRecord) {
    parts.push(t('no record'));
  } else {
    // The same things the petal draws: the classic calendar legend, nothing else.
    if (p.bleeding !== 'none' && BLEEDING_LABEL[p.bleeding]) parts.push(t(BLEEDING_LABEL[p.bleeding]));
    if (p.isFertile) parts.push(t('marked as fertile day'));
    if (p.hasFactors) parts.push(t('Influence factors'));
    if (p.sex) parts.push(t('intercourse'));
    if (p.hasNote) parts.push(t('Additional symptoms'));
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
      hasFactors: Boolean(e?.tempFactors),
      // "Additional symptoms" in the classic legend (the day's free text).
      hasNote: Boolean(String(e?.other ?? '').trim()),
      cycleDay: cycleDayOf(dateKey, starts),
    };
    return { ...base, label: petalLabel(base) };
  });
}

/**
 * Tone of the paint in every scene (blots, swathes, the month panel, labels): the calendar month
 * of the day the app is opened on, so on 24 December everything is painted in December's colours.
 * A flower's heart wears its map's founding month instead (mapInfo().hubTone).
 */
export const paintTone = (today = todayKey()) => monthTone(parseMonthKey(monthKeyOf(today)).month);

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
    tone: paintTone(today),
  };
}

/** "1 recorded day", "3 recorded days", "5 recorded days" with the language's plural forms. */
export function recordedDaysLabel(count) {
  return t(`${count} recorded ${count === 1 ? 'day' : 'days'}`);
}

// ── maps ──────────────────────────────────────────────────────────────────
// The garden line holds the person's maps (independent of the calendar), oldest first,
// and ends with a plus that creates a new map.

/** Garden line key of the plus at the end of the line (map ids never contain "+"). */
export const ADD_MAP_KEY = '+';

/** Shared-element id of a map's flower (title logo, garden head, plucked bloom). */
export const mapLayoutId = mapId => `flower-map-${mapId}`;

/** Stable small number per map id: stem bow, sway timing and brush variant. */
export function mapSeed(mapId) {
  let seed = 7;
  for (const char of String(mapId)) seed = (seed * 31 + char.charCodeAt(0)) % 9973;
  return seed;
}

/**
 * The month a map's flower shows: the current month for the active map (as the title logo
 * does), otherwise the month of its last record, or the current month when it has none.
 */
export function mapDisplayMonth(entries, { isActive, today = todayKey() } = {}) {
  const current = monthKeyOf(today);
  if (isActive) return current;
  const last = Object.keys(entries).filter(key => key <= today && hasRecord(entries[key])).sort().at(-1);
  return last ? monthKeyOf(last) : current;
}

/**
 * The month a map was founded in, which gives its flower's heart its colour: the month
 * it was created, or for an import without a date its first record, else the month it shows.
 */
export function mapFoundingMonth(map, fallback) {
  const created = String(map.createdAt ?? '');
  if (/^\d{4}-\d{2}/.test(created)) return created.slice(0, 7);
  const first = Object.keys(map.entries || {}).filter(key => hasRecord(map.entries[key])).sort()[0];
  return first ? monthKeyOf(first) : fallback;
}

/**
 * The first month of a map: the earlier of the month it was founded in and its first record
 * (an earlier day written later moves it back). Null for a map with neither.
 */
export function mapFirstMonth(map) {
  const created = String(map?.createdAt ?? '');
  const founded = /^\d{4}-\d{2}/.test(created) ? created.slice(0, 7) : null;
  const entries = map?.entries || {};
  const first = Object.keys(entries).filter(key => hasRecord(entries[key])).sort()[0];
  const recorded = first ? monthKeyOf(first) : null;
  return [founded, recorded].filter(Boolean).sort()[0] ?? null;
}

/**
 * How far the flower and the day page may walk (Patrik, 2026-12-24): back to the 1st of the month
 * before the map's first month (one empty month "before the map", where a record extends the
 * map), forward to today.
 */
export function walkBounds(firstMonth, today = todayKey()) {
  return { min: `${addMonths(firstMonth ?? monthKeyOf(today), -1)}-01`, max: today };
}

/**
 * Buds at the open flower's ends: up to `count` nearest days (the flower shows two) of the previous month (before petal 1)
 * and of the next month (after the last petal) that the walk may reach. They work like the
 * neighbouring months' grey days in the classic calendar: picking one turns the flower to it.
 */
export function neighbourBuds(monthKey, { min, max }, count = 3) {
  const first = `${monthKey}-01`;
  const last = `${monthKey}-${String(daysInMonth(monthKey)).padStart(2, '0')}`;
  const before = Array.from({ length: count }, (_, i) => addDays(first, i - count)).filter(key => key >= min);
  const after = Array.from({ length: count }, (_, i) => addDays(last, i + 1)).filter(key => key <= max);
  return { before, after };
}

/** True for a month before the map's first month: shown, but not part of the map until a record. */
export const isBeforeMap = (monthKey, firstMonth) => Boolean(firstMonth) && monthKey < firstMonth;

/** Facts about one map for its flower and caption; nothing is predicted or scored. */
export function mapInfo(map, { activeMapId = null, today = todayKey() } = {}) {
  const entries = map.entries || {};
  const isActive = map.id === activeMapId;
  const recorded = Object.keys(entries).filter(key => hasRecord(entries[key])).sort();
  const monthKey = mapDisplayMonth(entries, { isActive, today });
  return {
    id: map.id,
    name: map.name || '',
    isActive,
    isClosed: map.status === 'closed',
    monthKey,
    recordedDays: recorded.length,
    first: recorded[0] ?? null,
    last: recorded.at(-1) ?? null,
    hubTone: monthTone(parseMonthKey(mapFoundingMonth(map, monthKey)).month),
    tone: paintTone(today),
  };
}

/** One garden flower per map ({ id, name, status, createdAt, entries }), oldest first. */
export function mapFlowers(maps, { activeMapId = null, today = todayKey() } = {}) {
  return [...maps]
    .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
    .map(map => {
      const info = mapInfo(map, { activeMapId, today });
      return { key: map.id, monthKey: info.monthKey, info, petals: monthPetals(info.monthKey, map.entries || {}, today), seed: mapSeed(map.id) };
    });
}

/** A map's shown name: its own, or the translated placeholder. */
export const mapName = info => info.name || t('Untitled map');

/** Accessible label of a map flower. */
export function mapFlowerLabel(info) {
  return [mapName(info), ...(info.isActive ? [t('Active map')] : []), recordedDaysLabel(info.recordedDays)].join(', ');
}

/** "1 map", "4 maps" with the language's plural forms. */
export function mapCountLabel(count) {
  return t(`${count} ${count === 1 ? 'map' : 'maps'}`);
}

// ── small gardens ─────────────────────────────────────────────────────────
// Older maps fold by year into one small garden on the line (Patrik's notes, item 8). It is a
// view of the line only: the saved maps never change, and the unfolded years are a device
// preference (garden-folds.js).

const GROUP_PREFIX = 'year:';
/** Garden line key of a year's small garden (map ids never start with it). */
export const groupKey = year => `${GROUP_PREFIX}${year}`;
export const isGroupKey = key => String(key ?? '').startsWith(GROUP_PREFIX);

/** The year a map belongs to: the year of its last record up to today, else the year it was founded. */
export function mapYear(map, today = todayKey()) {
  const entries = map?.entries || {};
  const last = Object.keys(entries).filter(key => key <= today && hasRecord(entries[key])).sort().at(-1);
  const created = String(map?.createdAt ?? '');
  const source = last ?? (/^\d{4}/.test(created) ? created : today);
  return Number(source.slice(0, 4));
}

const byCreated = maps => [...maps].sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));

/**
 * The garden line, oldest first: [{ map } | { year, maps, open }]. Maps of a past year fold into
 * one small garden when there are at least two of them; the active map always stands on its own,
 * right after its year. An unfolded year (openYears) keeps its small garden, followed by its maps.
 */
function lineOf(maps, { activeMapId = null, openYears = [], today = todayKey() } = {}) {
  const current = Number(today.slice(0, 4));
  const sorted = byCreated(maps);
  const years = new Map();
  sorted.forEach(map => {
    if (map.id === activeMapId) return;
    const year = mapYear(map, today);
    if (year >= current) return;
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(map);
  });
  const folded = new Map([...years].filter(([, list]) => list.length >= 2));
  const line = [];
  const placed = new Set();
  sorted.forEach(map => {
    const year = map.id === activeMapId ? null : mapYear(map, today);
    const group = year !== null ? folded.get(year) : null;
    if (!group) { line.push({ map }); return; }
    if (placed.has(year)) return;
    placed.add(year);
    const open = openYears.includes(year);
    line.push({ year, maps: group, open });
    if (open) group.forEach(member => line.push({ map: member }));
  });
  return line;
}

/** Keys of the garden line (without the plus). */
export function gardenLineKeys(maps, options = {}) {
  return lineOf(maps, options).map(item => (item.map ? item.map.id : groupKey(item.year)));
}

/** The line key that stands for `key`: a map folded away is reached through its small garden. */
export function lineKeyOf(maps, key, options = {}) {
  const line = lineOf(maps, options);
  if (line.some(item => item.map?.id === key)) return key;
  const group = line.find(item => item.maps?.some(map => map.id === key));
  return group ? groupKey(group.year) : key;
}

/** The garden's flowers: one per map, and one per small garden with its members' flowers. */
export function gardenFlowers(maps, options = {}) {
  const { activeMapId = null, today = todayKey() } = options;
  const flowerOf = map => {
    const info = mapInfo(map, { activeMapId, today });
    return { key: map.id, monthKey: info.monthKey, info, petals: monthPetals(info.monthKey, map.entries || {}, today), seed: mapSeed(map.id) };
  };
  return lineOf(maps, options).map(item => {
    if (item.map) return flowerOf(item.map);
    const members = item.maps.map(flowerOf);
    const key = groupKey(item.year);
    const recorded = members.flatMap(f => [f.info.first, f.info.last]).filter(Boolean).sort();
    return {
      key,
      isGroup: true,
      year: item.year,
      open: item.open,
      members,
      petals: null,
      seed: mapSeed(key),
      info: {
        id: key,
        name: String(item.year),
        isActive: false,
        isClosed: false,
        mapCount: members.length,
        recordedDays: members.reduce((sum, f) => sum + f.info.recordedDays, 0),
        first: recorded[0] ?? null,
        last: recorded.at(-1) ?? null,
        hubTone: members.at(-1).info.hubTone,
        tone: paintTone(today),
      },
    };
  });
}

/** Accessible label of a small garden. */
export function groupFlowerLabel(flower) {
  return [flower.info.name, t('Small garden'), mapCountLabel(flower.info.mapCount), t(flower.open ? 'Unfolded' : 'Folded')].join(', ');
}
