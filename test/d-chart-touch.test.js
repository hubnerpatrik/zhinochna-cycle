import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';
import { pinchLevel, swipeStep, touchLevel, plotStep, PRESS_SLOP } from '../garden/chart/chart-touch.js';
import { createGeometry, coverlineTarget } from '../garden/chart/chart-geometry.js';

globalThis.localStorage ??= new MemoryStorage();

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const widths = [20, 30, 40, 60, 80];
const widthAt = level => widths[level];

test('a pinch lands on the zoom level nearest to the width the fingers asked for', () => {
  assert.equal(pinchLevel(widthAt, widths.length, 0, 1), 0, 'no spread keeps the level');
  assert.equal(pinchLevel(widthAt, widths.length, 0, 1.6), 1, '32 px is nearest to 30');
  assert.equal(pinchLevel(widthAt, widths.length, 0, 2.6), 3, '52 px is nearest to 60');
  assert.equal(pinchLevel(widthAt, widths.length, 2, 0.5), 0, 'pinching in steps back');
  assert.equal(pinchLevel(widthAt, widths.length, 0, 9), 4, 'never past the last level');
  assert.equal(pinchLevel(widthAt, widths.length, 4, 0.1), 0, 'never under the first');
});

test('a quick sideways swipe steps one cycle; a slow, short or vertical one does not', () => {
  assert.equal(swipeStep({ dx: -90, dy: 10, dt: 250 }), 1, 'right to left = the next cycle');
  assert.equal(swipeStep({ dx: 90, dy: -12, dt: 250 }), -1, 'left to right = the cycle before');
  assert.equal(swipeStep({ dx: 30, dy: 0, dt: 150 }), 0, 'too short');
  assert.equal(swipeStep({ dx: 90, dy: 80, dt: 250 }), 0, 'mostly vertical: the page scrolls');
  assert.equal(swipeStep({ dx: 90, dy: 0, dt: 1400 }), 0, 'too slow: a drag, not a swipe');
});

test('touch tools zoom in until a day is wide enough for a fingertip', () => {
  assert.equal(touchLevel(widthAt, widths.length, 0, 28), 1);
  assert.equal(touchLevel(widthAt, widths.length, 2, 28), 2, 'already wide enough: the level stays');
  assert.equal(touchLevel(widthAt, widths.length, 0, 200), 4, 'the last level when none is wide enough');
});

test('a short landscape screen fits the whole plot; tools keep the 18 px cell', () => {
  assert.equal(plotStep(21, { viewportHeight: 900 }), 18.095238095238095, 'a tall window keeps the usual height');
  const short = plotStep(21, { viewportHeight: 390 });
  assert.ok(short * 21 <= 390 - 120, 'the plot fits under the heading on a 390 px tall phone');
  assert.ok(short >= 10, 'a cell never shrinks under 10 px');
  assert.equal(plotStep(21, { viewportHeight: 390, tool: true }), 18.095238095238095, 'a tool keeps cells big enough to tap');
});

test('a finger reaches coverlines from further away than a mouse', () => {
  const columns = Array.from({ length: 20 }, (_, index) => ({ key: `2026-12-${String(index + 1).padStart(2, '0')}`, index }));
  const geometry = createGeometry({ columns, colWidth: 20, top: 0, step: 18, range: { min: 36.2, max: 37.2 } });
  const values = { horizontalTemp: 36.6, horizontalStartKey: '2026-12-03', horizontalEndKey: '2026-12-13' };
  const y = geometry.lineY(36.6);
  assert.equal(coverlineTarget(values, geometry, 140, y + 16), null, 'a mouse 16 px away misses');
  assert.equal(coverlineTarget(values, geometry, 140, y + 16, { reach: 1.8 }), 'horizontal', 'a finger 16 px away grabs it');
});

test('the press slop stays under the browser pan threshold, so a held finger is not taken for a scroll', () => {
  assert.ok(PRESS_SLOP > 0 && PRESS_SLOP < 15);
});

test('the chart scene answers touches with the shared haptics helper and keeps visible buttons for every gesture', () => {
  const scene = read('garden/chart/chart-scene.js');
  assert.match(scene, /from '\.\.\/spring\/haptics\.js'/);
  assert.doesNotMatch(scene, /navigator\.vibrate/, 'no own vibration code');
  assert.match(scene, /data-cycle="-1"/, 'cycle steps stay as buttons beside the swipe');
  assert.match(scene, /data-zoom="1"/, 'zoom stays as buttons beside the pinch');
  assert.match(scene, /dc-daybar/, 'a day bar keeps the chosen day in view while the plot is');
  const css = read('styles/spring/chart.css');
  assert.match(css, /-webkit-touch-callout:\s*none/, 'a long press never opens the system callout over the plot');
  assert.match(css, /orientation:\s*landscape/, 'a phone on its side gets its own layout');
});
