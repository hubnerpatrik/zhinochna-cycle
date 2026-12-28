import test from 'node:test';
import assert from 'node:assert/strict';
const { ADD_MAP_KEY, createYearWall, mapFlowers, mapYear, yearMarks, yearStepKey } = await import('../garden/spring/garden-model.js');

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

test('the year wall stops a step into another year once, then lets the next one cross', () => {
  const wall = createYearWall({ settle: 300 });
  assert.equal(wall.check(2025, 2025, 0), 'step');
  assert.equal(wall.check(2025, 2026, 1000), 'bump');
  assert.equal(wall.check(2025, 2026, 1100), 'wait'); // still bumping (a fast wheel)
  assert.equal(wall.check(2025, 2026, 1500), 'cross');
  assert.equal(wall.check(2026, 2025, 2000), 'bump'); // back again: the wall stands again
  assert.equal(wall.check(2026, 2026, 2100), 'step'); // walking away takes the wall down
  assert.equal(wall.check(2026, 2025, 2200), 'bump');
});

test('a wheel that keeps turning against the wall does not cross until it rests', () => {
  const wall = createYearWall({ settle: 300 });
  assert.equal(wall.check(2025, 2026, 0, { extend: true }), 'bump');
  assert.equal(wall.check(2025, 2026, 250, { extend: true }), 'wait');
  assert.equal(wall.check(2025, 2026, 500, { extend: true }), 'wait'); // 250 ms after the last turn
  assert.equal(wall.check(2025, 2026, 900, { extend: true }), 'cross');
});

test('no wall without a year on one side (the new map button)', () => {
  const wall = createYearWall();
  assert.equal(wall.check(2026, null, 0), 'step');
  wall.check(2025, 2026, 0);
  wall.reset();
  assert.equal(wall.check(2025, 2026, 5000), 'bump');
});
