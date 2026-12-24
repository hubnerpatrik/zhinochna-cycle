import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA_COLORS, PAPER, TONE_COLORS, monthTone } from '../garden/spring/palette.js';
import { mapFoundingMonth, mapInfo, mapMonths } from '../garden/spring/garden-model.js';

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('every calendar month has a readable colour family of its own', () => {
  const accents = new Set();
  for (let month = 1; month <= 12; month += 1) {
    const tone = TONE_COLORS[monthTone(month)];
    assert.ok(tone, `month ${month}`);
    accents.add(tone.accent);
    assert.ok(contrast(tone.deep, PAPER) >= 4.5, `month ${month}: deep text on paper`);
    assert.ok(contrast(tone.ink, tone.accent) >= 4.5, `month ${month}: text on its blot`);
    assert.ok(tone.second && tone.tint, `month ${month}: second colour and tint`);
    // The month colour never reads as data: no blood red, no fertile teal.
    assert.notEqual(tone.accent, DATA_COLORS.menstruation);
    assert.notEqual(tone.accent, DATA_COLORS.fertile);
  }
  assert.equal(accents.size, 12, 'no two months share their main colour');
});

test('a map flower\'s heart wears the month it was founded in, its paint today\'s month', () => {
  const today = '2026-12-18';
  assert.equal(mapFoundingMonth({ createdAt: '2026-10-03T08:00:00.000Z', entries: {} }, '2026-12'), '2026-10');
  assert.equal(mapFoundingMonth({ entries: { '2024-03-09': { temp: 36.5 } } }, '2026-12'), '2024-03', 'an import without a date: its first record');
  assert.equal(mapFoundingMonth({ entries: {} }, '2026-12'), '2026-12');
  const info = mapInfo({ id: 'a', createdAt: '2026-10-03T08:00:00.000Z', entries: { '2026-12-01': { temp: 36.5 } } }, { activeMapId: 'a', today });
  assert.equal(info.monthKey, '2026-12', 'it still shows the current month');
  assert.equal(info.hubTone, 'month-10', 'its heart keeps the founding colour');
  assert.equal(info.tone, 'month-12', 'the paint round it follows today');
  assert.equal(mapInfo({ id: 'b', createdAt: '2026-10-03T08:00:00.000Z', entries: {} }, { today: '2027-01-05' }).tone, 'month-1');
});

test('a map lists the months it can open from the garden, oldest first', () => {
  const entries = {
    '2026-10-04': { temp: 36.5 },
    '2026-10-09': { temp: 36.6 },
    '2026-12-01': { bleeding: 'menstruation' },
    '2026-11-20': { markers: {} },
    '2027-01-02': { temp: 36.4 },
  };
  const today = '2026-12-18';
  assert.deepEqual(mapMonths(entries, { today }), ['2026-10', '2026-12'], 'record months only; chart-only marks and future days are no record');
  assert.deepEqual(mapMonths(entries, { isActive: true, today: '2027-02-01' }), ['2026-10', '2026-12', '2027-01', '2027-02'], 'the active map also offers the current month');
  assert.deepEqual(mapMonths({}, { today }), ['2026-12'], 'a map without records offers the current month');
});
