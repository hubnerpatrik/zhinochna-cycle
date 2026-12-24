// garden/chart/chart-model.js — what the Variant D chart of one cycle shows. Pure.
// ─────────────────────────────────────────────
// The chart shows one cycle at a time: from a recorded cycle start to the day before the next
// one, so a temperature shift and its coverline never split across two pages. Days before the
// first start form their own run. A month opens the cycle that fills most of it, and a cycle
// belongs to the month it fills most. The last cycle runs on with blank columns to the
// end of the month of its last record. The temperature range fits the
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

/**
 * The map's cycles as runs of columns `{ key, start, end }` (column indices, inclusive): a run
 * opens on each recorded cycle start; days before the first start form their own run. `key` is
 * the run's first day.
 */
export function cycleRuns(columns, starts) {
  const opens = new Set(starts);
  const runs = [];
  columns.forEach((column, index) => {
    if (index === 0 || opens.has(column.key)) runs.push({ key: column.key, start: index, end: index });
    else runs.at(-1).end = index;
  });
  return runs;
}

const runLast = run => shiftKey(run.key, run.end - run.start);

/** How many days of `run` fall in `month`. */
function daysIn(run, month) {
  const from = run.key > `${month}-01` ? run.key : `${month}-01`;
  const last = runLast(run);
  const to = last < monthEnd(month) ? last : monthEnd(month);
  return to < from ? 0 : dayOffset(from, to) + 1;
}

/**
 * The run a month opens: the one with most days in `month`, the later one on a tie. A month
 * after the records opens the last run, a month before them the first. Null without runs.
 */
export function cycleForMonth(runs, month) {
  if (!runs.length) return null;
  let best = null;
  let most = 0;
  for (const run of runs) {
    const days = daysIn(run, month);
    if (days && days >= most) { best = run; most = days; }
  }
  return best ?? (runs[0].key > monthEnd(month) ? runs[0] : runs.at(-1));
}

/**
 * The run shown: the one holding `cycle` (a run's first day, or any day before the first run,
 * which shows the first run), else the one `month` opens. Null without runs.
 */
export function pickRun(runs, cycle, month) {
  if (!cycle) return cycleForMonth(runs, month);
  return runs.findLast(item => item.key <= cycle) ?? runs[0] ?? null;
}

/** The day before the map's first day: a forgotten day the chart can still open. Null on an empty map. */
export const earlierDay = runs => (runs.length ? shiftKey(runs[0].key, -1) : null);

/** The month ("YYYY-MM") `run` fills most, the earlier one on a tie: the flower behind its chart. */
export function cycleMonth(run) {
  const counts = new Map();
  for (let key = run.key, left = run.end - run.start; left >= 0; key = shiftKey(key, 1), left -= 1) {
    counts.set(key.slice(0, 7), (counts.get(key.slice(0, 7)) ?? 0) + 1);
  }
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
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

/** The columns of `month` with no records (an empty map), renumbered from 0. */
export function monthColumns(month, model) {
  const blanks = [];
  for (let key = `${month}-01`; key <= monthEnd(month); key = shiftKey(key, 1)) blanks.push(blankColumn(key, model));
  return blanks.map((column, index) => ({ ...column, index }));
}

/**
 * The columns of the chart of `run`, renumbered from 0. The last run goes on with blank columns
 * to the end of the month of its last record.
 */
export function cycleColumns(columns, runs, run, model) {
  const shown = columns.slice(run.start, run.end + 1);
  const blanks = [];
  if (run === runs.at(-1)) {
    const last = shown.at(-1).key;
    const end = monthEnd(last.slice(0, 7));
    for (let key = shiftKey(last, 1); key <= end; key = shiftKey(key, 1)) blanks.push(blankColumn(key, model));
  }
  return [...shown, ...blanks].map((column, index) => ({ ...column, index }));
}

/** The cycle number of the day `key` (1 from the first recorded start), or null before it. */
export const cycleNumber = (key, starts) => starts.findLastIndex(start => start <= key) + 1 || null;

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
