import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';

const {
  ADD_MAP_KEY, gardenFlowers, gardenLineKeys, groupKey, isGroupKey, lineKeyOf, mapCountLabel, mapYear,
} = await import('../garden/spring/garden-model.js');
const { openYearsPreference } = await import('../garden/spring/garden-folds.js');
const { createNavStore } = await import('../garden/spring/nav-store.js');

const TODAY = '2026-12-18';

const map = (id, createdAt, recordKeys = [], extra = {}) => ({
  id, name: id, createdAt, status: 'closed',
  entries: Object.fromEntries(recordKeys.map(key => [key, { temp: 36.5 }])),
  ...extra,
});

// Twelve monthly maps of 2024, two of 2025, one alone in 2023 and two of this year.
const MONTHLY_2024 = Array.from({ length: 12 }, (_, i) => {
  const m = String(i + 1).padStart(2, '0');
  return map(`m24-${m}`, `2024-${m}-01T08:00:00Z`, [`2024-${m}-03`]);
});
const MAPS = [
  map('solo23', '2023-05-01T08:00:00Z', ['2023-05-10']),
  ...MONTHLY_2024,
  map('a25', '2025-01-01T08:00:00Z', ['2025-02-10']),
  map('b25', '2025-06-01T08:00:00Z', ['2025-07-10']),
  map('now1', '2026-02-01T08:00:00Z', ['2026-03-10']),
  map('now2', '2026-11-01T08:00:00Z', ['2026-12-10'], { status: 'open' }),
];

test('a map belongs to the year of its last record, else the year it was founded', () => {
  assert.equal(mapYear(map('x', '2024-12-20T08:00:00Z', ['2024-12-21', '2025-01-04']), TODAY), 2025);
  assert.equal(mapYear(map('x', '2024-12-20T08:00:00Z'), TODAY), 2024);
  // A day marked ahead of today (a planned fertile mark) does not move the map.
  assert.equal(mapYear(map('x', '2025-12-01T08:00:00Z', ['2025-12-02', '2026-12-30']), TODAY), 2025);
  assert.equal(mapYear({ id: 'x', entries: {} }, TODAY), 2026);
});

test('older years with two or more maps fold into one small garden named by the year', () => {
  const keys = gardenLineKeys(MAPS, { activeMapId: 'now2', today: TODAY });
  assert.deepEqual(keys, ['solo23', groupKey(2024), groupKey(2025), 'now1', 'now2'],
    'a lone map of a past year stays a flower; this year never folds');
  const flowers = gardenFlowers(MAPS, { activeMapId: 'now2', today: TODAY });
  const y24 = flowers.find(f => f.key === groupKey(2024));
  assert.equal(y24.isGroup, true);
  assert.equal(y24.year, 2024);
  assert.equal(y24.open, false);
  assert.equal(y24.members.length, 12);
  assert.deepEqual(y24.members.map(f => f.key), MONTHLY_2024.map(m => m.id), 'members keep the line order');
  assert.equal(y24.info.mapCount, 12);
  assert.equal(y24.info.recordedDays, 12);
  assert.equal(isGroupKey(y24.key), true);
  assert.equal(isGroupKey('now1'), false);
  assert.equal(isGroupKey(ADD_MAP_KEY), false);
});

test('the active map never hides in a small garden', () => {
  const keys = gardenLineKeys(MAPS, { activeMapId: 'm24-05', today: TODAY });
  assert.deepEqual(keys.slice(0, 4), ['solo23', groupKey(2024), 'm24-05', groupKey(2025)],
    'the active map stands right after its year, the rest of the year stays folded');
  const y24 = gardenFlowers(MAPS, { activeMapId: 'm24-05', today: TODAY }).find(f => f.key === groupKey(2024));
  assert.equal(y24.members.length, 11);
  // With only one other map left in its year, that year does not fold at all.
  const keys25 = gardenLineKeys(MAPS, { activeMapId: 'a25', today: TODAY });
  assert.deepEqual(keys25.slice(2), ['a25', 'b25', 'now1', 'now2']);
});

test('an unfolded year keeps its small garden, followed by its maps', () => {
  const opts = { activeMapId: 'now2', today: TODAY, openYears: [2025] };
  assert.deepEqual(gardenLineKeys(MAPS, opts), ['solo23', groupKey(2024), groupKey(2025), 'a25', 'b25', 'now1', 'now2']);
  const y25 = gardenFlowers(MAPS, opts).find(f => f.key === groupKey(2025));
  assert.equal(y25.open, true);
});

test('a map folded away is reached through its small garden', () => {
  const opts = { activeMapId: 'now2', today: TODAY };
  assert.equal(lineKeyOf(MAPS, 'm24-07', opts), groupKey(2024));
  assert.equal(lineKeyOf(MAPS, 'now1', opts), 'now1');
  assert.equal(lineKeyOf(MAPS, ADD_MAP_KEY, opts), ADD_MAP_KEY);
  assert.equal(lineKeyOf(MAPS, 'm24-07', { ...opts, openYears: [2024] }), 'm24-07');
});

test('the garden navigation focuses the small garden of a folded map', () => {
  const opts = { activeMapId: 'now2', today: TODAY };
  const nav = createNavStore({
    gardenKeys: () => [...gardenLineKeys(MAPS, opts), ADD_MAP_KEY],
    focusKeyOf: key => lineKeyOf(MAPS, key, opts),
  });
  nav.enterGarden('m24-03');
  assert.equal(nav.get().focusMap, groupKey(2024));
  nav.setFocusMap('a25');
  assert.equal(nav.get().focusMap, groupKey(2025));
  nav.focusMapBy(1);
  assert.equal(nav.get().focusMap, 'now1');
});

test('unfolded years are a device preference and never touch the saved maps', () => {
  const storage = new MemoryStorage();
  const pref = openYearsPreference(storage);
  assert.deepEqual(pref.get(), []);
  assert.deepEqual(pref.toggle(2024), [2024]);
  assert.deepEqual(pref.toggle(2021), [2021, 2024]);
  assert.deepEqual(openYearsPreference(storage).get(), [2021, 2024], 'kept across visits');
  assert.deepEqual(pref.toggle(2024), [2021]);
  storage.setItem('cycle-garden-open-years', '{"broken"');
  assert.deepEqual(openYearsPreference(storage).get(), [], 'a broken value reads as all folded');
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
