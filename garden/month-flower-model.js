// garden/month-flower-model.js — one calendar month as a flower: one petal per day.
// ─────────────────────────────────────────────
// Pure: wraps cycle-model and reads only what the user recorded (bleeding, her own mark,
// a temperature) plus the calendar facts (cycle start, today, the selected day). It adds no
// data, no verdicts and no predictions; the user mark is the existing `isFertile` data.

import { cycleModel } from '../cycle-model.js';
import { formatDateKey, getDaysInMonth } from '../date-utils.js';

const hasValue = value => value !== undefined && value !== null && value !== '' && value !== false;
const isRecorded = entry => Boolean(entry) && Object.values(entry).some(hasValue);

/**
 * The month `year`/`month` (0-based) of a map. `todayKey` and `selectedKey` are "YYYY-MM-DD".
 * Returns { year, month, monthKey, days, selectedIndex, todayIndex, tempCount }.
 */
export function monthFlower({ entries = {}, fertileRange = null, year, month, todayKey, selectedKey = null } = {}) {
  const model = cycleModel({ entries, fertileRange });
  const starts = new Set(model.starts);
  const days = Array.from({ length: getDaysInMonth(year, month) }, (_, index) => {
    const date = new Date(year, month, index + 1);
    const key = formatDateKey(date);
    const entry = entries[key];
    const cycleDay = model.cycleDay(key);
    const bleeding = ['menstruation', 'spotting'].includes(entry?.bleeding) ? entry.bleeding : null;
    const temp = Number.isFinite(entry?.temp) ? entry.temp : null;
    return {
      key,
      day: index + 1,
      weekday: date.getDay(),
      cycle: cycleDay == null ? null : Number(model.cycleId(key).slice('cycle-'.length)),
      cycleDay,
      isCycleStart: starts.has(key),
      bleeding,
      intensity: bleeding === 'menstruation' ? entry.bleedingIntensity ?? null : null,
      userMark: model.isFertile(key),
      hasTemp: temp != null,
      temp,
      hasRecord: isRecorded(entry),
      isToday: key === todayKey,
      isFuture: Boolean(todayKey) && key > todayKey,
      isSelected: key === selectedKey,
    };
  });
  return {
    year,
    month,
    monthKey: formatDateKey(new Date(year, month, 1)).slice(0, 7),
    days,
    selectedIndex: days.findIndex(item => item.isSelected),
    todayIndex: days.findIndex(item => item.isToday),
    tempCount: days.filter(item => item.hasTemp).length,
  };
}
