import test from 'node:test';
import assert from 'node:assert/strict';

const { stepTemp, formatTempText, lastTempBefore } = await import('../garden/spring/day-draft.js');
const { readTypedTime } = await import('../garden/spring/time-picker.js');

test('temperature steps: from the value, else from a fallback, clamped to the allowed range', () => {
  assert.equal(stepTemp('36.50', 0.05), '36.55');
  assert.equal(stepTemp('36,5', -0.01), '36.49', 'a comma counts as the decimal point');
  assert.equal(stepTemp('', 0.05, 36.42), '36.42', 'an empty field starts at the fallback, unchanged');
  assert.equal(stepTemp('', -0.05), '36.50', 'without a fallback it starts at 36.50');
  assert.equal(stepTemp('abc', 0.05, 36.7), '36.70', 'unreadable text starts again from the fallback');
  assert.equal(stepTemp('42.98', 0.05), '43.00');
  assert.equal(stepTemp('36.02', -0.05), '36.00', 'the lowest step is the stored minimum, 36 °C');
  assert.equal(stepTemp('36.33', 0.1), '36.43', 'no floating point dust');
});

test('temperature text is tidied to two decimals once the field is left', () => {
  assert.equal(formatTempText('36,7'), '36.70');
  assert.equal(formatTempText('36'), '36.00');
  assert.equal(formatTempText(' 36.85 '), '36.85');
  assert.equal(formatTempText(''), '');
  assert.equal(formatTempText('99'), '99', 'an invalid value stays as typed so the error can show it');
});

test('a typed time is read loosely: 7, 715, 0715, 7:15, 7.15, 7 15', () => {
  assert.equal(readTypedTime('7'), '07:00');
  assert.equal(readTypedTime('715'), '07:15');
  assert.equal(readTypedTime('0715'), '07:15');
  assert.equal(readTypedTime('7:15'), '07:15');
  assert.equal(readTypedTime('7.15'), '07:15');
  assert.equal(readTypedTime('7 15'), '07:15');
  assert.equal(readTypedTime('23:59'), '23:59');
  assert.equal(readTypedTime(''), '');
  assert.equal(readTypedTime('24:00'), null);
  assert.equal(readTypedTime('7:60'), null);
  assert.equal(readTypedTime('abc'), null);
});

test('the − / + buttons start from the last reading before the day', () => {
  const entries = { '2026-12-01': { temp: 36.4 }, '2026-12-03': { temp: 36.55 }, '2026-12-04': {}, '2026-12-09': { temp: 36.9 } };
  assert.equal(lastTempBefore(entries, '2026-12-05'), 36.55);
  assert.equal(lastTempBefore(entries, '2026-12-03'), 36.4, 'the day itself does not count');
  assert.equal(lastTempBefore(entries, '2026-11-30'), undefined);
  assert.equal(lastTempBefore(undefined, '2026-12-05'), undefined);
});
