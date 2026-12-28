import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';

const { ADD_MAP_KEY, mapCountLabel, mapFlowers, mapYear, yearMarks, yearStepKey } = await import('../garden/spring/garden-model.js');

const TODAY = '2026-12-18';
const map = (id, createdAt, recordKeys = []) => ({
  id, name: id, createdAt, status: 'closed',
  entries: Object.fromEntries(recordKeys.map(key => [key, { temp: 36.5 }])),
});
const MAPS = [
  map('solo23', '2023-05-01T08:00:00Z', ['2023-05-10']),
  map('a24', '2024-04-01T08:00:00Z'), map('b24', '2024-07-01T08:00:00Z'), map('c24', '2024-10-01T08:00:00Z'),
  map('a25', '2025-01-01T08:00:00Z'), map('b25', '2025-06-01T08:00:00Z'),
  map('now', '2026-11-01T08:00:00Z', ['2026-12-10']),
];
const keys = [...mapFlowers(MAPS, { activeMapId: 'now', today: TODAY }).map(f => f.key), ADD_MAP_KEY];

test('a map stands in the year it was founded, which is the line order', () => {
  assert.equal(mapYear(map('x', '2024-12-20T08:00:00Z', ['2025-01-04']), TODAY), 2024);
  assert.equal(mapYear({ id: 'x', entries: { '2022-03-01': { temp: 36.5 } } }, TODAY), 2022, 'no date: its first record');
  assert.equal(mapYear({ id: 'x', entries: {} }, TODAY), 2026);
});

test('every year that starts on the line gets a milestone at its first map', () => {
  assert.deepEqual(yearMarks(keys, MAPS, TODAY), [
    { year: 2023, key: 'solo23', index: 0, count: 1 },
    { year: 2024, key: 'a24', index: 1, count: 3 },
    { year: 2025, key: 'a25', index: 4, count: 2 },
    { year: 2026, key: 'now', index: 6, count: 1 },
  ]);
  const oneYear = MAPS.slice(1, 4);
  assert.deepEqual(yearMarks(oneYear.map(m => m.id), oneYear, TODAY), [], 'one year needs no milestone');
  assert.deepEqual(yearMarks([], [], TODAY), []);
});

test('a year step lands on the first map of the year before or after', () => {
  const marks = yearMarks(keys, MAPS, TODAY);
  assert.equal(yearStepKey(marks, keys, 'b24', 1), 'a25');
  assert.equal(yearStepKey(marks, keys, 'b24', -1), 'a24', 'back from inside a year: its start first');
  assert.equal(yearStepKey(marks, keys, 'a24', -1), 'solo23');
  assert.equal(yearStepKey(marks, keys, 'now', 1), null);
  assert.equal(yearStepKey(marks, keys, ADD_MAP_KEY, -1), 'now');
  assert.equal(yearStepKey([], keys, 'b24', 1), null);
});

test('map counts use the language plural forms', async () => {
  const { setLanguage } = await import('../i18n.js');
  assert.equal(mapCountLabel(1), '1 map');
  assert.equal(mapCountLabel(4), '4 maps');
  setLanguage('cs', new MemoryStorage());
  assert.equal(mapCountLabel(1), '1 mapa');
  assert.equal(mapCountLabel(3), '3 mapy');
  assert.equal(mapCountLabel(12), '12 map');
  setLanguage('uk', new MemoryStorage());
  assert.equal(mapCountLabel(2), '2 карти');
  assert.equal(mapCountLabel(5), '5 карт');
  setLanguage('en', new MemoryStorage());
});
