import test from 'node:test';
import assert from 'node:assert/strict';

const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { monthFlower } = await import('../garden/month-flower-model.js');
const {
  WHEEL, petalAngle, rotationFor, hitTest, sectorWidth, indexAtRotation, moveIndex, polar,
} = await import('../garden/petal-geometry.js');

const entries = createGardenEntries();
const december = monthFlower({ entries, year: 2026, month: 11, todayKey: GARDEN_TODAY_KEY, selectedKey: GARDEN_TODAY_KEY });
const day = number => december.days[number - 1];

test('the month flower has one petal per calendar day of the shown month', () => {
  assert.equal(december.days.length, 31);
  assert.equal(december.monthKey, '2026-12');
  assert.equal(monthFlower({ entries, year: 2026, month: 1, todayKey: GARDEN_TODAY_KEY }).days.length, 28);
  assert.equal(monthFlower({ entries, year: 2028, month: 1, todayKey: GARDEN_TODAY_KEY }).days.length, 29);
  assert.equal(monthFlower({ entries, year: 2026, month: 10, todayKey: GARDEN_TODAY_KEY }).days.length, 30);
  assert.deepEqual(december.days.map(item => item.day), Array.from({ length: 31 }, (_, index) => index + 1));
  assert.equal(day(15).key, '2026-12-15');
  assert.equal(day(15).weekday, 2, 'Tuesday');
});

test('the demo December matches the shared story: 15. 12. is cycle 7, day 14', () => {
  assert.equal(day(15).cycle, 7);
  assert.equal(day(15).cycleDay, 14);
  assert.equal(day(2).isCycleStart, true);
  assert.equal(day(2).cycle, 7);
  assert.equal(day(2).cycleDay, 1);
  assert.equal(day(1).cycle, 6);
  assert.equal(day(1).cycleDay, 33);
  assert.equal(december.days.filter(item => item.isCycleStart).length, 1);
  assert.equal(day(15).isToday, true);
  assert.equal(day(15).isSelected, true);
  assert.equal(december.selectedIndex, 14);
  assert.equal(december.todayIndex, 14);
});

test('petals carry only what was recorded: bleeding, the user mark, a temperature', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(number => day(number).bleeding), ['menstruation', 'menstruation', 'menstruation', 'menstruation', 'spotting']);
  assert.deepEqual([2, 3, 4, 5].map(number => day(number).intensity), ['heavy', 'heavy', 'medium', 'light']);
  assert.equal(day(7).bleeding, null);
  const marked = december.days.filter(item => item.userMark).map(item => item.day);
  assert.deepEqual(marked, [11, 12, 13, 14, 15, 16, 17]);
  assert.equal(day(8).hasTemp, false, 'the 8th has no reading');
  assert.equal(day(15).temp, 36.55);
  assert.equal(december.tempCount, 14);
  assert.equal(day(16).isFuture, true);
  assert.equal(day(16).hasRecord, true, 'a future day may hold only the user mark');
  assert.equal(day(16).hasTemp, false);
  assert.equal(day(20).hasRecord, false);
  for (const item of december.days) {
    assert.deepEqual(Object.keys(item).sort(), [
      'bleeding', 'cycle', 'cycleDay', 'day', 'hasRecord', 'hasTemp', 'intensity', 'isCycleStart', 'isFuture',
      'isSelected', 'isToday', 'key', 'temp', 'userMark', 'weekday',
    ], 'no verdicts or predictions in the model');
  }
});

test('the legacy fertile range counts as the user mark, like everywhere else', () => {
  const model = monthFlower({ entries: {}, fertileRange: { start: '2026-12-03', end: '2026-12-04' }, year: 2026, month: 11, todayKey: '2026-12-15' });
  assert.deepEqual(model.days.filter(item => item.userMark).map(item => item.day), [3, 4]);
  assert.equal(model.days[0].cycle, null, 'no cycle before the first recorded start');
  assert.equal(model.selectedIndex, -1);
});

test('petal geometry: 28 to 31 petals stay wide enough to hit, the selected one sits at the notch', () => {
  for (const count of [28, 29, 30, 31]) {
    assert.ok(sectorWidth(count, 260) >= 52, `${count} petals are at least 52 px wide at r 260`);
    assert.equal(petalAngle(0, count), 0);
    assert.equal(petalAngle(count - 1, count), (count - 1) * 360 / count);
    for (const index of [0, 7, count - 1]) {
      const rotation = rotationFor(index, count);
      assert.equal(petalAngle(index, count) + rotation, 0, 'the selected petal is turned to the notch at 0°');
      assert.equal(indexAtRotation(rotation, count), index);
      assert.equal(hitTest(200, 0, rotation, count), index, 'a point straight right of the hub hits the selected petal');
    }
  }
  assert.equal(indexAtRotation(10, 31), 0, 'rotations past the ends clamp to the first and last day');
  assert.equal(indexAtRotation(-5000, 31), 30);
});

test('hit testing is polar: rings outside the petals hit nothing, the angle picks the petal at any rotation', () => {
  const count = 31;
  assert.equal(hitTest(WHEEL.base - 1, 0, 0, count), -1, 'inside the hub');
  assert.equal(hitTest(WHEEL.ring + 1, 0, 0, count), -1, 'outside the tick ring');
  assert.equal(hitTest(0, 200, 0, count), Math.round(90 / (360 / count)), 'straight down at rest');
  const rotation = rotationFor(14, count);
  const [x, y] = polar(petalAngle(20, count) + rotation, 200, 0);
  assert.equal(hitTest(x, y, rotation, count), 20);
  assert.equal(hitTest(0, -200, rotationFor(3, 28), 28), (Math.round(-90 / (360 / 28)) + 3 + 28) % 28);
});

test('day moves clamp to the month', () => {
  assert.equal(moveIndex(14, 31, { delta: 1 }), 15);
  assert.equal(moveIndex(0, 31, { delta: -1 }), 0);
  assert.equal(moveIndex(30, 31, { delta: 7 }), 30);
  assert.equal(moveIndex(14, 31, { edge: 'first' }), 0);
  assert.equal(moveIndex(14, 28, { edge: 'last' }), 27);
});
