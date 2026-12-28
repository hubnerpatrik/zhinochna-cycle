// garden/chart/chart-geometry.js — where things sit on the Variant D chart, and back. Pure.
// ─────────────────────────────────────────────
// The plot is a grid of 0.05 °C cells: a reading sits in the middle of its cell, a coverline
// on the lower edge of its cell (as on the classic chart and the printed form). x counts from
// the left edge of the first shown day. Coverlines keep the stored format of domain.js
// (temperatures and day anchors with a start, center or end position), so the classic chart
// and every export draw them the same.

import { TEMP_STEP, dayOffset } from './chart-model.js';

const PRECISION = 100;
const round = value => Math.round(value * PRECISION) / PRECISION;
const POINT_HIT_RADIUS = 18;
const LINE_HIT = 10;
const END_HIT = 13;
const OVERLAP = 0.5;
/** The classic top of a vertical coverline placed on the chart: one step above the scale. */
export const COVERLINE_TOP_TEMP = round(37.4 + TEMP_STEP);

/**
 * The geometry of one drawn chart. `columns` are the shown days, `colWidth` the width of one
 * day, `top` the y of the plot's upper edge, `step` the height of one 0.05 °C cell and
 * `range` the lowest and highest cell temperatures shown.
 */
export function createGeometry({ columns, colWidth, top = 0, step, range }) {
  const first = columns[0]?.key ?? null;
  const slots = Math.round((range.max - range.min) / TEMP_STEP) + 1;
  const height = slots * step;
  const width = columns.length * colWidth;
  const bottom = top + height;

  /** Upper edge of the cell row `row` (0 is the highest temperature). */
  const rowY = row => top + row * step;
  const rowOf = temp => Math.round((range.max - temp) / TEMP_STEP);

  const geometry = {
    columns, colWidth, top, step, range, slots, height, width, bottom,
    /** Left edge of the day `key`, also for days outside the shown ones. */
    dayX: key => (first ? dayOffset(first, key) * colWidth : 0),
    centerX: index => index * colWidth + colWidth / 2,
    /** Middle of the cell of `temp`, clamped to the plot. */
    pointY: temp => rowY(Math.min(slots - 1, Math.max(0, rowOf(temp)))) + step / 2,
    /** Lower edge of the cell of `temp` (a coverline), clamped to the plot. */
    lineY: temp => rowY(Math.min(slots, Math.max(0, rowOf(temp) + 1))),
    inScale: temp => temp >= range.min - 1e-9 && temp <= range.max + 1e-9,
    /** The column under x, or null outside the shown days. */
    columnAt(x) {
      const index = Math.floor(x / colWidth);
      return index >= 0 && index < columns.length ? columns[index] : null;
    },
    /** The temperature of the cell under y, or null outside the plot. */
    cellTempAt(y) {
      if (y < top || y >= bottom) return null;
      return round(range.max - Math.floor((y - top) / step) * TEMP_STEP);
    },
    /** The coverline temperature of the cell edge nearest to y; `allowTop` reaches one step above. */
    lineTempAt(y, allowTop = false) {
      const line = Math.min(slots, Math.max(0, Math.round((y - top) / step)));
      const temp = round(range.max - (line - 1) * TEMP_STEP);
      return Math.min(round(range.max + (allowTop ? TEMP_STEP : 0)), Math.max(range.min, temp));
    },
  };
  return geometry;
}

const anchorX = (geometry, key, position) => {
  if (!key) return null;
  const x = geometry.dayX(key);
  if (position === 'center') return x + geometry.colWidth / 2;
  if (position === 'end') return x + geometry.colWidth;
  return x;
};

/** Where the stored coverlines lie: `{ horizontal: { startX, endX, y }, vertical: { x, topY, bottomY } }`. */
export function coverlineShape(values, geometry) {
  const horizontalY = values.horizontalTemp == null ? null : geometry.lineY(values.horizontalTemp);
  const verticalX = anchorX(geometry, values.verticalKey, values.verticalPosition);
  return {
    horizontal: horizontalY == null ? null : {
      startX: anchorX(geometry, values.horizontalStartKey, values.horizontalStartPosition) ?? verticalX ?? 0,
      endX: anchorX(geometry, values.horizontalEndKey, values.horizontalEndPosition) ?? geometry.width,
      y: horizontalY,
    },
    vertical: verticalX == null ? null : {
      x: verticalX,
      topY: values.verticalTopTemp == null ? geometry.top : geometry.lineY(values.verticalTopTemp),
      bottomY: values.verticalBottomTemp == null ? horizontalY ?? geometry.bottom : geometry.lineY(values.verticalBottomTemp),
    },
  };
}

/**
 * The coverline part at (x, y): an endpoint first, then a line body; null when none. `reach`
 * widens the hit areas (a fingertip covers more than a mouse pointer).
 */
export function coverlineTarget(values, geometry, x, y, { reach = 1 } = {}) {
  const endHit = END_HIT * reach;
  const lineHit = LINE_HIT * reach;
  const { horizontal, vertical } = coverlineShape(values, geometry);
  const ends = [];
  if (horizontal) {
    ends.push({ target: 'horizontal-start', axis: 'horizontal', x: horizontal.startX, y: horizontal.y });
    ends.push({ target: 'horizontal-end', axis: 'horizontal', x: horizontal.endX, y: horizontal.y });
  }
  if (vertical) {
    ends.push({ target: 'vertical-top', axis: 'vertical', x: vertical.x, y: vertical.topY });
    ends.push({ target: 'vertical-bottom', axis: 'vertical', x: vertical.x, y: vertical.bottomY });
  }
  const hits = ends.map(end => ({ ...end, distance: Math.hypot(x - end.x, y - end.y) }))
    .filter(end => end.distance <= endHit).sort((a, b) => a.distance - b.distance);
  if (hits.length) {
    const [nearest] = hits;
    const same = hits.filter(end => Math.abs(end.x - nearest.x) < OVERLAP && Math.abs(end.y - nearest.y) < OVERLAP);
    if (same.length > 1) {
      const axis = Math.abs(x - nearest.x) >= Math.abs(y - nearest.y) ? 'horizontal' : 'vertical';
      return same.find(end => end.axis === axis)?.target ?? nearest.target;
    }
    return nearest.target;
  }
  const onHorizontal = horizontal && x >= Math.min(horizontal.startX, horizontal.endX) - lineHit
    && x <= Math.max(horizontal.startX, horizontal.endX) + lineHit && Math.abs(y - horizontal.y) <= lineHit;
  const onVertical = vertical && y >= Math.min(vertical.topY, vertical.bottomY) - lineHit
    && y <= Math.max(vertical.topY, vertical.bottomY) + lineHit && Math.abs(x - vertical.x) <= lineHit;
  if (onHorizontal && onVertical) return Math.abs(y - horizontal.y) <= Math.abs(x - vertical.x) ? 'horizontal' : 'vertical';
  if (onHorizontal) return 'horizontal';
  if (onVertical) return 'vertical';
  return null;
}

/** The day anchor nearest to x: the start or middle of a shown day, or the end of the last. */
export function anchorAt(x, geometry) {
  const { columns, colWidth } = geometry;
  if (!columns.length) return null;
  const index = Math.min(columns.length - 1, Math.max(0, Math.floor(x / colWidth)));
  const candidates = [
    { key: columns[index].key, position: 'start', x: index * colWidth },
    { key: columns[index].key, position: 'center', x: index * colWidth + colWidth / 2 },
  ];
  if (index + 1 < columns.length) candidates.push({ key: columns[index + 1].key, position: 'start', x: (index + 1) * colWidth });
  else candidates.push({ key: columns[index].key, position: 'end', x: (index + 1) * colWidth });
  const best = candidates.reduce((closest, anchor) => (Math.abs(x - anchor.x) < Math.abs(x - closest.x) ? anchor : closest));
  return { key: best.key, position: best.position };
}

/** How far a grab is from the exact spot of the dragged part, so the part keeps that offset. */
export function grabOffset(target, values, geometry, x, y) {
  const { horizontal, vertical } = coverlineShape(values, geometry);
  if (target === 'horizontal' && horizontal) return { dx: 0, dy: y - horizontal.y };
  if (target === 'vertical' && vertical) return { dx: x - vertical.x, dy: 0 };
  if (target === 'horizontal-start' && horizontal) return { dx: x - horizontal.startX, dy: 0 };
  if (target === 'horizontal-end' && horizontal) return { dx: x - horizontal.endX, dy: 0 };
  if (target === 'vertical-top' && vertical) return { dx: 0, dy: y - vertical.topY };
  if (target === 'vertical-bottom' && vertical) return { dx: 0, dy: y - vertical.bottomY };
  return { dx: 0, dy: 0 };
}

/** The stored values that move `target` to (x, y), for setCycleCoverlineValues(); null if none. */
export function dragValues(target, geometry, x, y) {
  if (target === 'horizontal') return { horizontalTemp: geometry.lineTempAt(y) };
  if (target === 'vertical-top') return { verticalTopTemp: geometry.lineTempAt(y, true) };
  if (target === 'vertical-bottom') return { verticalBottomTemp: geometry.lineTempAt(y, true) };
  const anchor = anchorAt(x, geometry);
  if (!anchor) return null;
  const prefix = { vertical: 'vertical', 'horizontal-start': 'horizontalStart', 'horizontal-end': 'horizontalEnd' }[target];
  return prefix ? { [`${prefix}Key`]: anchor.key, [`${prefix}Position`]: anchor.position } : null;
}

/** Both coverlines placed as an L at (x, y), as the classic chart places them. */
export function placeValues(geometry, x, y) {
  const anchor = anchorAt(x, geometry);
  if (!anchor) return null;
  const temp = geometry.lineTempAt(y);
  const last = geometry.columns.at(-1);
  return {
    horizontalTemp: temp,
    horizontalStartKey: anchor.key,
    horizontalStartPosition: anchor.position,
    horizontalEndKey: last.key,
    horizontalEndPosition: 'end',
    verticalKey: anchor.key,
    verticalPosition: anchor.position,
    verticalTopTemp: COVERLINE_TOP_TEMP,
    verticalBottomTemp: temp,
  };
}

/** The reading nearest to (x, y) within reach: `{ key, type: 'temp' | 'adjusted' }`, or null. */
export function pointAt(geometry, x, y) {
  let best = null;
  let reach = POINT_HIT_RADIUS;
  geometry.columns.forEach((column, index) => {
    for (const [temp, type] of [[column.temp, 'temp'], [column.adjustedTemp, 'adjusted']]) {
      if (temp == null) continue;
      const distance = Math.hypot(x - geometry.centerX(index), y - geometry.pointY(temp));
      if (distance < reach) { reach = distance; best = { key: column.key, type }; }
    }
  });
  return best;
}
