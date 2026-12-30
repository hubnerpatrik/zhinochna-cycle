import test from 'node:test';
import assert from 'node:assert/strict';
import { longDateLabel, dayOfMonthLabel, daysInMonth } from '../garden/spring/dates.js';
import { crumbItems } from '../garden/spring/hud.js';
import { cycleStarts, cycleDayOf, monthPetals, monthInfo, hasRecord } from '../garden/spring/garden-model.js';
import { createNavStore } from '../garden/spring/nav-store.js';
import { petalAngle, petalHalfWidth, bloomLayout, bloomPoint, PHONE_BAR_HEIGHT } from '../garden/spring/geometry.js';

test('dates handle month lengths and leap years', () => {
  assert.deepEqual(['2028-02', '2026-02', '2026-04', '2026-12'].map(daysInMonth), [29, 28, 30, 31]);
  assert.equal(longDateLabel('2026-12-18'), 'Friday 18 December 2026');
  assert.equal(dayOfMonthLabel('2026-12-18'), 'Friday 18');
});

test('day page crumbs name the month once and the day without repeating it', () => {
  const items = crumbItems({ scene: 'day', mapName: 'Demo map', openMonth: '2026-12', openDay: '2026-12-22' });
  assert.deepEqual(items, ['Garden', 'Demo map', 'December 2026', 'Tuesday 22']);
});

test('a cycle starts on menstruation after a non-menstruation day, also across a month boundary', () => {
  const entries = {
    '2026-10-31': { bleeding: 'menstruation' },
    '2026-11-01': { bleeding: 'menstruation' },
    '2026-11-28': { bleeding: 'spotting' },
    '2026-11-29': { bleeding: 'menstruation' },
  };
  const starts = cycleStarts(entries);
  assert.deepEqual(starts, ['2026-10-31', '2026-11-29']);
  assert.equal(cycleDayOf('2026-11-05', starts), 6);
  assert.equal(cycleDayOf('2026-10-01', starts), null);
});

test('petals carry facts only, never predictions; empty and future days stay empty', () => {
  const entries = {
    '2026-12-01': { bleeding: 'menstruation', tempFactors: 'illness', sex: true, other: 'headache', isFertile: true },
    '2026-12-02': { temp: 36.42, isPeak: true, sensation: 'wet' },
    '2026-12-03': { markers: { bbt: 'P' } },
  };
  const petals = monthPetals('2026-12', entries, '2026-12-03');
  assert.equal(petals.length, 31);
  assert.equal(petals[0].label, 'Tuesday 1 December 2026, cycle day 1, period, marked as fertile day, Influence factors, intercourse, Additional symptoms',
    'a petal says exactly what the classic legend shows');
  assert.equal(petals[1].label, 'Wednesday 2 December 2026, cycle day 2', 'temperature, peak and mucus are not petal marks');
  assert.equal(petals[1].hasRecord, true);
  assert.equal(petals[2].hasRecord, false, 'chart-only markers are not a garden record');
  assert.equal(petals[2].isToday, true);
  assert.equal(petals[3].isFuture, true);
  assert.match(petals[3].label, /future day$/);
  assert.equal(hasRecord({ markers: {} }), false);
});

test('month info: the paint wears the colour of today\'s month, and recorded days', () => {
  const info = monthInfo('2026-12', { '2026-12-01': { temp: 36.5 } }, '2026-12-18');
  assert.equal(info.tone, 'month-12');
  assert.equal(monthInfo('2026-10', {}, '2026-12-18').tone, 'month-12', 'an earlier month is painted in today\'s colour');
  assert.equal(monthInfo('2026-10', {}, '2027-03-02').tone, 'month-3', 'the colour follows the date the app is opened on');
  assert.equal(info.recordedDays, 1);
  assert.equal(info.isCurrent, true);
});

test('navigation refuses future months and days and walks back one level at a time', () => {
  const nav = createNavStore({ today: () => '2026-12-18', gardenKeys: () => ['m1', 'm2'] });
  assert.equal(nav.get().scene, 'title');
  nav.enterGarden();
  assert.equal(nav.get().focusMap, 'm1');
  nav.pluckMap('m2', '2027-01');
  assert.equal(nav.get().openMonth, '2026-12', 'a month that has not started opens the current one');
  nav.back();
  nav.pluckMap('m2', '2026-11');
  assert.equal(nav.get().focusDay, '2026-11-01');
  nav.openDayPage('2026-12-19', null);
  assert.equal(nav.get().scene, 'month', 'a future day cannot be opened');
  nav.openDayPage('2026-11-05', null);
  assert.equal(nav.get().scene, 'day');
  nav.back();
  assert.equal(nav.get().scene, 'month');
  nav.back();
  nav.back();
  assert.equal(nav.get().scene, 'title');
  nav.goToToday('m1');
  assert.equal(nav.get().focusDay, '2026-12-18');
  assert.equal(nav.get().openMap, 'm1');
});

test('a day opened from the chart returns to the chart on back', () => {
  const nav = createNavStore({ today: () => '2026-12-18', gardenKeys: () => ['m1'] });
  nav.enterGarden();
  nav.pluckMap('m1', '2026-11');
  nav.openChart('2026-11');
  nav.openDayPage('2026-11-07', 'chart');
  assert.equal(nav.get().scene, 'day');
  nav.shiftOpenDay('2026-11-08');
  nav.back();
  assert.equal(nav.get().scene, 'chart', 'back from the day page goes to the chart it came from');
  assert.equal(nav.get().openMonth, '2026-11');
  assert.equal(nav.get().focusDay, '2026-11-08', 'the chart keeps the edited day selected');
  nav.back();
  assert.equal(nav.get().scene, 'month');
  nav.openDayPage('2026-11-05', null);
  nav.back();
  assert.equal(nav.get().scene, 'month', 'a day opened from a petal still returns to the flower');
  const rebuilt = createNavStore({ today: () => '2026-12-18', initial: { ...nav.get(), scene: 'day', openDay: '2026-11-05', dayReturn: 'chart' } });
  rebuilt.back();
  assert.equal(rebuilt.get().scene, 'chart', 'a rebuilt stage remembers where the day page came from');
  assert.equal(rebuilt.get().openMap, 'm1', 'and which map is open');
});

test('petal geometry: the full flower folds into the left half-fan without crossings', () => {
  const half = Array.from({ length: 31 }, (_, i) => petalAngle(i, 31, 'half'));
  assert.equal(half[0], -4);
  assert.equal(half[30], -176);
  assert.ok(half.every((a, i) => i === 0 || a < half[i - 1]));
  assert.ok(petalHalfWidth(31, 'half') >= 2.6 && petalHalfWidth(31, 'half') <= 9);
  const l = bloomLayout(1440, 900, false);
  assert.equal(Math.round(l.R * 10) / 10, 391.5);
  const tip = bloomPoint(l, 0, 100);
  assert.equal(Math.round(tip.x), Math.round(l.hx));
});

test('the chart remembers the cycle it shows; stepping a cycle moves the flower to its month', () => {
  const nav = createNavStore({ today: () => '2026-12-18', gardenKeys: () => ['m1'] });
  nav.enterGarden();
  nav.pluckMap('m1', '2026-11');
  nav.openChart('2026-11');
  assert.equal(nav.get().chartCycle, null, 'a chart opened from a month picks its cycle from the month');
  nav.showChartCycle('2026-10-29', { follow: false });
  assert.equal(nav.get().openMonth, '2026-11', 'the picked cycle is noted without moving the flower');
  nav.showChartCycle('2026-11-27', { month: '2026-12' });
  assert.equal(nav.get().openMonth, '2026-12', 'a cycle from 27 November belongs to December, where most of it lies');
  assert.equal(nav.get().focusDay, '2026-12-01');
  nav.showChartCycle('2026-10-29');
  assert.equal(nav.get().chartCycle, '2026-10-29');
  assert.equal(nav.get().openMonth, '2026-10', 'Back lands on the month of the cycle');
  assert.equal(nav.get().focusDay, '2026-10-29');
  nav.openDayPage('2026-11-07', 'chart');
  nav.back();
  assert.equal(nav.get().chartCycle, '2026-10-29', 'back from a day keeps the cycle');
  const rebuilt = createNavStore({ today: () => '2026-12-18', initial: nav.get() });
  assert.equal(rebuilt.get().chartCycle, '2026-10-29', 'a rebuilt stage keeps the cycle');
  nav.back();
  nav.openChart('2026-12');
  assert.equal(nav.get().chartCycle, null, 'opening the chart again starts from the month');
});

test('the garden numbers cycles with the shared cycle model', async () => {
  const shared = await import('../cycle-model.js');
  assert.equal(cycleStarts, shared.cycleStarts);
  assert.equal(cycleDayOf, shared.cycleDayOf);
});

test('a phone keeps the month panel tall enough for its records and the hub above the tab bar', () => {
  // Open petal / Previous / Next moved into the bottom tab bar (2026-12-30): the panel keeps the
  // date, the records and the note; the fan stands on the bar instead of the bottom edge.
  for (const [w, h] of [[320, 640], [375, 667], [360, 640], [390, 844]]) {
    const l = bloomLayout(w, h, true);
    const panelBottom = l.hy - l.R * 1.06 - 6;
    assert.ok(panelBottom >= 410, `${w}x${h}: panel ends at ${Math.round(panelBottom)}`);
    assert.ok(l.R >= 100, `${w}x${h}: fan radius ${l.R}`);
    // The hub's centre never hides behind the bar.
    assert.ok(l.hy <= h - PHONE_BAR_HEIGHT - 8, `${w}x${h}: hub at ${Math.round(l.hy)}`);
  }
  // Tall phones keep their fan and show the whole hub above the bar.
  const tall = bloomLayout(390, 844, true);
  assert.equal(Math.round(tall.R * 10) / 10, 167.7);
  assert.ok(tall.hy + 21 * tall.k <= 844 - PHONE_BAR_HEIGHT, 'whole hub above the bar');
});
