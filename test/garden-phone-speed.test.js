// Phones: scene changes, the month scrub and the day swipe must not redo work (2026-12-28).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';
globalThis.localStorage = new MemoryStorage();
const { store } = await import('../store.js');
const { readMaps, recordsSignature } = await import('../garden/spring/records.js');
const { createNavStore, onlyChartCycleNoted } = await import('../garden/spring/nav-store.js');

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const flat = css => css.replace(/\s+/g, ' ');
const navAt = () => createNavStore({ today: () => '2026-12-28', gardenKeys: () => ['map-a'], firstMonth: () => '2026-01' });

test('a nav change that changes nothing tells nobody (no whole-stage render)', () => {
  const nav = navAt();
  nav.set({ scene: 'month', openMap: 'map-a', openMonth: '2026-12', focusDay: '2026-12-10' });
  let calls = 0;
  nav.subscribe(() => { calls += 1; });
  nav.setFocusDay('2026-12-10');
  assert.equal(calls, 0, 'a petal that takes focus reports the day already shown');
  nav.setFocusDay('2026-12-11');
  assert.equal(calls, 1);
});

test('the chart noting the cycle it shows is not a change of what the stage shows', () => {
  const prev = { scene: 'chart', openMonth: '2026-12', chartCycle: null, focusDay: '2026-12-10' };
  assert.equal(onlyChartCycleNoted({ ...prev, chartCycle: '2026-11-29' }, prev), true);
  assert.equal(onlyChartCycleNoted({ ...prev, chartCycle: '2026-11-29', openMonth: '2026-11' }, prev), false, 'a step to another cycle moves the flower behind');
  assert.equal(onlyChartCycleNoted({ ...prev, scene: 'month', chartCycle: '2026-11-29' }, prev), false);
  const stage = src('garden/spring/stage.js');
  assert.match(stage, /if \(onlyChartCycleNoted\(s, prev\)\) return;/);
  const page = src('garden/spring/chart-page.js');
  assert.match(page, /next\.cycleKey !== noted/, 'the noted cycle is already drawn: no second draw');
});

test('the records read the same until a day, a map, the profile or the language changes', () => {
  store.reset(); store.createMap('Garden');
  store.entries['2026-12-01'] = { temp: 36.5 };
  const before = recordsSignature(readMaps(), 'cs');
  assert.equal(recordsSignature(readMaps(), 'cs'), before, 'fresh copies of the same records');
  assert.notEqual(recordsSignature(readMaps(), 'sk'), before);
  store.entries['2026-12-02'] = { temp: 36.6 };
  store.getActiveMap().entries = store.entries;
  assert.notEqual(recordsSignature(readMaps(), 'cs'), before);
});

test('a classic render under the garden redraws the stage only when its records changed', () => {
  const stage = src('garden/spring/stage.js');
  assert.match(stage, /const onRecords = \(\) => refresh\(\{ force: false \}\);/);
  assert.match(stage, /if \(!stage\.hidden\) \{ refresh\(\{ force: false \}\); return; \}/, 'resume while shown = a classic render passing by');
  assert.match(stage, /if \(!force && signature === drawnFrom\) return;/);
  const mobile = src('active-map/mobile-map.js');
  assert.match(mobile, /if \(renderFrame !== null \|\| !active\(\) \|\| shellCoversStage\(\)\) return;/,
    'the hidden classic dock resizing under the garden must not render the classic app (and with it the stage)');
});

test('scene changes and the month scrub read no layout in the middle of their writes', () => {
  const wipe = src('garden/spring/scene-wipe.js');
  assert.match(wipe, /const width = shot\.width \?\? window\.innerWidth;/);
  assert.match(src('garden/spring/stage.js'), /shot: \{ id: Date\.now\(\), width: viewport\.width, height: viewport\.height, \.\.\.shot \}/);
  const bloom = src('garden/spring/month-bloom.js');
  assert.doesNotMatch(bloom, /\.tabIndex !==/, 'the tabIndex getter updates the page style once per petal');
  assert.match(bloom, /const frozen = !props\.dimmed && panel && panel\.shownDay\(\) !== props\.focusDay \? panel\.measure\(\) : UNMEASURED;/,
    'only a new day in a visible panel needs the boxes of its leaving pieces');
  assert.match(bloom, /if \(byKeyboard && active instanceof HTMLElement/, 'focus follows the day for keys, never for a scrubbing finger');
  const garden = src('garden/spring/garden-scene.js');
  assert.doesNotMatch(garden, /row\.offsetWidth/, 'the map menu measures its tags with a ResizeObserver');
});

test('the chart paper for classic editors hangs on a class, not on body:has()', () => {
  const css = flat(src('styles/spring/chart.css'));
  assert.doesNotMatch(css, /body:has\(\.gs-stage\[data-scene="chart"\]/, 'a :has() on body re-checks the page on every DOM insertion');
  assert.match(css, /:root\.gs-chart-open\.gs-chart-open body \{ --surface: #fffdf8;/);
  assert.match(src('garden/spring/stage.js'), /classList\.toggle\('gs-chart-open', !stage\.hidden && nav\.get\(\)\.scene === 'chart'\)/);
});
