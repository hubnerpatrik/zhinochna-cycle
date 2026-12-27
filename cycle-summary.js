import { ISO_DATE_KEY_LENGTH, MILLISECONDS_PER_DAY } from './date-utils.js';
import { cycleStarts } from './cycle-model.js';

export const DEFAULT_HISTORY_COUNT = 6;
export const EXTENDED_HISTORY_COUNT = 12;
const SHORT_HISTORY_OFFSET = 21;
const EXTENDED_HISTORY_OFFSET = 20;
const PEAK_DAY_OFFSET = 4;
const VISIBLE_MANUAL_FIELD_COUNT = 4;
const dayNumber = key => Date.parse(`${key}T00:00:00Z`) / MILLISECONDS_PER_DAY;
export const manualFields = [
  ['firstMucus', 'First mucus'],
  ['qualityMucus', 'First high-quality mucus'],
  ['qualityDays', 'High-quality mucus days'],
  ['mucusPeak', 'Mucus peak'],
  ['cervixPeak', 'Cervix peak'],
];

// Local maps belong to this installation's profile. Shared/imported maps have
// locked profile snapshots and must never contribute to the owner's history.
export function buildCycleHistory(maps, activeMapId) {
  const active = maps[activeMapId];
  if (!active) return [];
  const eligible = active.profileSnapshotLocked
    ? [active]
    : Object.values(maps).filter(map => !map.profileSnapshotLocked);
  const observations = new Map();
  eligible.forEach(map => {
    Object.entries(map.entries ?? {}).forEach(([key, entry]) => {
      if (!observations.has(key)) observations.set(key, new Set());
      // An empty calendar cell is not an explicit denial of menstruation.
      if (entry.bleeding != null) observations.get(key).add(entry.bleeding);
    });
  });
  const merged = Object.fromEntries([...observations].map(([key, values]) => [key, {
    bleeding: values.has('menstruation') ? 'menstruation' : 'none',
  }]));
  const starts = cycleStarts(merged);
  return starts.slice(0, -1).map((start, index) => {
    const end = starts[index + 1];
    const length = dayNumber(end) - dayNumber(start);
    let issue = null;
    for (let day = dayNumber(start); day <= dayNumber(end); day++) {
      const key = new Date(day * MILLISECONDS_PER_DAY).toISOString().slice(0, ISO_DATE_KEY_LENGTH);
      const values = observations.get(key);
      if (!values) { issue = 'gap'; break; }
      if (values.has('menstruation') && values.size > 1) { issue = 'conflict'; break; }
    }
    return { start, end, length: issue ? null : length, issue };
  });
}

export function calculateSummary(entries, start, manual = {}, cycleHistory = null) {
  const starts = cycleStarts(entries);
  const index = starts.indexOf(start);
  // A map may open on a later day of a period that began in an earlier map: the history then
  // holds the cycle from its real first day, and `start` falls inside it.
  const historicalCycle = cycleHistory?.find(cycle => cycle.start === start)
    ?? cycleHistory?.find(cycle => cycle.start < start && start < cycle.end);
  const next = historicalCycle?.end ?? starts[index + 1];
  const length = cycleHistory !== null ? historicalCycle?.length ?? null
    : index >= 0 && next ? dayNumber(next) - dayNumber(start) : null;
  // Day numbers below count from `start`, as the map's chart numbers them.
  const ownLength = length === null || !next ? null : dayNumber(next) - dayNumber(start);
  const count = manual.historyCount === EXTENDED_HISTORY_COUNT ? EXTENDED_HISTORY_COUNT : DEFAULT_HISTORY_COUNT;
  const previous = cycleHistory?.filter(cycle => cycle.end <= start).slice(-count);
  const history = previous ? previous.map(cycle => cycle.length).filter(value => value !== null)
    : index < 0 ? [] : starts.slice(Math.max(0, index - count), index)
    .map(key => dayNumber(starts[starts.indexOf(key) + 1]) - dayNumber(key));
  const shortestCycle = history.length ? Math.min(...history) : null;
  const longestCycle = history.length ? Math.max(...history) : null;
  const keys = Object.keys(entries).sort().filter(key => key >= start && (!next || key < next));
  const markerDay = value => {
    const matching = keys.filter(key => entries[key].markers?.bbt?.value === value);
    return matching.length === 1 ? dayNumber(matching[0]) - dayNumber(start) + 1 : null;
  };
  const firstHigh = markerDay('1');
  const lastInfertile = history.length === count
    ? shortestCycle - (count === DEFAULT_HISTORY_COUNT ? SHORT_HISTORY_OFFSET : EXTENDED_HISTORY_OFFSET) : null;
  return {
    length, count, available: history.length, min: shortestCycle, max: longestCycle,
    historyIncomplete: Boolean(previous?.some(cycle => cycle.issue)),
    bbtRise: markerDay('4') ?? markerDay('3'),
    mucusPlus4: manual.mucusPeak ? manual.mucusPeak + PEAK_DAY_OFFSET : null,
    cervixPlus4: manual.cervixPeak ? manual.cervixPeak + PEAK_DAY_OFFSET : null,
    bbtPhase: ownLength && firstHigh && firstHigh <= ownLength ? ownLength - firstHigh + 1 : null,
    mucusPhase: ownLength && manual.mucusPeak && manual.mucusPeak <= ownLength ? ownLength - manual.mucusPeak : null,
    lastInfertile,
  };
}

/** The "Last infertile day · formula" value: a result below day 1 means there is none. */
export const formulaDay = value => (value != null && value < 1 ? 'None' : value);

/**
 * The summary an export prints for the cycle that starts on `start`: the same numbers as the
 * screen. `cycleHistory` comes from buildCycleHistory over the account's maps; without it the
 * map is its own history, as the screen counts a map that stands alone.
 */
export function mapCycleSummary(map, start, cycleHistory = null) {
  const entries = map.entries || {};
  if (!cycleStarts(entries).includes(start)) return { manual: {}, result: {} };
  const manual = map.cycleSummaries?.[start] || {};
  const history = cycleHistory ?? buildCycleHistory({ map }, 'map');
  return { manual, result: calculateSummary(entries, start, manual, history) };
}

export function summaryRows(manual, result) {
  const day = value => value == null ? '—' : `Day ${value}`;
  const days = value => value == null ? '—' : `${value} ${value === 1 ? 'day' : 'days'}`;
  return [
    ...manualFields.slice(0, VISIBLE_MANUAL_FIELD_COUNT).map(([key, label]) => [label, key === 'qualityDays' ? days(manual[key]) : day(manual[key])]),
    ['BBT rise · 3rd / 4th day', day(result.bbtRise)],
    ['Mucus peak + 4', day(result.mucusPlus4)],
    ['Cervix peak + 4', day(result.cervixPlus4)],
    ['Second phase · BBT', days(result.bbtPhase)],
    ['Second phase · mucus', days(result.mucusPhase)],
    ['Cycle length', days(result.length)],
    ['Longest cycle', days(result.max)],
    ['Shortest cycle', days(result.min)],
    ['Last infertile day · formula', formulaDay(result.lastInfertile) === 'None' ? 'None' : day(result.lastInfertile)],
  ];
}
