// garden/chart/chart-model.js — what the Variant D chart of one month shows. Pure.
// ─────────────────────────────────────────────
// The chart of an open month shows whole cycles: from the start of the cycle the month begins
// in to the end of the cycle it ends in. Days after the last record up to the month's end are
// blank columns, so the month is always shown to its last day. The temperature range fits the
// shown readings (never wider than the classic scale) and every geometry answer below works in
// the chart's own coordinates: x from the first shown day, y from the top of the plot.
// Nothing here evaluates the cycle: coverlines, markers and marks are only drawn where the user
// placed them.

import { ISO_DATE_KEY_LENGTH, MILLISECONDS_PER_DAY } from '../../date-utils.js';

export const TEMP_STEP = 0.05;
/** The classic chart scale; readings outside it are drawn as overflow arrows. */
export const SCALE = Object.freeze({ min: 36.0, max: 37.4 });
/** The narrowest range shown, in °C. */
export const MIN_SPAN = 1.0;

const PRECISION = 100;
const round = value => Math.round(value * PRECISION) / PRECISION;
const dayNumber = key => Date.parse(`${key}T12:00:00Z`) / MILLISECONDS_PER_DAY;
const keyOf = number => new Date(number * MILLISECONDS_PER_DAY).toISOString().slice(0, ISO_DATE_KEY_LENGTH);

/** The last day ("YYYY-MM-DD") of `month` ("YYYY-MM"). */
export function monthEnd(month) {
  const [year, index] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(year, index, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Whole days from `from` to `to` (keys). */
export const dayOffset = (from, to) => Math.round(dayNumber(to) - dayNumber(from));

/** The day `delta` days after `key`. */
export const shiftKey = (key, delta) => keyOf(Math.floor(dayNumber(key)) + delta);

function cycleRun(columns, index) {
  const id = columns[index].cycleId;
  let start = index;
  let end = index;
  while (start > 0 && columns[start - 1].cycleId === id) start -= 1;
  while (end < columns.length - 1 && columns[end + 1].cycleId === id) end += 1;
  return { start, end };
}

/**
 * The column indices `{ start, end }` the chart of `month` shows: whole cycles from the one
 * the month begins in to the one it ends in. A month after the records shows the last cycle, a
 * month before them the first. Null without columns.
 */
export function monthWindow(columns, month) {
  if (!columns.length) return null;
  const first = `${month}-01`;
  const last = monthEnd(month);
  const inside = columns.flatMap((column, index) => (column.key >= first && column.key <= last ? [index] : []));
  if (!inside.length) {
    const index = columns[0].key > last ? 0 : columns.length - 1;
    return cycleRun(columns, index);
  }
  return { start: cycleRun(columns, inside[0]).start, end: cycleRun(columns, inside.at(-1)).end };
}

/** An empty column for a day without a record (after the last record, or on an empty map). */
export function blankColumn(key, model) {
  return {
    key,
    date: new Date(`${key}T00:00:00`),
    cycleId: model.cycleId(key),
    cycleDay: model.cycleDay(key),
    temp: null,
    tempFactors: '',
    tempFactorsOther: '',
    measurementTime: '',
    timeAdjustment: 0,
    adjustedTemp: null,
    bleeding: 'none',
    bleedingIntensity: '',
    sensation: '',
    stretch: false,
    visible: false,
    consistency: '',
    color: '',
    sediment: false,
    cervixFirmness: '',
    cervixHeight: '',
    cervixOpenness: '',
    sex: false,
    other: '',
    isFertile: model.isFertile(key),
    isPeak: false,
    markers: { bbt: { value: '', pointType: 'temp' }, mucus: { value: '', pointType: 'temp' }, cervix: { value: '', pointType: 'temp' } },
    blank: true,
  };
}

/**
 * The columns of the month's chart, renumbered from 0. Days after the last record up to the
 * month's last day are blank columns; an empty map shows the month itself.
 */
export function monthColumns(columns, month, model) {
  const end = monthEnd(month);
  const range = monthWindow(columns, month);
  const shown = range ? columns.slice(range.start, range.end + 1) : [];
  const last = shown.at(-1)?.key;
  const blanks = [];
  if (!last) for (let key = `${month}-01`; key <= end; key = shiftKey(key, 1)) blanks.push(blankColumn(key, model));
  else if (last < end && last === columns.at(-1).key) {
    for (let key = shiftKey(last, 1); key <= end; key = shiftKey(key, 1)) blanks.push(blankColumn(key, model));
  }
  return [...shown, ...blanks].map((column, index) => ({ ...column, index }));
}

/** The cycle number of the day `key` (1 from the first recorded start), or null before it. */
export const cycleNumber = (key, starts) => starts.findLastIndex(start => start <= key) + 1 || null;

/** The cycle numbers shown, in order, without repeats. */
export function shownCycles(columns, starts) {
  return [...new Set(columns.map(column => cycleNumber(column.key, starts)).filter(number => number != null))];
}

/**
 * The temperature range of the plot `{ min, max }` (cell temperatures, both shown): the shown
 * values with 0.1 °C to spare, at least MIN_SPAN wide and never beyond the classic scale.
 */
export function temperatureRange(values) {
  const inScale = values.filter(value => Number.isFinite(value) && value >= SCALE.min && value <= SCALE.max);
  if (!inScale.length) return { min: 36.2, max: round(36.2 + MIN_SPAN) };
  let min = Math.max(SCALE.min, Math.floor(round(Math.min(...inScale) - 0.1) * 10) / 10);
  let max = Math.min(SCALE.max, Math.ceil(round(Math.max(...inScale) + 0.1) * 10) / 10);
  // Widen around the readings, a tenth above, then a tenth below, until the span is reached.
  for (let turn = 0; round(max - min) < MIN_SPAN && turn < 40; turn += 1) {
    if (turn % 2 === 0 && max < SCALE.max) max = round(max + 0.1);
    else if (min > SCALE.min) min = round(min - 0.1);
    else if (max < SCALE.max) max = round(max + 0.1);
  }
  return { min: round(min), max: round(max) };
}

/** Every temperature the plot must hold: readings, adjusted readings, crossed cells and coverlines. */
export function rangeValues(columns, entries, coverline = {}, crossDraft = null) {
  const values = [];
  for (const column of columns) {
    if (column.temp != null) values.push(column.temp);
    if (column.adjustedTemp != null) values.push(column.adjustedTemp);
    const crossed = crossDraft ? crossDraft[column.key] : entries[column.key]?.crossedChartTemps;
    if (Array.isArray(crossed)) values.push(...crossed);
  }
  if (coverline.horizontalTemp != null) values.push(coverline.horizontalTemp);
  return values;
}
