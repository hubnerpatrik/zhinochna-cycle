import test from 'node:test';
import assert from 'node:assert/strict';

const {
  SCENES, DEFAULT_SCENE, resolveScene, sceneParams, sceneUp, sceneRoute, isMonthKey, isDayKey, neighbourMonth, neighbourDay,
} = await import('../shell/scene-route.js');

const TODAY = '2026-12-15';
const params = query => new URLSearchParams(query);
const resolve = query => resolveScene(params(query), { todayKey: TODAY });

test('the scenes are garden, flower, day and chart, garden first', () => {
  assert.deepEqual(SCENES, ['garden', 'flower', 'day', 'chart']);
  assert.equal(DEFAULT_SCENE, 'garden');
});

test('month and day keys must be real calendar values', () => {
  for (const value of ['2026-12', '2026-01', '1999-09']) assert.equal(isMonthKey(value), true, value);
  for (const value of ['2026-13', '2026-00', '2026-1', '26-12', '2026-12-01', '', null, undefined, 'garden']) assert.equal(isMonthKey(value), false, String(value));
  for (const value of ['2026-12-15', '2024-02-29']) assert.equal(isDayKey(value), true, value);
  for (const value of ['2026-02-30', '2025-02-29', '2026-12-32', '2026-12', '2026-12-5', '', null]) assert.equal(isDayKey(value), false, String(value));
});

test('the URL resolves to a scene: garden by default, flower with its month, day with its day, chart', () => {
  assert.deepEqual(resolve(''), { scene: 'garden', month: null, day: null });
  assert.deepEqual(resolve('view=garden'), { scene: 'garden', month: null, day: null });
  assert.deepEqual(resolve('view=flower&month=2026-11'), { scene: 'flower', month: '2026-11', day: null });
  assert.deepEqual(resolve('view=day&day=2026-12-03'), { scene: 'day', month: '2026-12', day: '2026-12-03' });
  assert.deepEqual(resolve('view=chart&month=2026-11'), { scene: 'chart', month: '2026-11', day: null });
});

test('the chart always belongs to one open month', () => {
  assert.deepEqual(resolve('view=chart'), { scene: 'chart', month: '2026-12', day: null }, 'no month: this month');
  assert.deepEqual(resolve('view=chart&month=2026-13'), { scene: 'chart', month: '2026-12', day: null }, 'a bad month: this month');
  assert.deepEqual(resolve('view=chart&day=2026-09-05'), { scene: 'chart', month: '2026-09', day: null }, 'an editor day names the month');
  assert.equal(sceneParams({ scene: 'chart', month: '2026-11' }).toString(), 'view=chart&month=2026-11');
  assert.equal(sceneRoute('m', { scene: 'chart', month: '2026-11' }).params.toString(), 'map=m&view=chart&month=2026-11');
});

test('invalid scene values fall back sensibly', () => {
  assert.deepEqual(resolve('view=wheel'), { scene: 'garden', month: null, day: null }, 'an unknown view is the garden');
  assert.deepEqual(resolve('view=__proto__'), { scene: 'garden', month: null, day: null });
  assert.deepEqual(resolve('view=flower'), { scene: 'flower', month: '2026-12', day: null }, 'no month: this month');
  assert.deepEqual(resolve('view=flower&month=2026-13'), { scene: 'flower', month: '2026-12', day: null }, 'a bad month: this month');
  assert.deepEqual(resolve('view=flower&month=x&day=2026-09-05'), { scene: 'flower', month: '2026-09', day: null },
    'an editor day names the flower month when the month is missing');
  assert.deepEqual(resolve('view=day&day=2026-02-30&month=2026-02'), { scene: 'flower', month: '2026-02', day: null },
    'a bad day opens the month flower it came from');
  assert.deepEqual(resolve('view=day&day=nonsense'), { scene: 'flower', month: '2026-12', day: null });
  assert.deepEqual(resolve('view=day'), { scene: 'flower', month: '2026-12', day: null }, 'no day: this month flower');
});

test('a scene writes canonical URL parameters; garden stays out of the URL', () => {
  assert.equal(sceneParams({ scene: 'garden' }).toString(), '');
  assert.equal(sceneParams({ scene: 'flower', month: '2026-12' }).toString(), 'view=flower&month=2026-12');
  assert.equal(sceneParams({ scene: 'day', day: '2026-12-15', month: '2026-12' }).toString(), 'view=day&day=2026-12-15');
  const route = sceneRoute('map-1', { scene: 'flower', month: '2026-11' });
  assert.equal(route.screen, 'active-map');
  assert.equal(route.params.toString(), 'map=map-1&view=flower&month=2026-11');
  assert.equal(sceneRoute(null, { scene: 'chart', month: '2026-12' }).screen, 'my-maps', 'without a map a scene leads to My Maps');
});

test('one scene up: day and chart to their month flower, flower to the garden, garden stays', () => {
  assert.deepEqual(sceneUp({ scene: 'day', day: '2026-12-15', month: '2026-12' }), { scene: 'flower', month: '2026-12', day: null });
  assert.deepEqual(sceneUp({ scene: 'flower', month: '2026-11' }), { scene: 'garden', month: null, day: null });
  assert.deepEqual(sceneUp({ scene: 'chart', month: '2026-11' }), { scene: 'flower', month: '2026-11', day: null });
  assert.equal(sceneUp({ scene: 'garden' }), null);
});

test('month and day steps cross year and month borders', () => {
  assert.equal(neighbourMonth('2026-12', 1), '2027-01');
  assert.equal(neighbourMonth('2026-01', -1), '2025-12');
  assert.equal(neighbourDay('2026-12-31', 1), '2027-01-01');
  assert.equal(neighbourDay('2026-03-01', -1), '2026-02-28');
});
