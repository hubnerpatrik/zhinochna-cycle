// garden/chart/chart-draw.js — the Variant D chart as SVG markup. Pure strings, no DOM.
// ─────────────────────────────────────────────
// One sheet holds the plot (0.05 °C cells), the day axis and the ledger of observations, all on
// the same day columns, so they scroll and zoom as one. A narrow gutter beside it holds the
// temperature labels and the row names at the same heights. Every colour is a CSS class
// (styles/spring/chart.css); user text is escaped. Markers, coverlines, crossed cells and fertile
// marks are drawn only where the user put them: the chart never evaluates a cycle.

import { t, getLocale } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { calendarDayDifference } from '../../date-utils.js';
import { observationScaleIcon, cervixPositionIcon } from '../../ui/observation-scales.js';
import { OBSERVATION_LABELS, CERVIX_FIRMNESS_CODES } from '../../ui/observation-labels.js';
import { BLEEDING_LABELS } from '../../ui/bleeding-icons.js';
import { coverlineShape } from './chart-geometry.js';
import { cycleNumber, SCALE } from './chart-model.js';

/** Vertical bands of the sheet, in px. */
export const BANDS = Object.freeze({ head: 30, axis: 46, gap: 18, row: 20, groupGap: 12 });
const TIME_LABEL_MIN_WIDTH = 34;
const fixed = value => (Math.round(value * 10) / 10).toString();

/** A temperature as the language writes it: "36,55" in Czech, "36.55" in English. */
export function formatTemp(value, digits = 2) {
  return new Intl.NumberFormat(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

const recorded = value => value !== undefined && value !== null && value !== '';

/** Which optional ledger groups have anything recorded (the classic rows hide the same way). */
export function visibleGroups(entries) {
  const days = Object.values(entries);
  return {
    cervix: days.some(entry => ['cervixFirmness', 'cervixHeight', 'cervixOpenness'].some(key => recorded(entry[key])) || entry.markers?.cervix?.value),
    symptoms: days.some(entry => recorded(entry.sex) || entry.other?.trim()),
  };
}

const icon = (svg, x, y, size) => svg.replace('<svg ', `<svg x="${fixed(x)}" y="${fixed(y)}" width="${size}" height="${fixed(size * 40 / 48)}" `);
const titled = (markup, title) => (title ? `<g>${markup}<title>${escapeHtml(title)}</title></g>` : markup);

function dot(cx, cy, title) {
  return titled(`<circle class="dc-led-dot" cx="${fixed(cx)}" cy="${fixed(cy)}" r="3.2"/>`, title);
}

function word(cx, cy, text, className = 'dc-led-word') {
  return `<text class="${className}" x="${fixed(cx)}" y="${fixed(cy + 4)}" text-anchor="middle">${escapeHtml(text)}</text>`;
}

const BLEED_HEIGHT = { heavy: 13, medium: 10, light: 7 };

/** The ledger rows, in the classic order. `draw` returns the cell markup or ''. */
export const LEDGER_ROWS = Object.freeze([
  { id: 'bleedingRow', label: 'Period', group: 'bleeding', draw: (c, x, y, w) => {
    if (c.bleeding !== 'menstruation') return '';
    const height = BLEED_HEIGHT[c.bleedingIntensity] ?? 9;
    const width = Math.min(14, w * 0.62);
    return titled(`<rect class="dc-led-bleed" x="${fixed(x - width / 2)}" y="${fixed(y + 8 - height / 2)}" width="${fixed(width)}" height="${height}" rx="2"/>`,
      t(BLEEDING_LABELS[c.bleedingIntensity] || 'Period'));
  } },
  { id: 'spottingRow', label: 'Spotting', group: 'bleeding', draw: (c, x, y) => (c.bleeding === 'spotting'
    ? titled(`<circle class="dc-led-spot" cx="${fixed(x)}" cy="${fixed(y + 8)}" r="3.4"/>`, t('Spotting')) : '') },
  { id: 'sedimentRow', label: 'Clots', group: 'bleeding', draw: (c, x, y) => (c.sediment ? dot(x, y + 8, t('Clots')) : '') },
  { id: 'fertileRow', label: 'Fertile', group: 'marks', draw: (c, x, y, w) => {
    if (!c.isFertile) return '';
    const width = Math.min(16, w * 0.66);
    return `<rect class="dc-led-mark" x="${fixed(x - width / 2)}" y="${fixed(y + 5.5)}" width="${fixed(width)}" height="5" rx="2.5"/>`;
  } },
  { id: 'sensationRow', label: 'Sensation', group: 'mucus', draw: (c, x, y, w, entry) => scaleCell('sensation', 'Sensation', entry, x, y, w) },
  { id: 'stretchRow', label: 'Slippery ', group: 'mucus', draw: (c, x, y) => (c.stretch ? dot(x, y + 8, t('Slippery')) : '') },
  { id: 'visibleRow', label: 'Discharge', group: 'mucus', draw: (c, x, y) => (c.visible ? dot(x, y + 8, t('Discharge')) : '') },
  { id: 'consistencyRow', label: 'Consistency', group: 'mucus', draw: (c, x, y, w, entry) => scaleCell('consistency', 'Consistency', entry, x, y, w) },
  { id: 'colorRow', label: 'Color', group: 'mucus', draw: (c, x, y, w, entry) => scaleCell('color', 'Color', entry, x, y, w) },
  { id: 'blueMarkerRow', label: 'Peak Mucus', group: 'mucus', draw: (c, x, y) => (c.markers?.mucus?.value ? word(x, y + 8, c.markers.mucus.value, 'dc-led-word dc-led-peak dc-led-peak--mucus') : '') },
  { id: 'cervixFirmnessRow', label: 'Firmness', group: 'cervix', draw: (c, x, y) => {
    const code = CERVIX_FIRMNESS_CODES[c.cervixFirmness];
    return code ? titled(word(x, y + 8, t(code)), `${t('Firmness')}: ${t(OBSERVATION_LABELS.cervixFirmness[c.cervixFirmness])}`) : '';
  } },
  { id: 'cervixPositionRow', label: 'Height / Openness', group: 'cervix', draw: (c, x, y, w) => {
    const svg = cervixPositionIcon(c.cervixHeight, c.cervixOpenness);
    if (!svg) return '';
    const size = Math.min(20, w - 2);
    const parts = [];
    if (c.cervixHeight) parts.push(`${t('Height')}: ${t(OBSERVATION_LABELS.cervixHeight[c.cervixHeight])}`);
    if (c.cervixOpenness) parts.push(`${t('Openness')}: ${t(OBSERVATION_LABELS.cervixOpenness[c.cervixOpenness], 'cervix')}`);
    return titled(icon(svg, x - size / 2, y + 8 - size * 20 / 48, size), parts.join(' · '));
  } },
  { id: 'orangeMarkerRow', label: 'Peak Cervix', group: 'cervix', draw: (c, x, y) => (c.markers?.cervix?.value ? word(x, y + 8, c.markers.cervix.value, 'dc-led-word dc-led-peak dc-led-peak--cervix') : '') },
  { id: 'otherRow', label: 'Additional symptoms', group: 'symptoms', draw: (c, x, y) => (c.other?.trim() ? dot(x, y + 8, c.other.trim()) : '') },
  { id: 'sexRow', label: 'Sex', group: 'symptoms', draw: (c, x, y) => (c.sex === true ? dot(x, y + 8, t('Sex')) : '') },
]);

function scaleCell(field, label, entry, x, y, w) {
  if (!entry || !Object.hasOwn(entry, field)) return '';
  const svg = observationScaleIcon(field, entry[field]);
  if (!svg) return '';
  const size = Math.min(20, w - 2);
  const other = field === 'color' && entry[field] === 'other' && entry.colorOther ? ` (${entry.colorOther})` : '';
  return titled(icon(svg, x - size / 2, y + 8 - size * 20 / 48, size), `${t(label)}: ${t(OBSERVATION_LABELS[field][entry[field]])}${other}`);
}

/** The ledger rows shown for these entries, each with its y inside the ledger. */
export function ledgerLayout(entries) {
  const visible = visibleGroups(entries);
  const rows = [];
  let y = 0;
  let group = null;
  for (const row of LEDGER_ROWS) {
    if (visible[row.group] === false) continue;
    if (row.group !== group) {
      if (group) y += BANDS.groupGap;
      group = row.group;
    }
    rows.push({ ...row, y });
    y += BANDS.row;
  }
  return { rows, height: y };
}

/** The vertical layout of the sheet: the plot from `plotTop`, then the axis, then the ledger. */
export function sheetLayout(geometry, entries) {
  const ledger = ledgerLayout(entries);
  const axisTop = geometry.bottom;
  const ledgerTop = axisTop + BANDS.axis + BANDS.gap;
  return { axisTop, ledgerTop, ledger, height: ledgerTop + ledger.height + 8 };
}

function temperaturePath(geometry, columns, cycleOf) {
  let solid = '';
  let gaps = '';
  let previous = null;
  columns.forEach((column, index) => {
    if (previous && cycleOf(previous.column) !== cycleOf(column)) previous = null;
    if (column.temp == null) return;
    if (column.temp < SCALE.min || column.temp > SCALE.max) { previous = null; return; }
    const point = `${fixed(geometry.centerX(index))},${fixed(geometry.pointY(column.temp))}`;
    if (previous) {
      const segment = `M${previous.point}L${point}`;
      if (calendarDayDifference(column.date, previous.column.date) > 1) gaps += segment;
      else solid += segment;
    }
    previous = { column, point };
  });
  return { solid, gaps };
}

function markerLabel(column, index, geometry) {
  const marker = column.markers?.bbt;
  if (column.temp == null || !marker?.value) return '';
  const adjusted = marker.pointType === 'adjusted' && column.adjustedTemp != null;
  const temp = adjusted ? column.adjustedTemp : column.temp;
  const y = geometry.pointY(temp);
  let below = false;
  if (column.adjustedTemp != null) {
    const tempY = geometry.pointY(column.temp);
    const adjustedY = geometry.pointY(column.adjustedTemp);
    below = adjusted ? adjustedY > tempY : tempY > adjustedY;
  }
  const labelY = y - geometry.top < 28 || below ? y + 22 : y - 12;
  return `<text class="dc-bbt-mark" x="${fixed(geometry.centerX(index))}" y="${fixed(labelY)}" text-anchor="middle">${escapeHtml(marker.value)}</text>`;
}

function overflow(column, index, geometry, temp, className) {
  const high = temp > geometry.range.max;
  const x = geometry.centerX(index);
  const y = high ? geometry.top + 4 : geometry.bottom - 4;
  const direction = high ? -1 : 1;
  return `<g class="${className}"><path d="M${fixed(x)},${fixed(y + direction * 2)}l-5,${-direction * 8}h10z"/>`
    + `<text x="${fixed(x)}" y="${fixed(y - direction * 18)}" text-anchor="middle">${escapeHtml(formatTemp(temp))}°</text></g>`;
}

/** The coverlines, with their handles while they are edited. */
export function coverMarkup(geometry, coverline = {}, editing = false) {
  const parts = [];
  const shape = coverlineShape(coverline, geometry);
  const coverClass = `dc-cover${editing ? ' is-editing' : ''}`;
  if (shape.horizontal) {
    const { startX, endX, y } = shape.horizontal;
    parts.push(`<path class="${coverClass}" d="M${fixed(startX)},${fixed(y)}H${fixed(endX)}"/>`);
    const labelX = Math.min(geometry.width - 4, Math.max(startX, endX));
    parts.push(`<text class="dc-cover-label" x="${fixed(labelX - 4)}" y="${fixed(y - 6)}" text-anchor="end">${escapeHtml(formatTemp(coverline.horizontalTemp))}</text>`);
  }
  if (shape.vertical) parts.push(`<path class="${coverClass}" d="M${fixed(shape.vertical.x)},${fixed(shape.vertical.topY)}V${fixed(shape.vertical.bottomY)}"/>`);
  if (editing) {
    const ends = [];
    if (shape.horizontal) ends.push([shape.horizontal.startX, shape.horizontal.y], [shape.horizontal.endX, shape.horizontal.y]);
    if (shape.vertical) ends.push([shape.vertical.x, shape.vertical.topY], [shape.vertical.x, shape.vertical.bottomY]);
    for (const [x, y] of ends) parts.push(`<circle class="dc-handle" cx="${fixed(x)}" cy="${fixed(y)}" r="5.5"/>`);
  }
  return parts.join('');
}

/**
 * The sheet's markup. `state`: entries, coverline values, `editingCoverline`, `crossDraft` (the
 * cross-cell draft while that tool is on), `cellCursor` ({ key, temp } of the keyboard's cell), `selectedKey`, `todayKey`, `month`, `starts`.
 */
export function sheetMarkup(geometry, state) {
  const { columns, colWidth: w } = geometry;
  const { entries, coverline = {}, editingCoverline = false, crossDraft = null, cellCursor = null, selectedKey = null, todayKey = '', month = '', starts = [] } = state;
  const layout = sheetLayout(geometry, entries);
  const cycleOf = column => cycleNumber(column.key, starts);
  const height = layout.height;
  const parts = [];

  // grounds: the user's fertile marks and the selected day, under the grid
  columns.forEach((column, index) => {
    if (column.isFertile) parts.push(`<rect class="dc-fertile" x="${index * w}" y="${geometry.top}" width="${w}" height="${geometry.height}"/>`);
  });
  const selected = columns.findIndex(column => column.key === selectedKey);
  if (selected >= 0) parts.push(`<rect class="dc-sel" x="${selected * w}" y="${geometry.top - 6}" width="${w}" height="${fixed(height - geometry.top + 6)}" rx="3"/>`);
  parts.push(`<rect class="dc-hover" x="0" y="${geometry.top - 6}" width="${w}" height="${fixed(height - geometry.top + 6)}" rx="3"/>`);

  // grid: a hair per cell edge, stronger at every half degree, and a hair per day
  let hair = '';
  let bold = '';
  for (let line = 0; line <= geometry.slots; line += 1) {
    const y = fixed(geometry.top + line * geometry.step);
    const temp = Math.round((geometry.range.max - (line - 1) * 0.05) * 100);
    const segment = `M0,${y}H${geometry.width}`;
    if (line === 0 || line === geometry.slots || temp % 50 === 0) bold += segment; else hair += segment;
  }
  for (let index = 0; index <= columns.length; index += 1) hair += `M${index * w},${geometry.top}V${fixed(geometry.bottom)}`;
  parts.push(`<path class="dc-grid" d="${hair}"/><path class="dc-grid dc-grid-major" d="${bold}"/>`);

  // ledger rules
  for (const row of layout.ledger.rows) {
    parts.push(`<path class="dc-led-rule" d="M0,${fixed(layout.ledgerTop + row.y + BANDS.row - 2)}H${geometry.width}"/>`);
  }

  // the cross-cell tool's keyboard cell (shown only while the keyboard drives the sheet, chart.css)
  const cursorIndex = cellCursor ? columns.findIndex(column => column.key === cellCursor.key) : -1;
  if (cursorIndex >= 0 && geometry.inScale(cellCursor.temp)) {
    parts.push(`<rect class="dc-cell-cursor" x="${fixed(cursorIndex * w + 1)}" y="${fixed(geometry.pointY(cellCursor.temp) - geometry.step / 2 + 1)}" width="${fixed(w - 2)}" height="${fixed(geometry.step - 2)}" rx="2"/>`);
  }

  // crossed cells (the draft while the tool is on)
  columns.forEach((column, index) => {
    const temps = crossDraft ? crossDraft[column.key] : entries[column.key]?.crossedChartTemps;
    if (!Array.isArray(temps)) return;
    for (const temp of temps) {
      if (!geometry.inScale(temp)) continue;
      const y = geometry.pointY(temp);
      const insetX = Math.min(6, w * 0.2);
      const insetY = Math.min(4, geometry.step * 0.25);
      parts.push(`<path class="dc-cross" d="M${fixed(index * w + insetX)},${fixed(y + geometry.step / 2 - insetY)}L${fixed((index + 1) * w - insetX)},${fixed(y - geometry.step / 2 + insetY)}"/>`);
    }
    const rows = entries[column.key]?.crossedRows;
    if (Array.isArray(rows)) {
      for (const row of layout.ledger.rows) {
            const crossed = row.id === 'cervixPositionRow' ? rows.includes('cervixHeightRow') || rows.includes('cervixOpennessRow') : rows.includes(row.id);
        if (!crossed) continue;
        const top = layout.ledgerTop + row.y;
        parts.push(`<path class="dc-cross" d="M${fixed(index * w + 3)},${fixed(top + BANDS.row - 4)}L${fixed((index + 1) * w - 3)},${fixed(top + 1)}"/>`);
      }
    }
  });

  // cycle separators with their number above the plot
  columns.forEach((column, index) => {
    if (index === 0 || cycleOf(column) === cycleOf(columns[index - 1]) || cycleOf(column) == null) return;
    const x = index * w;
    parts.push(`<path class="dc-cycle-sep" d="M${x},8V${fixed(height - 4)}"/>`);
    parts.push(`<text class="dc-cycle-label" x="${x + 6}" y="20">${escapeHtml(`${t('cycle')} ${cycleOf(column)}`)}</text>`);
  });

  parts.push(`<g class="dc-cover-layer">${coverMarkup(geometry, coverline, editingCoverline)}</g>`);

  // the temperature line, one per cycle; a dashed hair across days without a reading
  const byCycle = temperaturePath(geometry, columns, cycleOf);
  parts.push(`<g class="dc-line-group"><path class="dc-line-gap" d="${byCycle.gaps}"/><path class="dc-line" d="${byCycle.solid}"/></g>`);

  // readings: adjusted values, influence factors, user-marked peaks, the rings themselves
  const points = [];
  columns.forEach((column, index) => {
    if (column.temp == null) return;
    const x = geometry.centerX(index);
    if (column.temp < SCALE.min || column.temp > SCALE.max || !geometry.inScale(column.temp)) {
      points.push(overflow(column, index, geometry, column.temp, 'dc-over'));
      return;
    }
    const y = geometry.pointY(column.temp);
    if (column.adjustedTemp != null) {
      if (geometry.inScale(column.adjustedTemp)) {
        const adjustedY = geometry.pointY(column.adjustedTemp);
        points.push(`<path class="dc-adj-link" d="M${fixed(x)},${fixed(y)}V${fixed(adjustedY)}"/><circle class="dc-adj" cx="${fixed(x)}" cy="${fixed(adjustedY)}" r="3.4"/>`);
      } else points.push(overflow(column, index, geometry, column.adjustedTemp, 'dc-over dc-over-adjusted'));
    }
    if (column.isPeak) {
      const peakTemp = column.markers?.bbt?.pointType === 'adjusted' && column.adjustedTemp != null && geometry.inScale(column.adjustedTemp) ? column.adjustedTemp : column.temp;
      points.push(`<circle class="dc-peak" cx="${fixed(x)}" cy="${fixed(geometry.pointY(peakTemp))}" r="7.5"/>`);
    }
    if (column.tempFactors?.trim()) points.push(`<circle class="dc-factor" cx="${fixed(x)}" cy="${fixed(y)}" r="9"/>`);
    points.push(`<circle class="dc-pt${column.key === selectedKey ? ' is-selected' : ''}" cx="${fixed(x)}" cy="${fixed(y)}" r="4.2"/>`);
    // The time is written where it moved the reading (it differs from the usual time) or on the chosen day.
    if (column.measurementTime && (column.key === selectedKey || (column.timeAdjustment && w >= TIME_LABEL_MIN_WIDTH))) {
      points.push(`<text class="dc-time" x="${fixed(x)}" y="${fixed(y + 19)}" text-anchor="middle">${escapeHtml(column.measurementTime)}</text>`);
    }
    points.push(markerLabel(column, index, geometry));
  });
  parts.push(`<g class="dc-points">${points.join('')}</g>`);

  // the day axis: date, then the cycle day
  columns.forEach((column, index) => {
    const x = geometry.centerX(index);
    const inMonth = column.key.startsWith(month);
    const classes = ['dc-day', inMonth ? '' : 'is-outside', column.key === todayKey ? 'is-today' : '', column.key === selectedKey ? 'is-selected' : ''].filter(Boolean).join(' ');
    parts.push(`<text class="${classes}" x="${fixed(x)}" y="${fixed(layout.axisTop + 18)}" text-anchor="middle">${column.date.getDate()}</text>`);
    if (column.key === todayKey) parts.push(`<circle class="dc-today" cx="${fixed(x)}" cy="${fixed(layout.axisTop + 25)}" r="2"/>`);
    const cycleDay = cycleOf(column) == null ? null : column.cycleDay;
    if (cycleDay != null && (w >= 22 || cycleDay % 2 === 1)) {
      parts.push(`<text class="dc-cd" x="${fixed(x)}" y="${fixed(layout.axisTop + 38)}" text-anchor="middle">${cycleDay}</text>`);
    }
  });

  // the ledger
  for (const row of layout.ledger.rows) {
    const cells = columns.map((column, index) => row.draw(column, geometry.centerX(index), layout.ledgerTop + row.y, w, entries[column.key])).join('');
    parts.push(`<g class="dc-led dc-led-${row.group}">${cells}</g>`);
  }

  return { markup: parts.join(''), height, layout };
}

/**
 * A row name shortened to `max` px with a trailing ellipsis when `measure(text)` says it is wider.
 * Used by every gutter (long translations, wide fonts); the full name stays on each ledger mark's title.
 */
export function fitLabel(text, max, measure) {
  if (measure(text) <= max) return text;
  let cut = text;
  while (cut.length > 1) {
    cut = cut.slice(0, -1);
    const candidate = `${cut.trimEnd()}…`;
    if (measure(candidate) <= max) return candidate;
  }
  return `${cut}…`;
}

/**
 * A row name in at most two lines of `max` px: whole when it fits, else split at the space that
 * fits both lines most evenly, else one line ending in an ellipsis (fitLabel). The phone gutter.
 */
export function fitLines(text, max, measure) {
  if (measure(text) <= max) return [text];
  let best = null;
  for (let at = text.indexOf(' '); at > 0; at = text.indexOf(' ', at + 1)) {
    const lines = [text.slice(0, at).trimEnd(), text.slice(at + 1).trimStart()];
    const widths = lines.map(measure);
    if (Math.max(...widths) > max) continue;
    const spread = Math.abs(widths[0] - widths[1]);
    if (!best || spread < best.spread) best = { lines, spread };
  }
  return best ? best.lines : [fitLabel(text, max, measure)];
}

/** A rough width for 11 px body type, for when the page cannot measure (tests). */
const estimate = text => text.length * 6;

/**
 * The gutter beside the sheet: temperature labels at whole tenths, the row names of the ledger.
 * `compact` is the narrow phone gutter: labels sit closer to the plot and the cycle day row uses
 * its short name, and a long row name takes two lines. Elsewhere a row name wider than the
 * gutter ends in an ellipsis.
 */
export function gutterMarkup(geometry, layout, width, { compact = false, measure = estimate } = {}) {
  const x = width - (compact ? 4 : 10);
  const name = text => fitLabel(text, x - 2, measure);
  const parts = [`<text class="dc-unit" x="${x}" y="${geometry.top - 10}" text-anchor="end">°C</text>`];
  for (let row = 0; row < geometry.slots; row += 1) {
    const temp = Math.round((geometry.range.max - row * 0.05) * 100) / 100;
    if (Math.round(temp * 100) % 10 !== 0) continue;
    parts.push(`<text class="dc-tick" x="${x}" y="${fixed(geometry.top + row * geometry.step + geometry.step / 2 + 4)}" text-anchor="end">${escapeHtml(formatTemp(temp, 1))}</text>`);
  }
  parts.push(`<text class="dc-axis-name" x="${x}" y="${fixed(layout.axisTop + 18)}" text-anchor="end">${escapeHtml(name(t('Day')))}</text>`);
  parts.push(`<text class="dc-axis-name" x="${x}" y="${fixed(layout.axisTop + 38)}" text-anchor="end">${escapeHtml(name(t(compact ? 'CD' : 'Cycle day')))}</text>`);
  for (const row of layout.ledger.rows) {
    const y = layout.ledgerTop + row.y;
    const label = t(row.label.trim());
    const lines = compact ? fitLines(label, x - 2, measure) : [name(label)];
    const text = lines.length === 1
      ? escapeHtml(lines[0])
      : lines.map((line, index) => `<tspan x="${x}" y="${fixed(y + (index ? 17.5 : 8))}">${escapeHtml(line)}</tspan>`).join('');
    parts.push(`<text class="dc-row-name dc-row-name-${row.group}${lines.length > 1 ? ' is-two' : ''}" x="${x}" y="${fixed(y + 12)}" text-anchor="end">${text}</text>`);
  }
  return parts.join('');
}
