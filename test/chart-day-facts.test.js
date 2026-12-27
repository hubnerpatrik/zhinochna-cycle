import test from 'node:test';
import assert from 'node:assert/strict';
import { dayFacts } from '../garden/chart/chart-facts.js';

test('the chart read-out lists every observation the day editor records', () => {
  const entry = {
    bleeding: 'menstruation', bleedingIntensity: 'medium', sediment: true,
    sensation: 'wet', stretch: true, visible: true, consistency: 'stretchy', color: 'other', colorOther: 'pink',
    cervixFirmness: 'soft', cervixHeight: 'high', cervixOpenness: 'open',
    isPeak: true, sex: true, other: ' headache ',
  };
  const column = { markers: { bbt: { value: '1' }, mucus: { value: 'P' }, cervix: { value: '' } }, isFertile: true };
  assert.deepEqual(dayFacts(entry, column), [
    'Period · moderate', 'Clots',
    'Sensation: Wet', 'Slippery', 'Discharge', 'Consistency: Stretchy', 'Color: Other (pink)',
    'Firmness: Soft', 'Height: High', 'Openness: Open',
    'BBT Marker 1', 'Mucus Marker P', 'Jump control of STM', 'Fertile day',
    'Sex', 'Additional symptoms: headache',
  ]);
});

test('spotting and an empty day', () => {
  assert.deepEqual(dayFacts({ bleeding: 'spotting', bleedingIntensity: 'spotting' }, {}), ['Spotting']);
  assert.deepEqual(dayFacts({}, undefined), []);
});
