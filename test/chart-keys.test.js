import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGeometry, coverlineShape, COVERLINE_TOP_TEMP } from '../garden/chart/chart-geometry.js';
import { chartKeyCommand, stepCellTemp, startCellTemp, keyPlaceCoverline, nudgeCoverline } from '../garden/chart/chart-keys.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const columns = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((key, index) => ({ key, index }));
const geometry = createGeometry({ columns, colWidth: 20, top: 0, step: 10, range: { min: 36.2, max: 36.8 } });

test('without a tool the keys keep their meaning: days, cycles and Enter opens the day', () => {
  assert.deepEqual(chartKeyCommand('ArrowLeft', null), { type: 'day', move: -1 });
  assert.deepEqual(chartKeyCommand('End', null), { type: 'day', move: 'last' });
  assert.deepEqual(chartKeyCommand('PageDown', null), { type: 'cycle', step: 1 });
  assert.deepEqual(chartKeyCommand('Enter', null), { type: 'edit' });
  assert.equal(chartKeyCommand('ArrowUp', null), null, 'up and down still scroll the page');
  assert.equal(chartKeyCommand(' ', null), null);
});

test('marker mode: Enter or Space opens the markers of the selected day', () => {
  assert.deepEqual(chartKeyCommand('Enter', 'markers'), { type: 'markers' });
  assert.deepEqual(chartKeyCommand(' ', 'markers'), { type: 'markers' });
  assert.deepEqual(chartKeyCommand('ArrowRight', 'markers'), { type: 'day', move: 1 });
  assert.equal(chartKeyCommand('PageUp', 'markers'), null, 'a tool keeps the cycle');
});

test('cross cells: up and down pick a cell of the selected day, Enter or Space crosses it', () => {
  assert.deepEqual(chartKeyCommand('ArrowUp', 'cross'), { type: 'cell', step: 1 });
  assert.deepEqual(chartKeyCommand('ArrowDown', 'cross'), { type: 'cell', step: -1 });
  assert.deepEqual(chartKeyCommand('Enter', 'cross'), { type: 'toggle-cell' });
  assert.deepEqual(chartKeyCommand(' ', 'cross'), { type: 'toggle-cell' });
  assert.equal(stepCellTemp(36.5, 1, geometry.range), 36.55);
  assert.equal(stepCellTemp(36.8, 1, geometry.range), 36.8, 'stays on the scale');
  assert.equal(stepCellTemp(36.2, -1, geometry.range), 36.2);
  assert.equal(startCellTemp(36.45, geometry.range), 36.45, 'starts on the reading of the day');
  assert.equal(startCellTemp(null, geometry.range), 36.5, 'or in the middle of the scale');
  assert.equal(startCellTemp(37.5, geometry.range), 36.8, 'a reading off the scale starts on its edge');
});

test('coverline: Enter places the L at the selected day, up and down move the line by 0.05 °C', () => {
  assert.deepEqual(chartKeyCommand('Enter', 'coverline'), { type: 'place-line' });
  assert.deepEqual(chartKeyCommand('ArrowUp', 'coverline'), { type: 'line', step: 1 });
  const placed = keyPlaceCoverline({}, geometry, 1, 36.45);
  assert.deepEqual(placed, {
    horizontalTemp: 36.45, horizontalStartKey: '2026-12-02', horizontalStartPosition: 'start',
    horizontalEndKey: '2026-12-04', horizontalEndPosition: 'end', verticalKey: '2026-12-02', verticalPosition: 'start',
    verticalTopTemp: COVERLINE_TOP_TEMP, verticalBottomTemp: 36.45,
  });
  assert.equal(coverlineShape(placed, geometry).vertical.x, 20, 'the vertical line stands on the start of the day');

  // A placed line moves to another day and keeps its height and its far ends.
  const moved = keyPlaceCoverline({ ...placed, horizontalEndKey: '2026-12-03', horizontalEndPosition: 'center' }, geometry, 2, 36.7);
  assert.deepEqual(moved, { horizontalStartKey: '2026-12-03', horizontalStartPosition: 'start', verticalKey: '2026-12-03', verticalPosition: 'start' });

  // The L stays joined as the line moves; a vertical line ending elsewhere stays where it is.
  assert.deepEqual(nudgeCoverline(placed, 1, geometry.range), { horizontalTemp: 36.5, verticalBottomTemp: 36.5 });
  assert.deepEqual(nudgeCoverline({ ...placed, verticalBottomTemp: 36.3 }, -1, geometry.range), { horizontalTemp: 36.4 });
  assert.equal(nudgeCoverline({ ...placed, horizontalTemp: 36.8 }, 1, geometry.range), null, 'not above the scale');
  assert.equal(nudgeCoverline({}, 1, geometry.range), null, 'nothing to move before a line is placed');
});

test('the chart scene wires the keys and shows the picked cell only to the keyboard', () => {
  const scene = read('garden/chart/chart-scene.js');
  assert.match(scene, /chartKeyCommand\(event\.key, tool\)/);
  assert.match(scene, /command\.type === 'markers'\) openMarkersModal\(\)/);
  assert.match(scene, /store\.toggleCrossedCell\(store\.selectedKey, cellTemp\)/);
  const css = read('styles/spring/chart.css');
  assert.match(css, /\.dc-cell-cursor \{[^}]*opacity: 0;/);
  assert.match(css, /\.dc-scene\.is-keys \.dc-scroll:focus \.dc-cell-cursor \{ opacity: 1; \}/);
});
