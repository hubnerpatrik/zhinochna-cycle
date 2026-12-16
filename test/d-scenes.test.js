import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { monthFlower } = await import('../garden/month-flower-model.js');
const { petalClasses, dayOptionLabel, dayAnnouncement, smallPetalMarkup, bigPetalMarkup } = await import('../garden/petal-art.js');
const { gardenMonths, gardenSceneMarkup, flowerSceneMarkup } = await import('../garden/scene-views.js');
const { firstRunMarkup } = await import('../shell/first-run.js');
const { slipRows, slipHeader, detachedMarkup } = await import('../garden/petal-slip.js');
const { upNavigation } = await import('../garden/scenes.js');
const sourcesIn = dir => readdirSync(new URL(`../${dir}/`, import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.js')).map(entry => `${dir}/${entry.name}`);

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const entries = createGardenEntries();
const december = monthFlower({ entries, year: 2026, month: 11, todayKey: GARDEN_TODAY_KEY, selectedKey: GARDEN_TODAY_KEY });
const day = number => december.days[number - 1];

test('the garden lists the map months oldest first, today marked, the next month as a bud', () => {
  const months = gardenMonths({ entries, todayKey: GARDEN_TODAY_KEY });
  assert.deepEqual(months.map(month => month.key), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  const december = months.find(month => month.key === '2026-12');
  assert.equal(december.isCurrent, true);
  assert.deepEqual(december.cycles, [6, 7], 'cycles touching December');
  assert.equal(months.at(-1).isBud, true);
  assert.deepEqual(months.at(-1).cycles, [], 'a month still to come has no cycle count');
  assert.deepEqual(gardenMonths({ entries: {}, todayKey: GARDEN_TODAY_KEY }).map(month => month.key), ['2026-12', '2027-01'],
    'a map without records still has this month and the next');
});

test('the garden scene is a labelled list of month buttons with the hover underlay', () => {
  setLanguage('cs');
  const html = gardenSceneMarkup({ months: gardenMonths({ entries, todayKey: GARDEN_TODAY_KEY }), todayKey: GARDEN_TODAY_KEY });
  setLanguage('en');
  const buttons = [...html.matchAll(/<button type="button" class="([^"]*)" data-month="([^"]+)"[^>]*>/g)];
  assert.equal(buttons.length, 8);
  assert.ok(buttons.every(([, classes]) => classes.includes('d-underlay')), 'hover paints the coloured underlay');
  assert.equal((html.match(/aria-current="date"/g) || []).length, 1, 'this month is marked');
  assert.match(html, /data-month="2026-12"[^>]*aria-current="date"/);
  assert.match(html, /prosinec 2026/);
  assert.match(html, /cyklus 6–7/);
  assert.match(html, /data-action="today" data-day="2026-12-15"><span>Zapsat dnes</, 'one click writes today');
  assert.match(html, /<h2[^>]*id="dGardenTitle"/);
  assert.doesNotMatch(html, /style=|<kbd/);
});

test('the flower scene lists the month days as buttons in calendar order, one in the tab order', () => {
  setLanguage('cs');
  const html = flowerSceneMarkup(december);
  setLanguage('en');
  const buttons = [...html.matchAll(/<button type="button" class="d-day-button[^"]*"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(buttons.length, 31);
  assert.deepEqual(buttons.map(tag => tag.match(/data-day="([^"]+)"/)[1]), december.days.map(item => item.key));
  assert.ok(buttons.every(tag => /aria-label="[^"]+"/.test(tag) && tag.includes('d-underlay')));
  assert.equal(buttons.filter(tag => tag.includes('tabindex="0"')).length, 1, 'a roving tab stop');
  assert.match(buttons[14], /tabindex="0"/, 'the selected day is the tab stop');
  assert.match(buttons[14], /aria-current="date"/, 'today is marked');
  assert.match(html, /data-month-step="-1"[^>]*aria-label="Předchozí měsíc: listopad"/);
  assert.match(html, /<h2[^>]*id="dFlowerTitle"[^>]*>prosinec 2026</);
  assert.doesNotMatch(html, /style=|<kbd/);
});

test('petal classes encode recorded data only, and every state has a non-colour cue', () => {
  assert.deepEqual(petalClasses(day(2)).sort(), ['bleed', 'd-pc', 'heavy', 'start', 'temp']);
  assert.deepEqual(petalClasses(day(6)).sort(), ['d-pc', 'spotting', 'temp']);
  assert.deepEqual(petalClasses(day(15)).sort(), ['d-pc', 'mark', 'selected', 'temp', 'today']);
  assert.deepEqual(petalClasses(day(16)).sort(), ['d-pc', 'future', 'mark']);
  assert.deepEqual(petalClasses(day(8)).sort(), ['d-pc']);
  const css = read('styles/d-scenes.css');
  assert.match(css, /\.d-pc\.future \.d-ps\s*\{[^}]*stroke-dasharray/, 'future days are dashed');
  assert.match(css, /\.d-pc\.mark \.d-mk/, 'the user mark has its ring');
  assert.match(css, /\.d-pc\.today \.d-ps\s*\{[^}]*stroke:\s*var\(--d-ink\)/, 'today has an ink outline');
  for (const html of [smallPetalMarkup(day(15)), bigPetalMarkup(day(15))]) {
    assert.match(html, /^<svg [^>]*aria-hidden="true"/, 'the petal art is decoration; the button carries the label');
  }
});

test('day labels and the short summary are plain facts in the reader’s language', () => {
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

test('the day scene lists the existing Day Info facts for a full day', () => {
  setLanguage('cs');
  const rows = slipRows(entries['2026-12-15'], { usualMeasurementTime: '07:00', isFuture: false, userMark: true });
  setLanguage('en');
  const byKey = Object.fromEntries(rows.map(row => [row.id, row]));
  assert.deepEqual(rows.map(row => row.id), ['temp', 'bleeding', 'mucus', 'cervix', 'mark', 'note']);
  assert.equal(byKey.temp.value, '36,55 °C · 06:30');
  assert.match(byKey.temp.adjusted, /36,60 °C/);
  assert.equal(byKey.mucus.value, 'Mokrý · Tažný · Průsvitný');
  assert.equal(byKey.mark.value, 'tvoje značka');
  assert.deepEqual(rows.filter(row => row.muted).map(row => row.id), ['bleeding']);
  const future = slipRows({ isFertile: true }, { isFuture: true, userMark: true });
  assert.equal(future.find(row => row.id === 'temp').value, 'nothing yet');
});

test('the day scene escapes user text and labels its heading', () => {
  const header = slipHeader(day(15));
  const html = detachedMarkup({ header, rows: slipRows({ other: '<img src=x onerror=alert(1)>' }, { isFuture: false, userMark: false }) });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x/);
  assert.match(html, /aria-labelledby="([^"]+)"[\s\S]*id="\1"/);
  assert.match(html, /tabindex="-1"/, 'the heading takes focus when the petal opens');
  assert.doesNotMatch(html, /style=|<kbd/);
});

test('a first-time user without a map sees one bud that starts the existing create-map flow', () => {
  setLanguage('cs');
  const html = firstRunMarkup();
  setLanguage('en');
  assert.match(html, /<button type="button"[^>]*data-action="create-map"[^>]*>[\s\S]*Založ svou první mapu/);
  assert.match(html, /data-action="import-map"[^>]*>[^<]*Importovat mapu/, 'a backup can still be imported');
  assert.match(html, /<svg class="d-bud"[^>]*aria-hidden="true"/);
});

test('Esc goes one scene up: back through history when the parent was the last scene, else to the parent', () => {
  const parent = '#/active-map?map=m&view=flower&month=2026-12';
  assert.equal(upNavigation({ parentHash: parent, previousHash: parent, depth: 2 }), 'back');
  assert.equal(upNavigation({ parentHash: parent, previousHash: '#/my-maps', depth: 2 }), 'navigate', 'a deep link opens the parent');
  assert.equal(upNavigation({ parentHash: parent, previousHash: parent, depth: 0 }), 'navigate', 'never leaves the app');
  assert.equal(upNavigation({ parentHash: null, previousHash: parent, depth: 3 }), null, 'the garden is the top');
});

test('every Variant D text has Czech, Slovak and Ukrainian translations', () => {
  const missing = [];
  const files = [...sourcesIn('garden'), ...sourcesIn('garden/meadow'), ...sourcesIn('shell')];
  for (const path of files) {
    for (const [, source, context] of read(path).matchAll(/\bt\(\s*'([^']+)'(?:,\s*'([^']+)')?/g)) {
      const key = context ? `${source}|${context}` : source;
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.push(`${path}: ${key}`);
    }
    for (const [, key] of read(path).matchAll(/\blabel: '([^']+)'/g)) {
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.push(`${path}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the scenes never show key hints, never run endless motion and write no inline styles', () => {
  const paths = [...sourcesIn('garden'), ...sourcesIn('garden/meadow'),
    'styles/d-scenes.css', 'styles/d-slip.css', 'styles/d-meadow.css'];
  for (const path of paths) {
    const source = read(path);
    assert.doesNotMatch(source, /<kbd|aria-keyshortcuts|\binfinite\b/, path);
    assert.doesNotMatch(source, /\.style\.|\.style\s*=|setProperty\(/, `${path} writes no inline styles`);
  }
  assert.match(read('styles/d-index.css'), /d-scenes\.css[\s\S]*d-slip\.css/);
  assert.match(read('styles/d-scenes.css'), /prefers-reduced-motion: reduce/);
  assert.match(read('styles/d-meadow.css'), /prefers-reduced-motion: reduce/);
});

test('the wheel, its day card and the hub menu are gone without a trace', () => {
  for (const path of ['garden/wheel.js', 'garden/flower-view.js', 'shell/esc-menu.js', 'styles/d-wheel.css']) {
    assert.equal(existsSync(new URL(`../${path}`, import.meta.url)), false, `${path} is removed`);
  }
  const dirs = ['', 'garden', 'shell', 'styles', 'ui', 'views', 'i18n', 'active-map', 'dev', 'test'];
  const sources = dirs.flatMap(dir => readdirSync(new URL(`../${dir}${dir ? '/' : ''}`, import.meta.url))
    .filter(name => /\.(js|css|html)$/.test(name)).map(name => `${dir}${dir ? '/' : ''}${name}`))
    .filter(path => path !== 'test/d-scenes.test.js');
  const traces = /wheel\.js|flower-view|esc-menu|createHubMenu|hubRoute|d-hub\b|d-hub-|createWheel|d-wheel|cardMarkup|d-card\b|d-card-|Open the main menu|Open petal|Petal\|card/;
  const found = sources.filter(path => traces.test(read(path)));
  assert.deepEqual(found, []);
});

test('while a D scene covers the stage, render() skips the hidden classic calendar, rows and chart', async () => {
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
  assert.match(read('garden/index.js'), /coversStage: \(\) =>[^;]*scene[^;]*!== 'chart'/);
});

test('entering a flower from the garden starts on today; coming back from a day keeps that day', async () => {
  const { flowerEntryDay } = await import('../garden/scenes.js');
  assert.equal(flowerEntryDay({ previousScene: 'garden', month: '2026-12', selectedKey: '2026-12-17', todayKey: '2026-12-16' }), '2026-12-16');
  assert.equal(flowerEntryDay({ previousScene: null, month: '2026-12', selectedKey: '2026-12-17', todayKey: '2026-12-16' }), '2026-12-16');
  assert.equal(flowerEntryDay({ previousScene: 'day', month: '2026-12', selectedKey: '2026-12-17', todayKey: '2026-12-16' }), '2026-12-17');
  assert.equal(flowerEntryDay({ previousScene: 'flower', month: '2026-12', selectedKey: '2026-12-03', todayKey: '2026-12-16' }), '2026-12-03');
  assert.equal(flowerEntryDay({ previousScene: 'garden', month: '2026-11', selectedKey: '2026-11-20', todayKey: '2026-12-16' }), '2026-11-20');
  assert.equal(flowerEntryDay({ previousScene: 'garden', month: '2026-11', selectedKey: '2026-12-01', todayKey: '2026-12-16' }), null);
});
