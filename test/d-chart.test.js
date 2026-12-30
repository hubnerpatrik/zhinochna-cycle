import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';
import { cycleModel } from '../cycle-model.js';
import {
  cycleRuns, cycleForMonth, cycleMonth, cycleColumns, monthColumns, monthEnd, cycleNumber, temperatureRange, rangeValues, SCALE,
} from '../garden/chart/chart-model.js';
import {
  createGeometry, coverlineShape, coverlineTarget, dragValues, placeValues, pointAt, anchorAt, grabOffset, COVERLINE_TOP_TEMP,
} from '../garden/chart/chart-geometry.js';

globalThis.localStorage ??= new MemoryStorage();

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const columnsOf = list => list.map(([key, cycleId], index) => ({ key, cycleId, index }));

const keysFrom = (from, to) => {
  const keys = [];
  for (let key = from; key <= to; key = new Date(Date.parse(`${key}T12:00:00Z`) + 864e5).toISOString().slice(0, 10)) keys.push(key);
  return keys;
};

test('the chart shows one cycle at a time: from its start to the day before the next start', () => {
  const columns = keysFrom('2026-10-25', '2026-12-20').map((key, index) => ({ key, index }));
  const starts = ['2026-10-29', '2026-11-20', '2026-12-03'];
  const runs = cycleRuns(columns, starts);
  assert.deepEqual(runs.map(run => run.key), ['2026-10-25', '2026-10-29', '2026-11-20', '2026-12-03'], 'days before the first start form their own run');
  assert.deepEqual(runs[1], { key: '2026-10-29', start: 4, end: 25 });
  assert.equal(columns[runs[1].end].key, '2026-11-19');
  assert.equal(runs.at(-1).end, columns.length - 1);
  assert.deepEqual(cycleRuns([], starts), []);
});

test('a month opens the cycle that fills most of it; a cycle belongs to the month it fills most', () => {
  const columns = keysFrom('2026-10-02', '2026-12-22').map((key, index) => ({ key, index }));
  const runs = cycleRuns(columns, ['2026-10-02', '2026-10-29', '2026-11-27']);
  assert.equal(cycleForMonth(runs, '2026-11').key, '2026-10-29', 'November: 26 days of the cycle from 29 October, 4 of the next');
  assert.equal(cycleForMonth(runs, '2026-12').key, '2026-11-27');
  assert.equal(cycleForMonth(runs, '2026-10').key, '2026-10-02');
  const even = cycleRuns(keysFrom('2026-11-01', '2026-11-30').map((key, index) => ({ key, index })), ['2026-11-01', '2026-11-16']);
  assert.equal(cycleForMonth(even, '2026-11').key, '2026-11-16', 'a tie goes to the later cycle');
  assert.equal(cycleForMonth(runs, '2027-03').key, '2026-11-27', 'after the records: the last cycle');
  assert.equal(cycleForMonth(runs, '2026-01').key, '2026-10-02', 'before the records: the first run');
  assert.equal(cycleForMonth([], '2026-12'), null);
  assert.equal(cycleMonth(runs[1]), '2026-11');
  assert.equal(cycleMonth(runs[2]), '2026-12');
  assert.equal(cycleMonth(runs[0]), '2026-10');
});

test('a cycle chart is renumbered from 0; the last cycle runs on to the end of its month', () => {
  const entries = { '2026-11-20': { bleeding: 'menstruation' }, '2026-12-03': { bleeding: 'menstruation' }, '2026-12-10': { temp: 36.5 } };
  const model = cycleModel({ entries });
  const columns = keysFrom('2026-11-20', '2026-12-10').map((key, index) => ({ key, index, cycleDay: model.cycleDay(key) }));
  const runs = cycleRuns(columns, model.starts);
  const first = cycleColumns(columns, runs, runs[0], model);
  assert.deepEqual([first[0].key, first.at(-1).key], ['2026-11-20', '2026-12-02'], 'a closed cycle ends the day before the next start');
  assert.equal(first.some(column => column.blank), false);
  const last = cycleColumns(columns, runs, runs[1], model);
  assert.equal(last[0].key, '2026-12-03');
  assert.equal(last.at(-1).key, '2026-12-31');
  assert.equal(last.at(-1).blank, true);
  assert.equal(last.at(-1).cycleDay, 29);
  assert.deepEqual(last.map(column => column.index), [...last.keys()]);
  assert.equal(monthEnd('2026-02'), '2026-02-28');
  assert.equal(monthEnd('2028-02'), '2028-02-29');
});

test('an empty map shows the month itself', () => {
  const empty = monthColumns('2027-02', cycleModel({ entries: {} }));
  assert.equal(empty.length, 28);
  assert.equal(empty[0].cycleDay, null);
});

test('cycle numbers count from the first recorded start; days before it have none', () => {
  const starts = ['2026-10-04', '2026-11-04'];
  assert.equal(cycleNumber('2026-10-01', starts), null);
  assert.equal(cycleNumber('2026-10-04', starts), 1);
  assert.equal(cycleNumber('2026-11-30', starts), 2);
});

test('the plot fits the shown temperatures within the classic scale, at least one degree wide', () => {
  assert.deepEqual(temperatureRange([36.25, 36.8]), { min: 36.0, max: 37.0 });
  assert.deepEqual(temperatureRange([36.65, 36.95]), { min: 36.3, max: 37.3 }, 'widened evenly around the readings');
  assert.deepEqual(temperatureRange([36.05, 37.35]), { min: 36.0, max: 37.4 });
  assert.deepEqual(temperatureRange([37.3]), { min: 36.4, max: 37.4 }, 'never above the classic scale');
  assert.deepEqual(temperatureRange([]), { min: 36.2, max: 37.2 });
  assert.deepEqual(temperatureRange([35.2, 38.9, 36.6, 36.7]), { min: 36.2, max: 37.2 }, 'out-of-scale readings stay arrows');
  const values = rangeValues([{ key: 'a', temp: 36.4, adjustedTemp: 36.5 }, { key: 'b', temp: null, adjustedTemp: null }],
    { b: { crossedChartTemps: [36.9] } }, { horizontalTemp: 36.3 });
  assert.deepEqual(values.sort(), [36.3, 36.4, 36.5, 36.9]);
  assert.equal(SCALE.max, 37.4);
});

const columns = columnsOf([['2026-11-01', 'cycle-1'], ['2026-11-02', 'cycle-1'], ['2026-11-03', 'cycle-1'], ['2026-11-04', 'cycle-2']]);
const geometry = createGeometry({ columns, colWidth: 20, top: 10, step: 18, range: { min: 36.0, max: 37.0 } });

test('readings sit in the middle of their 0.05 °C cell, coverlines on its lower edge', () => {
  assert.equal(geometry.slots, 21);
  assert.equal(geometry.height, 21 * 18);
  assert.equal(geometry.pointY(37.0), 10 + 9);
  assert.equal(geometry.pointY(36.95), 10 + 18 + 9);
  assert.equal(geometry.lineY(37.0), 28);
  assert.equal(geometry.lineY(37.05), 10, 'one step above the range is the top edge');
  assert.equal(geometry.lineY(36.0), geometry.bottom);
  assert.equal(geometry.cellTempAt(12), 37.0);
  assert.equal(geometry.cellTempAt(29), 36.95);
  assert.equal(geometry.cellTempAt(9), null);
  assert.equal(geometry.lineTempAt(29), 37.0);
  assert.equal(geometry.lineTempAt(10), 37.0, 'a horizontal coverline stays inside the range');
  assert.equal(geometry.lineTempAt(10, true), 37.05, 'a vertical end may reach the top edge');
  assert.equal(geometry.lineTempAt(geometry.bottom + 40), 36.0);
  assert.equal(geometry.columnAt(45).key, '2026-11-03');
  assert.equal(geometry.columnAt(-1), null);
  assert.equal(geometry.dayX('2026-10-30'), -40, 'days outside the shown ones still have a place');
});

test('coverlines keep the classic stored format: placing, hitting and dragging', () => {
  const placed = placeValues(geometry, 31, geometry.lineY(36.5) + 2);
  assert.deepEqual(placed, {
    horizontalTemp: 36.5, horizontalStartKey: '2026-11-02', horizontalStartPosition: 'center',
    horizontalEndKey: '2026-11-04', horizontalEndPosition: 'end', verticalKey: '2026-11-02', verticalPosition: 'center',
    verticalTopTemp: COVERLINE_TOP_TEMP, verticalBottomTemp: 36.5,
  });
  assert.equal(COVERLINE_TOP_TEMP, 37.45);
  const shape = coverlineShape(placed, geometry);
  assert.deepEqual(shape.horizontal, { startX: 30, endX: 80, y: geometry.lineY(36.5) });
  assert.deepEqual(shape.vertical, { x: 30, topY: 10, bottomY: geometry.lineY(36.5) });
  assert.equal(coverlineTarget(placed, geometry, 80, shape.horizontal.y + 3), 'horizontal-end');
  assert.equal(coverlineTarget(placed, geometry, 55, shape.horizontal.y + 3), 'horizontal');
  assert.equal(coverlineTarget(placed, geometry, 32, 100), 'vertical');
  assert.equal(coverlineTarget(placed, geometry, 30, 12), 'vertical-top');
  assert.equal(coverlineTarget(placed, geometry, 60, 60), null);
  assert.equal(coverlineTarget({}, geometry, 30, 30), null);
  assert.deepEqual(dragValues('horizontal', geometry, 0, geometry.lineY(36.8)), { horizontalTemp: 36.8 });
  assert.deepEqual(dragValues('vertical', geometry, 59, 0), { verticalKey: '2026-11-04', verticalPosition: 'start' });
  assert.deepEqual(dragValues('horizontal-end', geometry, 78, 0), { horizontalEndKey: '2026-11-04', horizontalEndPosition: 'end' });
  assert.deepEqual(dragValues('vertical-top', geometry, 0, 10), { verticalTopTemp: 37.05 });
  assert.deepEqual(grabOffset('horizontal', placed, geometry, 50, shape.horizontal.y + 4), { dx: 0, dy: 4 });
  assert.deepEqual(anchorAt(500, geometry), { key: '2026-11-04', position: 'end' });
  const legacy = coverlineShape({ horizontalTemp: 36.4 }, geometry);
  assert.deepEqual(legacy.horizontal, { startX: 0, endX: 80, y: geometry.lineY(36.4) }, 'a bare horizontal line spans the chart');
  assert.equal(legacy.vertical, null);
});

test('a click finds the nearest measured or adjusted reading', () => {
  const shown = [{ key: 'a', temp: 36.5, adjustedTemp: 36.7 }, { key: 'b', temp: null, adjustedTemp: null }];
  const plot = createGeometry({ columns: shown, colWidth: 30, top: 0, step: 18, range: { min: 36.0, max: 37.0 } });
  assert.deepEqual(pointAt(plot, 15, plot.pointY(36.5) + 3), { key: 'a', type: 'temp' });
  assert.deepEqual(pointAt(plot, 16, plot.pointY(36.7)), { key: 'a', type: 'adjusted' });
  assert.equal(pointAt(plot, 45, 40), null);
});

test('the sheet draws what the user recorded and placed, and escapes user text', async () => {
  const { sheetMarkup, gutterMarkup, ledgerLayout, visibleGroups } = await import('../garden/chart/chart-draw.js');
  const day = (key, extra = {}) => ({
    key, date: new Date(`${key}T00:00:00`), cycleId: 'cycle-1', cycleDay: Number(key.slice(8)), temp: null, adjustedTemp: null, timeAdjustment: 0,
    measurementTime: '', tempFactors: '', bleeding: 'none', isFertile: false, isPeak: false, markers: { bbt: { value: '' }, mucus: { value: '' }, cervix: { value: '' } }, ...extra,
  });
  const columns = [
    day('2026-11-01', { temp: 36.4, bleeding: 'menstruation', bleedingIntensity: 'heavy' }),
    day('2026-11-02', { temp: 36.5, measurementTime: '08:30', timeAdjustment: -0.15, adjustedTemp: 36.35, tempFactors: 'stress', other: 'headache <script>' }),
    day('2026-11-03', { temp: 36.5, measurementTime: '07:00', isFertile: true, markers: { bbt: { value: '<b>1</b>' }, mucus: { value: 'P' }, cervix: { value: '' } } }),
    day('2026-11-05', { temp: 38.9, isPeak: true }),
    day('2026-11-07', { temp: 36.6 }),
    day('2026-11-09', { temp: 36.7 }),
  ].map((column, index) => ({ ...column, index }));
  const entries = { '2026-11-03': { crossedChartTemps: [36.6], sensation: 'wet' }, '2026-11-02': { other: 'headache <script>' } };
  const geometry = createGeometry({ columns, colWidth: 40, top: 30, step: 18, range: { min: 36.0, max: 37.0 } });
  const { markup, layout } = sheetMarkup(geometry, {
    entries, coverline: { horizontalTemp: 36.45 }, selectedKey: '2026-11-01', month: '2026-11', starts: ['2026-11-01'], todayKey: '2026-11-03',
  });
  assert.match(markup, /&lt;b&gt;1&lt;\/b&gt;/, 'a marker value is text, never markup');
  assert.doesNotMatch(markup, /<b>|<script>/);
  assert.match(markup, /headache &lt;script&gt;/);
  assert.equal((markup.match(/class="dc-pt[ "]/g) || []).length, 5, 'one ring per reading in scale');
  assert.match(markup, /class="dc-over"/, 'an out-of-scale reading is an arrow');
  assert.match(markup, /class="dc-adj"/);
  assert.match(markup, /class="dc-factor"/);
  assert.match(markup, /class="dc-line-gap"[^>]*d="M[\d.]+,[\d.]+L/, 'days without a reading are a dashed hair');
  assert.match(markup, /class="dc-cross"/);
  assert.match(markup, /class="dc-fertile"/);
  assert.match(markup, /class="dc-led-bleed"/);
  assert.match(markup, /class="dc-led-mark"/);
  assert.match(markup, /class="dc-cover"/);
  assert.match(markup, />08:30</, 'a reading moved by its time shows that time');
  assert.doesNotMatch(markup, />07:00</, 'the usual time is not repeated on every day');
  assert.match(markup, /dc-day[^"]*is-today/);
  assert.ok(layout.ledger.rows.length >= 10);
  assert.deepEqual(visibleGroups({ a: { temp: 36.5 } }), { cervix: false, symptoms: false });
  assert.equal(ledgerLayout({ a: { sex: true } }).rows.some(row => row.id === 'sexRow'), true);
  assert.equal(ledgerLayout({}).rows.some(row => row.group === 'cervix'), false, 'unrecorded groups stay hidden, as on the classic chart');
  const gutter = gutterMarkup(geometry, layout, 150);
  assert.match(gutter, />36.5</);
  assert.match(gutter, />°C</);
});

test('the chart scene keeps to the garden rules: tokens, hover, no loops, no inline styles, translated', async () => {
  const css = read('styles/spring/chart.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /--d-ink:\s*var\(--g-ink/, 'the chart palette is mapped onto the spring tokens');
  assert.doesNotMatch(css.replace(/@media \(hover: hover\)\s*\{[\s\S]*?\n\}/g, ''), /:hover/, 'hover only where it exists');
  assert.doesNotMatch(css, /\binfinite\b/);
  assert.doesNotMatch(css, /font-size:\s*[\d.]+px/, 'type sizes in rem');
  assert.match(css, /prefers-reduced-motion: reduce/);
  const { messages } = await import('../i18n/catalog.js');
  const missing = [];
  for (const file of ['chart-scene.js', 'chart-draw.js', 'chart-model.js', 'chart-geometry.js']) {
    const source = read(`garden/chart/${file}`);
    assert.doesNotMatch(source, /\.style\.|\.style\s*=|setProperty\(|<kbd|aria-keyshortcuts|\binfinite\b/, file);
    for (const [, key] of source.matchAll(/\bt\(\s*'([^']+)'/g)) if (messages[key.trim()]?.length !== 3) missing.push(`${file}: ${key}`);
    for (const [, key] of source.matchAll(/^\s*\['?\w+'?, '([^']+)'\]/gm)) if (messages[key.trim()]?.length !== 3) missing.push(`${file}: ${key}`);
    for (const [, key] of source.matchAll(/label: '([^']+)'/g)) if (messages[key.trim()]?.length !== 3) missing.push(`${file}: ${key}`);
  }
  assert.deepEqual(missing, []);
});

test('the spring chart page hands the chart scene to its module and keeps no classic chart paint', () => {
  const page = read('garden/spring/chart-page.js');
  assert.match(page, /createChartScene\(/);
  assert.match(page, /scene\.show\(/);
  assert.match(page, /scene\.destroy\(\)/, 'leaving hides the scene for good (destroy() hides it first)');
  assert.match(read('garden/chart/chart-scene.js'), /destroy\(\) \{\s*this\.hide\(\);/);
  assert.match(page, /scene\.cancelTool\(\)/);
  assert.doesNotMatch(page, /setChartThemeSource|map-scroll|action-toast/);
  assert.doesNotMatch(read('chart-palette.js'), /themeSource|refreshChartTheme/, 'the classic palette has no variant hook');
});

test('zoom keeps a day readable and the 0.05 °C cell at least 18 px', async () => {
  const { columnWidth, cellHeight, ZOOM_LEVELS } = await import('../garden/chart/chart-scene.js');
  assert.equal(columnWidth(1240, 31, 0), 40);
  assert.equal(columnWidth(1240, 200, 0), 14, 'a long window scrolls instead of shrinking below 14 px');
  assert.equal(columnWidth(1240, 31, 1), 60);
  assert.ok(columnWidth(1240, 10, ZOOM_LEVELS.length - 1) <= 104);
  assert.equal(cellHeight(21), 18.095238095238095);
  assert.equal(cellHeight(29), 18);
  assert.equal(cellHeight(10), 24);
});

test('the label gutter narrows on a phone and its row names fit it', async () => {
  const { gutterWidth } = await import('../garden/chart/chart-scene.js');
  const { fitLabel, fitLines, gutterMarkup } = await import('../garden/chart/chart-draw.js');
  assert.equal(gutterWidth(1440), 150, 'a wide window keeps the full gutter');
  assert.equal(gutterWidth(760), 150);
  assert.ok(gutterWidth(390) <= 96, 'a phone gives the plot the room');
  assert.ok(gutterWidth(320) <= gutterWidth(390));
  assert.ok(gutterWidth(600) > gutterWidth(390) && gutterWidth(600) < 150);
  const measure = text => text.length * 6;
  assert.equal(fitLabel('Sex', 60, measure), 'Sex', 'a short name stays whole');
  const cut = fitLabel('Additional symptoms', 60, measure);
  assert.ok(cut.endsWith('…') && measure(cut) <= 60, cut);
  assert.equal(fitLabel('Additional symptoms', 60, measure), 'Additiona…');
  assert.doesNotMatch(fitLabel('Peak Mucus', 36, measure), / …$/, 'no space before the ellipsis');
  assert.deepEqual(fitLines('Sex', 60, measure), ['Sex']);
  assert.deepEqual(fitLines('Height / Opening', 60, measure), ['Height /', 'Opening'], 'two lines split at a space');
  assert.deepEqual(fitLines('Additional symptoms', 60, measure), ['Additional', 'symptoms']);
  assert.equal(fitLines('Extraordinarily long', 60, measure).length, 1, 'no split that fits: one shortened line');

  const plot = createGeometry({ columns: [{ key: 'a', temp: 36.5 }], colWidth: 30, top: 30, step: 18, range: { min: 36.0, max: 37.0 } });
  const layout = { axisTop: 300, ledgerTop: 360, ledger: { rows: [{ label: 'Additional symptoms', group: 'symptoms', y: 0 }] } };
  const wide = gutterMarkup(plot, layout, 150);
  assert.match(wide, />Additional symptoms</);
  assert.match(wide, />Cycle day</);
  const narrow = gutterMarkup(plot, layout, 84, { compact: true, measure });
  assert.match(narrow, />CD</, 'the cycle day row uses its short name');
  assert.match(narrow, /<tspan[^>]*>Additional<\/tspan><tspan[^>]*>symptoms<\/tspan>/, 'on a phone a long row name takes two lines instead of an ellipsis');
  const tiny = gutterMarkup(plot, { ...layout, ledger: { rows: [{ label: 'Extraordinarily long', group: 'symptoms', y: 0 }] } }, 84, { compact: true, measure });
  assert.match(tiny, /…/, 'a word too long even for two lines still ends in an ellipsis');
  assert.match(narrow, /x="80"/, 'labels sit closer to the plot');
  const long = text => text.length * 9;
  const fitted = gutterMarkup(plot, layout, 150, { measure: long });
  assert.match(fitted, />Additional sym…</, 'a wide gutter also ends a name that would leave it in an ellipsis');
  assert.match(fitted, />Cycle day</, 'a name that fits stays whole');
});

test('the desktop chart keeps its label gutter inside the page', () => {
  const css = read('styles/spring/chart.css');
  const padding = Number(css.match(/\.gs-chart-host \.dc-page \{\s*position: relative;\s*padding: \S+ \S+ \S+ (\d+)px;/)[1]);
  const margin = Number(css.match(/\.gs-chart-host \.dc-chart \{[^}]*margin: \S+ \S+ \S+ (-?\d+)px;/)[1]);
  assert.ok(padding + margin >= 0, `the gutter starts ${padding + margin}px from the page edge`);
});

test('the phone tab bar keeps every full tool name as its accessible label and a short one under the icon', () => {
  const chart = read('garden/chart/chart-scene.js');
  assert.match(chart, /class="dc-tool" data-tool="\$\{id\}" aria-label="\$\{escapeHtml\(t\(label\)\)\}">\$\{interfaceIcon\(icon\)\}/);
  assert.match(chart, /PHONE_QUERY = '\(max-width: 760px\), \(max-height: 520px\) and \(orientation: landscape\)'/, 'only a phone, upright or on its side');
  const css = read('styles/spring/chart.css');
  assert.match(css, /\.gs-chart-host \.dc-dock :is\(\.dc-tool, \.dc-save\) \.interface-duotone,\n\.gs-chart-host \.dc-tool-short \{ display: none; \}/, 'the desktop dock stays full words only');
  assert.match(css, /\.gs-chart-host \.dc-dock :is\(\.dc-tool, \.dc-save\) \.interface-duotone \{ display: block;/, 'the phone shows the icons');
  assert.match(css, /\.gs-chart-host \.dc-dock \.dc-tool-short \{ display: block;/, 'the phone shows a short name under each icon');
  assert.match(chart, /class="dc-save" data-act="save-map" aria-label="\$\{escapeHtml\(t\('Save Map'\)\)\}"/, 'Save Map keeps its full name for screen readers');
});

test('cancelling a coverline tool that changed nothing writes nothing to the store', () => {
  const chart = read('garden/chart/chart-scene.js');
  assert.match(chart, /const changed = JSON\.stringify\(store\.coverlines\) !== JSON\.stringify\(coverDraft\)/);
  assert.match(chart, /if \(changed\) persist\(\)/);
});

test('a forgotten day before the map: the chart offers the day before its first day and keeps showing it', async () => {
  const { earlierDay, pickRun } = await import('../garden/chart/chart-model.js');
  const columns = keysFrom('2026-12-01', '2026-12-20').map((key, index) => ({ key, index }));
  const runs = cycleRuns(columns, ['2026-12-01', '2026-12-10']);
  assert.equal(earlierDay(runs), '2026-11-30', 'the day before the first recorded day, across the month edge');
  assert.equal(earlierDay([]), null, 'an empty map shows its whole month instead');
  // Before the day is written, the chart asked for 30 November stays on the first run.
  assert.equal(pickRun(runs, '2026-11-30', '2026-12'), runs[0]);
  // Once written, 30 November opens a run of its own ("before the first cycle") and is shown.
  const added = cycleRuns(keysFrom('2026-11-30', '2026-12-20').map((key, index) => ({ key, index })), ['2026-12-01', '2026-12-10']);
  assert.equal(pickRun(added, '2026-11-30', '2026-12').key, '2026-11-30');
  assert.equal(pickRun(added, '2026-12-10', '2026-12').key, '2026-12-10');
  assert.equal(pickRun(added, null, '2026-12').key, '2026-12-10', 'without a cycle the month picks the run filling most of it');
  assert.equal(pickRun([], '2026-11-30', '2026-12'), null);
});
