// The day page on a phone (new look): the section rail's model (which sections hold data, which
// one is being read) and the phone layout contract in the CSS and page code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY_SECTIONS, currentSection, filledSections } from '../garden/spring/day-sections.js';
import { toDraft } from '../garden/spring/day-draft.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the rail has the five form sections in order', () => {
  assert.deepEqual(DAY_SECTIONS.map(s => s.numeral), ['I', 'II', 'III', 'IV', 'V']);
  assert.deepEqual(DAY_SECTIONS.map(s => s.title), ['Temperature', 'Period', 'Mucus', 'Cervix', 'Other']);
});

test('an empty day fills no section', () => {
  assert.deepEqual(filledSections(toDraft(undefined)), [false, false, false, false, false]);
});

test('a section counts as filled when any of its own fields holds a value', () => {
  assert.deepEqual(filledSections(toDraft({ temp: 36.7 })), [true, false, false, false, false]);
  assert.deepEqual(filledSections(toDraft({ measurementTime: '06:30' })), [true, false, false, false, false]);
  assert.deepEqual(filledSections(toDraft({ bleeding: 'menstruation', bleedingIntensity: 'light' })), [false, true, false, false, false]);
  assert.deepEqual(filledSections(toDraft({ sediment: true })), [false, true, false, false, false]);
  assert.deepEqual(filledSections(toDraft({ sensation: 'wet', stretch: true })), [false, false, true, false, false]);
  assert.deepEqual(filledSections(toDraft({ cervixHeight: 'high' })), [false, false, false, true, false]);
  assert.deepEqual(filledSections(toDraft({ sex: true })), [false, false, false, false, true]);
  assert.deepEqual(filledSections(toDraft({ other: '  headache ' })), [false, false, false, false, true]);
});

test('blank text and "no bleeding" do not count as data', () => {
  assert.deepEqual(filledSections({ ...toDraft(undefined), other: '   ', bleeding: 'none' }), [false, false, false, false, false]);
});

test('the section being read is the last one whose top has passed the rail', () => {
  const tops = [0, 400, 800, 1300, 1700];
  assert.equal(currentSection({ tops, scrollTop: 0, viewHeight: 500, scrollHeight: 2400 }), 0);
  assert.equal(currentSection({ tops, scrollTop: 399, viewHeight: 500, scrollHeight: 2400 }), 0);
  assert.equal(currentSection({ tops, scrollTop: 420, viewHeight: 500, scrollHeight: 2400 }), 1);
  assert.equal(currentSection({ tops, scrollTop: 1350, viewHeight: 500, scrollHeight: 2400 }), 3);
});

test('at the end of the page the last section is current even when its top never reaches the rail', () => {
  const tops = [0, 400, 800, 1300, 1700];
  assert.equal(currentSection({ tops, scrollTop: 1900, viewHeight: 500, scrollHeight: 2400 }), 4);
});

test('the phone keeps Save alone in the bar and Clear day at the end of the form', () => {
  const page = read('garden/spring/day-parchment.js');
  assert.match(page, /gs-day-rail/, 'section rail on phones');
  assert.match(page, /gs-day-clear-end/, 'Clear day moves under the last section on phones');
  const css = read('styles/spring/day.css');
  assert.match(css, /\.gs-day-rail \{[^}]*position: sticky;/, 'the rail stays at the top while the form scrolls');
});

test('the day page answers a touch with the shared vibrations', () => {
  const page = read('garden/spring/day-parchment.js');
  assert.match(page, /haptic\('save'\)/);
  assert.match(page, /haptic\('error'\)/);
  const form = read('garden/spring/day-form.js');
  assert.match(form, /haptic\('toggle'\)/);
});
