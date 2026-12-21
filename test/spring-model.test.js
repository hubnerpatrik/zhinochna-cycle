import test from 'node:test';
import assert from 'node:assert/strict';
import { gardenMonthKeys, longDateLabel, daysInMonth } from '../garden/spring/dates.js';
import { cycleStarts, cycleDayOf, monthPetals, monthInfo, monthFlowerLabel, hasRecord } from '../garden/spring/garden-model.js';
import { createNavStore } from '../garden/spring/nav-store.js';
import { petalAngle, petalHalfWidth, bloomLayout, bloomPoint } from '../garden/spring/geometry.js';

test('the garden line holds the 11 months before the current one, the current one and 2 buds', () => {
  const months = gardenMonthKeys('2026-12-18');
  assert.equal(months.length, 14);
  assert.equal(months[0], '2026-01');
  assert.equal(months[11], '2026-12');
  assert.deepEqual(months.slice(12), ['2027-01', '2027-02']);
});

test('dates handle month lengths and leap years', () => {
  assert.deepEqual(['2028-02', '2026-02', '2026-04', '2026-12'].map(daysInMonth), [29, 28, 30, 31]);
  assert.equal(longDateLabel('2026-12-18'), 'Friday 18 December 2026');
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
  const entries = { '2026-12-02': { temp: 36.42, isPeak: true }, '2026-12-03': { markers: { bbt: 'P' } } };
  const petals = monthPetals('2026-12', entries, '2026-12-03');
  assert.equal(petals.length, 31);
  assert.equal(petals[1].label, 'Wednesday 2 December 2026, temperature 36.42 °C, peak');
  assert.equal(petals[2].hasRecord, false, 'chart-only markers are not a garden record');
  assert.equal(petals[2].isToday, true);
  assert.equal(petals[3].isFuture, true);
  assert.match(petals[3].label, /future day$/);
  assert.equal(hasRecord({ markers: {} }), false);
});

test('month info: tone cycle and accessible labels', () => {
  const info = monthInfo('2026-12', { '2026-12-01': { temp: 36.5 } }, '2026-12-18');
  assert.equal(info.tone, 'crimson');
  assert.equal(monthFlowerLabel(info), 'December 2026, this month, 1 recorded day');
  assert.equal(monthFlowerLabel(monthInfo('2027-03', {}, '2026-12-18')), 'March 2027, bud, month has not started yet');
});

test('navigation refuses future months and days and walks back one level at a time', () => {
  const nav = createNavStore({ today: () => '2026-12-18' });
  assert.equal(nav.get().scene, 'title');
  nav.enterGarden();
  nav.pluckMonth('2027-01');
  assert.equal(nav.get().scene, 'garden', 'a bud cannot be plucked');
  nav.focusMonthBy(5);
  assert.equal(nav.get().focusMonth, '2027-02', 'focus is clamped to the line');
  nav.pluckMonth('2026-11');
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
  nav.goToToday();
  assert.equal(nav.get().focusDay, '2026-12-18');
});

test('a day opened from the chart returns to the chart on back', () => {
  const nav = createNavStore({ today: () => '2026-12-18' });
  nav.enterGarden();
  nav.pluckMonth('2026-11');
  nav.openChart('2026-11');
  nav.openDayPage('2026-11-07', null, 'chart');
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
