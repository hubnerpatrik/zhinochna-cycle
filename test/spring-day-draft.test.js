import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEntry, draftKey, isEmptyEntry, parseTemp, toDraft } from '../garden/spring/day-draft.js';

test('parseTemp accepts comma and dot decimals', () => {
  assert.deepEqual(parseTemp('36,55'), { value: 36.55, valid: true });
  assert.deepEqual(parseTemp('36.5'), { value: 36.5, valid: true });
  assert.deepEqual(parseTemp('36'), { value: 36, valid: true });
  assert.deepEqual(parseTemp('  '), { value: null, valid: true });
});

test('parseTemp rejects out of range and too many decimals', () => {
  assert.equal(parseTemp('33').valid, false);
  assert.equal(parseTemp('44').valid, false);
  assert.equal(parseTemp('36.555').valid, false);
  assert.equal(parseTemp('abc').valid, false);
  assert.equal(parseTemp('3,6').valid, false);
});

test('buildEntry drops empty fields', () => {
  assert.deepEqual(buildEntry(toDraft(undefined)), {});
  assert.deepEqual(buildEntry({ ...toDraft(undefined), temp: '36,55', sex: true }), { temp: 36.55, sex: true });
});

test('buildEntry does not store bleeding "none"', () => {
  const d = { ...toDraft(undefined), bleeding: 'none', bleedingIntensity: 'heavy' };
  assert.deepEqual(buildEntry(d), {});
});

test('intensity is stored only with menstruation', () => {
  const base = { ...toDraft(undefined), bleedingIntensity: 'light' };
  assert.deepEqual(buildEntry({ ...base, bleeding: 'spotting' }), { bleeding: 'spotting' });
  assert.deepEqual(buildEntry({ ...base, bleeding: 'menstruation' }), { bleeding: 'menstruation', bleedingIntensity: 'light' });
});

test('"other" texts are kept only for the "other" choice and trimmed', () => {
  const d = { ...toDraft(undefined), tempFactors: 'stress', tempFactorsOther: 'x', color: 'other', colorOther: '  pink ' };
  assert.deepEqual(buildEntry(d), { tempFactors: 'stress', color: 'other', colorOther: 'pink' });
  assert.deepEqual(buildEntry({ ...d, tempFactors: 'other', tempFactorsOther: ' late ' }).tempFactorsOther, 'late');
});

test('note is trimmed and capped at 500 characters', () => {
  assert.deepEqual(buildEntry({ ...toDraft(undefined), other: '   ' }), {});
  assert.equal(buildEntry({ ...toDraft(undefined), other: ` ${'a'.repeat(600)}` }).other.length, 499);
});

test('toDraft formats the temperature with two decimals and round-trips', () => {
  const entry = { temp: 36.5, bleeding: 'menstruation', bleedingIntensity: 'heavy', isPeak: true };
  const draft = toDraft(entry);
  assert.equal(draft.temp, '36.50');
  assert.deepEqual(buildEntry(draft), entry);
});

test('draftKey ignores formatting but treats an invalid temperature as a change', () => {
  assert.equal(draftKey({ ...toDraft(undefined), temp: '36,5' }), draftKey({ ...toDraft(undefined), temp: '36.50' }));
  assert.notEqual(draftKey({ ...toDraft(undefined), temp: '99' }), draftKey(toDraft(undefined)));
  assert.notEqual(draftKey({ ...toDraft(undefined), temp: '99' }), draftKey({ ...toDraft(undefined), temp: '98' }));
});

test('isEmptyEntry', () => {
  assert.equal(isEmptyEntry(undefined), true);
  assert.equal(isEmptyEntry({}), true);
  assert.equal(isEmptyEntry({ sex: true }), false);
});

test('time picker reads and writes only HH:MM', async () => {
  const { parseTime, formatTime } = await import('../garden/spring/time-picker.js');
  assert.deepEqual(parseTime('07:05'), { hour: 7, minute: 5 });
  assert.deepEqual(parseTime('23:59'), { hour: 23, minute: 59 });
  assert.equal(parseTime('24:00'), null);
  assert.equal(parseTime('7:05'), null);
  assert.equal(parseTime(''), null);
  assert.equal(formatTime({ hour: 6, minute: 0 }), '06:00');
});
