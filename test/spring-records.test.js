import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';
globalThis.localStorage = new MemoryStorage();
const { store } = await import('../store.js');
const { readEntries, saveEntry, clearEntry } = await import('../garden/spring/records.js');


test('the garden saves through the classic store and keeps chart-only fields', () => {
  store.reset(); store.createMap('Garden');
  store.entries['2026-12-01'] = { temp: 36.4, markerColor: 'green', crossedRows: ['sexRow'] };
  assert.equal(saveEntry('2026-12-01', { temp: 36.55, isFertile: true }), true);
  assert.deepEqual(store.entries['2026-12-01'], { markerColor: 'green', crossedRows: ['sexRow'], temp: 36.55, isFertile: true });
  assert.equal(readEntries()['2026-12-01'].isFertile, true);
  assert.equal(saveEntry('2026-12-01', { temp: 36.55 }), true);
  assert.equal(store.entries['2026-12-01'].isFertile, undefined, 'unmarking removes the hand-set mark');
  assert.ok(store.getActiveMap().entries['2026-12-01'], 'the active map is saved');
});

test('the day page edits the chart markers like the classic Markers editor', () => {
  store.reset(); store.createMap('Garden');
  store.entries['2026-12-04'] = { temp: 36.4, marker: '2', markerColor: 'blue' };
  const markers = { bbt: { value: '1', pointType: 'temp' }, mucus: { value: '', pointType: 'temp' }, cervix: { value: '', pointType: 'temp' } };
  assert.equal(saveEntry('2026-12-04', { temp: 36.4, markers }), true);
  assert.deepEqual(store.entries['2026-12-04'], { markerColor: 'blue', temp: 36.4, markers }, 'the legacy single marker is replaced');
});

test('clearing a day drops what the day page shows but keeps crossed cells; an empty day disappears', () => {
  store.reset(); store.createMap('Garden');
  store.entries['2026-12-02'] = { temp: 36.4, markers: { bbt: { value: '1' } }, crossedRows: ['sexRow'] };
  store.entries['2026-12-03'] = { bleeding: 'menstruation' };
  assert.equal(clearEntry('2026-12-02'), true);
  assert.deepEqual(store.entries['2026-12-02'], { crossedRows: ['sexRow'] });
  assert.equal(clearEntry('2026-12-03'), true);
  assert.equal(store.entries['2026-12-03'], undefined);
});

test('a legacy fertile range shows as hand-set marks in the garden', () => {
  store.reset(); store.createMap('Garden');
  store.fertileRange = { start: '2026-12-05', end: '2026-12-06' };
  const entries = readEntries();
  assert.equal(entries['2026-12-05'].isFertile, true);
  assert.equal(entries['2026-12-06'].isFertile, true);
  assert.equal(entries['2026-12-07'], undefined);
});
