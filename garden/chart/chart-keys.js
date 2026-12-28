// garden/chart/chart-keys.js — what a key does on the chart sheet, per tool. Pure.
// ─────────────────────────────────────────────
// Left / Right / Home / End pick the day in every mode. Without a tool, PageUp / PageDown step
// the cycle and Enter opens the day. Markers: Enter or Space opens the day's markers. Cross
// cells: Up / Down pick a 0.05 °C cell of the day, Enter or Space crosses it. Coverlines:
// Enter places the L at the day, Up / Down move the horizontal line by 0.05 °C.

import { TEMP_STEP } from './chart-model.js';
import { placeValues } from './chart-geometry.js';

const round = value => Math.round(value * 100) / 100;
const clamp = (value, range) => Math.min(range.max, Math.max(range.min, value));
const DAY_MOVES = { ArrowLeft: -1, ArrowRight: 1, Home: 'first', End: 'last' };
const ACTIVATE = new Set(['Enter', ' ']);
const VERTICAL = { ArrowUp: 1, ArrowDown: -1 };

/** The command for `key` while `tool` (null | 'markers' | 'cross' | 'coverline') is on, or null. */
export function chartKeyCommand(key, tool) {
  if (key in DAY_MOVES) return { type: 'day', move: DAY_MOVES[key] };
  if (!tool) {
    if (key === 'PageUp' || key === 'PageDown') return { type: 'cycle', step: key === 'PageUp' ? -1 : 1 };
    return key === 'Enter' ? { type: 'edit' } : null;
  }
  if (tool === 'markers') return ACTIVATE.has(key) ? { type: 'markers' } : null;
  if (tool === 'cross') {
    if (key in VERTICAL) return { type: 'cell', step: VERTICAL[key] };
    return ACTIVATE.has(key) ? { type: 'toggle-cell' } : null;
  }
  if (tool === 'coverline') {
    if (key in VERTICAL) return { type: 'line', step: VERTICAL[key] };
    return ACTIVATE.has(key) ? { type: 'place-line' } : null;
  }
  return null;
}

/** `temp` moved by `steps` cells, kept on the shown scale. */
export const stepCellTemp = (temp, steps, range) => round(clamp(temp + steps * TEMP_STEP, range));

/** The cell the keyboard starts on: the day's reading, else the middle of the scale. */
export function startCellTemp(reading, range) {
  if (reading != null) return round(clamp(reading, range));
  const cells = Math.round((range.max - range.min) / TEMP_STEP);
  return round(range.min + Math.floor(cells / 2) * TEMP_STEP);
}

/**
 * The coverline values that put the L at the start of the day in column `index`: a new L at
 * `temp`, or a placed one moved there with its height and far ends kept.
 */
export function keyPlaceCoverline(values, geometry, index, temp) {
  const x = index * geometry.colWidth;
  if (values.horizontalTemp == null && !values.verticalKey) return placeValues(geometry, x, geometry.lineY(temp));
  const { key } = geometry.columns[index];
  return { horizontalStartKey: key, horizontalStartPosition: 'start', verticalKey: key, verticalPosition: 'start' };
}

/** The horizontal coverline moved by `steps` cells (a joined L stays joined), or null when it can't move. */
export function nudgeCoverline(values, steps, range) {
  if (values.horizontalTemp == null) return null;
  const next = stepCellTemp(values.horizontalTemp, steps, range);
  if (next === values.horizontalTemp) return null;
  const joined = values.verticalBottomTemp != null && round(values.verticalBottomTemp) === round(values.horizontalTemp);
  return joined ? { horizontalTemp: next, verticalBottomTemp: next } : { horizontalTemp: next };
}
