import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';
globalThis.localStorage = new MemoryStorage();
const { store } = await import('../store.js');
const { readMaps, createGardenMap, renameGardenMap, closeGardenMap, reopenGardenMap, deleteGardenMap, restoreGardenMap } = await import('../garden/spring/records.js');
const { ADD_MAP_KEY, mapFlowerLabel, mapFlowers, mapLayoutId, walkBounds, neighbourBuds, isBeforeMap } = await import('../garden/spring/garden-model.js');
const { createNavStore } = await import('../garden/spring/nav-store.js');

const TODAY = '2026-12-18';

test('every map is one flower of the garden line, oldest first', () => {
  const maps = [
    { id: 'b', name: 'Autumn', createdAt: '2026-09-01T10:00:00Z', status: 'closed', entries: { '2026-10-03': { temp: 36.5 }, '2026-09-20': { bleeding: 'menstruation' } } },
    { id: 'a', name: 'Spring', createdAt: '2026-03-01T10:00:00Z', status: 'closed', entries: {} },
    { id: 'c', name: 'Winter', createdAt: '2026-12-01T10:00:00Z', status: 'open', entries: { '2026-11-30': { temp: 36.4 } } },
  ];
  const flowers = mapFlowers(maps, { activeMapId: 'c', today: TODAY });
  assert.deepEqual(flowers.map(f => f.key), ['a', 'b', 'c']);
  const [spring, autumn, winter] = flowers;
  assert.equal(spring.monthKey, '2026-12', 'a map without records shows the current month');
  assert.equal(autumn.monthKey, '2026-10', 'another map shows the month of its last record');
  assert.equal(winter.monthKey, '2026-12', 'the active map shows the current month, like the title logo');
  assert.equal(autumn.info.recordedDays, 2, 'recorded days count the whole map, not one month');
  assert.equal(autumn.info.first, '2026-09-20');
  assert.equal(autumn.info.last, '2026-10-03');
  assert.equal(winter.info.isActive, true);
  assert.equal(autumn.info.isClosed, true);
  assert.equal(autumn.petals.length, 31, 'petals are the days of the shown month');
  assert.notEqual(spring.seed, autumn.seed);
  assert.equal(mapFlowerLabel(autumn.info), 'Autumn, 2 recorded days');
  assert.equal(mapFlowerLabel(winter.info), 'Winter, Active map, 1 recorded day');
  assert.equal(mapLayoutId('c'), 'flower-map-c');
});

test('the garden lists the stored maps with their own records and legacy fertile range', () => {
  store.reset();
  const first = store.createMap('First');
  store.entries['2026-11-02'] = { temp: 36.3 };
  const second = store.createMap('Second');
  store.maps[first.id].fertileRange = { start: '2026-11-04', end: '2026-11-04' };
  store.entries['2026-12-01'] = { temp: 36.6 };
  const maps = readMaps();
  assert.deepEqual(maps.map(m => m.id), [first.id, second.id]);
  assert.equal(maps[0].entries['2026-11-02'].temp, 36.3);
  assert.equal(maps[0].entries['2026-11-04'].isFertile, true, 'another map folds its own legacy range');
  assert.equal(maps[1].entries['2026-12-01'].temp, 36.6, 'the active map reads the live entries');
});

test('a new map is created and renamed through the classic store', () => {
  store.reset();
  store.createMap('Old');
  const created = createGardenMap('  New cycle ', { age: '31' });
  assert.ok(created);
  assert.equal(store.getActiveMapId(), created.id, 'the new map becomes the active map');
  assert.equal(store.getMap(created.id).name, 'New cycle');
  assert.equal(createGardenMap('   '), null, 'an empty name creates nothing');
  assert.equal(renameGardenMap(created.id, '  Renamed '), true);
  assert.equal(store.getMap(created.id).name, 'Renamed');
  assert.equal(renameGardenMap(created.id, ' '), false);
  assert.equal(store.getMap(created.id).name, 'Renamed');
});

test('the active map is closed through the classic store and reopened by Undo', () => {
  store.reset();
  const other = store.createMap('Other');
  const map = store.createMap('Current');
  store.entries['2026-12-01'] = { temp: 36.5 };
  assert.equal(closeGardenMap(other.id), false, 'only the map that is open in the garden can be closed');
  assert.equal(store.getMap(other.id).status, 'open');
  assert.equal(closeGardenMap(map.id), true);
  assert.equal(store.getMap(map.id).status, 'closed');
  assert.equal(store.getActiveMapId(), null, 'a closed map is no longer the active map');
  assert.equal(store.getMap(map.id).entries['2026-12-01'].temp, 36.5, 'its records are kept');
  assert.equal(reopenGardenMap(map.id), true);
  assert.equal(store.getMap(map.id).status, 'open');
  assert.equal(store.getActiveMapId(), map.id, 'Undo makes it the active map again');
});

test('a map is deleted with a snapshot that Undo brings back', () => {
  store.reset();
  const kept = store.createMap('Kept');
  const map = store.createMap('Gone');
  store.entries['2026-12-02'] = { temp: 36.7 };
  const snapshot = deleteGardenMap(map.id);
  assert.ok(snapshot);
  assert.equal(store.getMap(map.id), null);
  assert.equal(store.getActiveMapId(), null);
  assert.ok(store.getMap(kept.id), 'other maps stay');
  assert.equal(deleteGardenMap('missing'), null, 'a missing map deletes nothing');
  assert.equal(restoreGardenMap(snapshot), true);
  assert.equal(store.getMap(map.id).entries['2026-12-02'].temp, 36.7);
  assert.equal(store.getActiveMapId(), map.id, 'the restored map is active again when nothing else was opened');
  assert.equal(restoreGardenMap(snapshot), false, 'a map is restored only once');
});

test('the garden line steps over maps and the plus at its end', () => {
  const keys = ['a', 'b', ADD_MAP_KEY];
  const nav = createNavStore({ today: () => TODAY, gardenKeys: () => keys, initial: { focusMap: 'a' } });
  nav.enterGarden();
  nav.focusMapBy(5);
  assert.equal(nav.get().focusMap, ADD_MAP_KEY, 'focus is clamped to the plus');
  nav.focusMapBy(-1);
  assert.equal(nav.get().focusMap, 'b');
  nav.setFocusMap('missing');
  assert.equal(nav.get().focusMap, 'b');
  nav.pluckMap('b', '2026-10');
  assert.equal(nav.get().scene, 'month');
  assert.equal(nav.get().openMonth, '2026-10');
  assert.equal(nav.get().focusDay, '2026-10-01');
  nav.back();
  assert.equal(nav.get().scene, 'garden');
  assert.equal(nav.get().focusMap, 'b', 'back returns to the map that was opened');
});

test('a flower follows the day into the neighbouring month, one month before the map at most', () => {
  let first = '2026-12';
  const nav = createNavStore({ today: () => TODAY, gardenKeys: () => ['a'], firstMonth: () => first });
  assert.equal(typeof nav.shiftMonth, 'undefined', 'a map flower has no month switch');
  nav.pluckMap('a', '2026-12');
  assert.equal(nav.get().focusDay, TODAY, 'the current month lifts today');
  nav.setFocusDay('2026-12-01');
  nav.stepFocusDay(-1);
  assert.equal(nav.get().focusDay, '2026-11-30', 'Previous day on the 1st goes to the last day of the month before');
  assert.equal(nav.get().openMonth, '2026-11', 'and the flower turns to that month');
  nav.stepFocusDay(1);
  assert.deepEqual([nav.get().focusDay, nav.get().openMonth], ['2026-12-01', '2026-12']);
  nav.setFocusDay('2026-11-01');
  nav.stepFocusDay(-1);
  assert.deepEqual([nav.get().focusDay, nav.get().openMonth], ['2026-11-01', '2026-11'], 'one empty month before the map, no further');
  nav.setFocusDay('2026-10-31');
  assert.equal(nav.get().focusDay, '2026-11-01', 'a bud past that edge is not offered either');
  first = '2026-11';
  nav.stepFocusDay(-1);
  assert.deepEqual([nav.get().focusDay, nav.get().openMonth], ['2026-10-31', '2026-10'], 'a record in November moves the edge a month back');
  nav.pluckMap('a', '2026-12');
  nav.setFocusDay('2026-12-31');
  nav.stepFocusDay(1);
  assert.deepEqual([nav.get().focusDay, nav.get().openMonth], ['2026-12-31', '2026-12'], 'a month that has not started stays shut');
  first = '2026-12';
  nav.openDayPage('2026-12-01');
  nav.shiftOpenDay('2026-11-30');
  assert.deepEqual([nav.get().openDay, nav.get().openMonth], ['2026-11-30', '2026-11'], 'the day page crosses the edge too');
  nav.shiftOpenDay('2026-10-31');
  assert.equal(nav.get().openDay, '2026-11-30', 'but not past the month before the map');
  nav.shiftOpenDay('2026-12-19');
  assert.equal(nav.get().openDay, '2026-11-30', 'and never opens a future day');
});

test('walk bounds: from the month before the map\'s first month to today', () => {
  assert.deepEqual(walkBounds('2026-12', TODAY), { min: '2026-11-01', max: TODAY });
  assert.deepEqual(walkBounds(null, TODAY), { min: '2026-11-01', max: TODAY }, 'a map without a first month starts this month');
});

test('buds at the flower\'s ends: the neighbouring months\' nearest days inside the walk', () => {
  const bounds = walkBounds('2026-11', TODAY);
  assert.deepEqual(neighbourBuds('2026-11', bounds), { before: ['2026-10-29', '2026-10-30', '2026-10-31'], after: ['2026-12-01', '2026-12-02', '2026-12-03'] });
  assert.deepEqual(neighbourBuds('2026-10', bounds).before, [], 'no bud before the month before the map');
  assert.deepEqual(neighbourBuds('2026-12', bounds).after, [], 'no bud for a month that has not started');
  assert.deepEqual(neighbourBuds('2026-12', walkBounds('2026-12', '2027-01-02')).after, ['2027-01-01', '2027-01-02'], 'and none for a future day');
  assert.equal(isBeforeMap('2026-10', '2026-11'), true);
  assert.equal(isBeforeMap('2026-11', '2026-11'), false);
  assert.equal(isBeforeMap('2026-11', null), false);
});
