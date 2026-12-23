import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the look is switched only by the look-switch buttons, not by a profile checkbox or a Settings row', () => {
  const profile = read('views/profile.js');
  assert.doesNotMatch(profile, /uiVariantSwitch/, 'My Profile has no New look checkbox');
  assert.doesNotMatch(read('router.js'), /renderProfileScreen\(root, \{[^}]*preferences:/s, 'the profile screen gets no look preference');
  const hud = read('garden/spring/hud.js');
  assert.doesNotMatch(hud, /classic\.label\.replaceChildren/, 'garden Settings has no Classic view row');
  assert.match(hud, /lookSwitchMarkup\('classic'/, 'the garden keeps its Classic view switch');
});

test('the garden day page leaves the hand-set marks (STM jump control, fertile day) to the chart', () => {
  const form = read('garden/spring/day-form.js');
  assert.doesNotMatch(form, /Marked by hand/);
  assert.doesNotMatch(form, /field: 'isPeak'/);
  assert.doesNotMatch(form, /field: 'isFertile'/);
  const chart = read('garden/chart/chart-scene.js');
  assert.match(chart, /openMarkersModal\(\)/, 'the chart Markers tool sets the STM jump control');
  assert.match(chart, /openFertileRangeModal\(\)/, 'the chart Fertile range tool marks fertile days');
});

test('a hovered item gets a soft brush swathe, not a bare hairline; the hairline belongs to the chosen item', () => {
  const css = read('styles/spring/underline.css');
  const rule = selector => css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('.gs-ul.is-hover .gs-ul-layer'), /opacity: var\(--ul-hover-paint\)/, 'hover reveals the swathe, faded');
  assert.match(rule('.gs-ul.is-hover .gs-ul-in'), /transform: none/);
  assert.doesNotMatch(css, /\.gs-ul\.is-hover \.gs-ul-line \{/, 'hover alone draws no hairline');
  assert.match(rule('.gs-ul.is-on .gs-ul-line'), /opacity: 1/, 'the chosen item keeps its hairline');
});

test('the system drop-down can never open under a painted one', () => {
  const css = read('styles/spring/select.css');
  assert.match(css, /\.gs-select-native \{[^}]*visibility: hidden;/, 'the native select cannot be clicked, focused or opened');
  const js = read('garden/spring/select-menu.js');
  assert.match(js, /wrap\.append\(trigger, select, list\)/, 'a wrapping <label> activates the trigger, its first control');
});
