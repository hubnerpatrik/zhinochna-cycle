import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { monthFlower } = await import('../garden/month-flower-model.js');
const { wheelMarkup, petalClasses, dayOptionLabel, dayAnnouncement } = await import('../garden/wheel.js');
const { slipRows, slipHeader, detachedMarkup, cardMarkup } = await import('../garden/petal-slip.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const entries = createGardenEntries();
const december = monthFlower({ entries, year: 2026, month: 11, todayKey: GARDEN_TODAY_KEY, selectedKey: GARDEN_TODAY_KEY });
const day = number => december.days[number - 1];

test('the wheel is a labelled listbox of day options in calendar order, its SVG wrappers neutral', () => {
  setLanguage('cs');
  const html = wheelMarkup(december);
  setLanguage('en');
  const options = [...html.matchAll(/<g class="d-opt"[^>]*role="option"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(options.length, 31);
  assert.deepEqual(options.map(tag => tag.match(/data-key="([^"]+)"/)[1]), december.days.map(item => item.key));
  assert.ok(options.every(tag => /aria-label="[^"]+"/.test(tag) && /aria-selected="(true|false)"/.test(tag)));
  assert.equal(options.filter(tag => tag.includes('aria-selected="true"')).length, 1);
  assert.match(html, /<svg[^>]*class="d-rotor-svg"[^>]*role="none"/, 'the rotor SVG is role none so options are not groups');
  assert.doesNotMatch(html, /style=/, 'geometry lives in SVG attributes, never inline styles');
});

test('petal classes encode recorded data only, and every state has a non-colour cue', () => {
  assert.deepEqual(petalClasses(day(2)).sort(), ['bleed', 'd-pc', 'heavy', 'start', 'temp']);
  assert.deepEqual(petalClasses(day(6)).sort(), ['d-pc', 'spotting', 'temp']);
  assert.deepEqual(petalClasses(day(15)).sort(), ['d-pc', 'mark', 'selected', 'temp', 'today']);
  assert.deepEqual(petalClasses(day(16)).sort(), ['d-pc', 'future', 'mark']);
  assert.deepEqual(petalClasses(day(8)).sort(), ['d-pc']);
  const css = read('styles/d-wheel.css');
  assert.match(css, /\.d-pc\.future \.d-ps\s*\{[^}]*stroke-dasharray/, 'future days are dashed');
  assert.match(css, /\.d-pc\.mark \.d-mk/, 'the user mark has its ring');
  assert.match(css, /\.d-pc\.selected \.d-ps\s*\{[^}]*stroke:\s*var\(--d-ink\)/, 'the selected day is an ink outline');
  assert.match(css, /\.d-opt\.is-lifted\s*\{[^}]*opacity:\s*0/, 'a lifted petal hides with opacity so it stays in the a11y tree');
  assert.doesNotMatch(css, /visibility:\s*hidden[^}]*\}[^{]*\.d-opt|\.d-opt[^{]*\{[^}]*visibility/);
});

test('option labels and the live text are plain facts in the reader’s language', () => {
  setLanguage('cs');
  const label = dayOptionLabel(day(15));
  const live = dayAnnouncement(day(15));
  const future = dayOptionLabel(day(16));
  setLanguage('en');
  assert.match(label, /^út 15\. 12\./i);
  assert.match(label, /cyklus 7, den 14/);
  assert.match(label, /36,55 °C/);
  assert.match(label, /tvoje značka/);
  assert.match(label, /dnes/);
  assert.doesNotMatch(label, /plodn/i);
  assert.match(live, /^út 15\. 12\., cyklus 7, den 14$/i);
  assert.match(future, /zatím nic/);
  assert.match(dayOptionLabel(day(3)), /Period · Heavy/);
});

test('the day card lists the existing Day Info facts for a full day', () => {
  setLanguage('cs');
  const rows = slipRows(entries['2026-12-15'], { usualMeasurementTime: '07:00', isFuture: false, userMark: true });
  setLanguage('en');
  const byKey = Object.fromEntries(rows.map(row => [row.id, row]));
  assert.deepEqual(rows.map(row => row.id), ['temp', 'bleeding', 'mucus', 'cervix', 'mark', 'note']);
  assert.equal(byKey.temp.value, '36,55 °C · 06:30');
  assert.match(byKey.temp.adjusted, /36,60 °C/);
  assert.equal(byKey.bleeding.value, '—');
  assert.equal(byKey.mucus.value, 'Mokrý · Tažný · Průsvitný');
  assert.equal(byKey.cervix.value, 'Měkký · Vysoká · Otevřený');
  assert.equal(byKey.mark.value, 'tvoje značka');
  assert.equal(byKey.note.value, 'Málo spánku');
  assert.deepEqual(rows.filter(row => row.muted).map(row => row.id), ['bleeding']);
});

test('an empty or future day reads as nothing recorded yet', () => {
  setLanguage('cs');
  const empty = slipRows({}, { isFuture: false, userMark: false });
  const future = slipRows({ isFertile: true }, { isFuture: true, userMark: true });
  setLanguage('en');
  assert.ok(empty.every(row => row.muted && row.value === '—'));
  assert.equal(future.find(row => row.id === 'temp').value, 'zatím nic');
  assert.equal(future.find(row => row.id === 'mark').value, 'tvoje značka');
});

test('the day card and the detached view escape user text and label their heading', () => {
  const header = slipHeader(day(15));
  const rows = slipRows({ other: '<img src=x onerror=alert(1)>' }, { isFuture: false, userMark: false });
  for (const html of [cardMarkup({ header, rows }), detachedMarkup({ header, rows })]) {
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&lt;img src=x/);
    assert.match(html, /aria-labelledby="([^"]+)"[\s\S]*id="\1"/);
    assert.doesNotMatch(html, /style=|<kbd/);
  }
  assert.match(detachedMarkup({ header, rows }), /tabindex="-1"/, 'the heading takes focus when the petal opens');
});

test('every new Variant D text has Czech, Slovak and Ukrainian translations', () => {
  const missing = [];
  for (const path of ['garden/wheel.js', 'garden/petal-slip.js', 'garden/flower-view.js']) {
    for (const [, source, context] of read(path).matchAll(/\bt\(\s*'([^']+)'(?:,\s*'([^']+)')?/g)) {
      const key = context ? `${source}|${context}` : source;
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.push(`${path}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the flower view never shows key hints and never runs endless motion', () => {
  for (const path of ['garden/wheel.js', 'garden/flower-view.js', 'garden/petal-slip.js', 'styles/d-wheel.css', 'styles/d-slip.css']) {
    const source = read(path);
    assert.doesNotMatch(source, /<kbd|aria-keyshortcuts|\binfinite\b/, path);
    assert.doesNotMatch(source, /\.style\.|\.style\s*=|setProperty\(/, `${path} writes no inline styles`);
  }
  assert.match(read('styles/d-index.css'), /d-wheel\.css[\s\S]*d-slip\.css/);
  const wheelCss = read('styles/d-wheel.css') + read('styles/d-slip.css');
  assert.match(wheelCss, /prefers-reduced-motion: reduce/);
});

test('while the flower covers the stage, render() skips the hidden classic calendar, rows and chart', async () => {
  const bridge = await import('../ui/variant-bridge.js');
  assert.equal(bridge.shellCoversStage(), false, 'classic pages draw everything');
  let covers = true;
  bridge.attachShell({ connect() {}, update() {}, coversStage: () => covers });
  assert.equal(bridge.shellCoversStage(), true);
  covers = false;
  assert.equal(bridge.shellCoversStage(), false);
  const app = read('app.js');
  const render = app.slice(app.indexOf('export function render()'), app.indexOf('function renderZoomLabel'));
  assert.match(render, /currentColumns = buildColumns\(\);[\s\S]*if \(shellCoversStage\(\)\)[\s\S]*return;[\s\S]*renderCalendar\(selectColumn\)[\s\S]*renderMapRows/);
  assert.match(read('garden/index.js'), /coversStage/);
});
