import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { monthFlower } = await import('../garden/month-flower-model.js');
const { gardenMonths } = await import('../garden/garden-model.js');
const { dayLabel } = await import('../garden/v3/words.js');
const { firstRunMarkup } = await import('../shell/first-run.js');
const { slipRows } = await import('../garden/petal-slip.js');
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

test('the v3 garden names every month and every day for assistive tech, and draws the rest as decoration', () => {
  const stage = read('garden/v3/stage.js');
  const gerbera = read('garden/v3/gerbera.js');
  assert.doesNotMatch(stage, /v3-flowers"[^>]*aria-hidden/, 'the month buttons live in the flower layer, so it is not hidden');
  for (const decoration of ['v3-reveal', 'v3-names', 'v3-stems', 'v3-fx', 'v3-swatches']) {
    assert.match(stage, new RegExp(`class="${decoration}" aria-hidden="true"`), `${decoration} is decoration`);
  }
  assert.match(gerbera, /<button type="button" class="v3-hit" tabindex="-1"><\/button>/, 'every garden head is a button');
  assert.match(gerbera, /flower\.hit\.setAttribute\('aria-label', monthTitle\(month\.key\)\)/, 'named by its month');
  assert.match(stage, /flower\.hit\?\.setAttribute\('tabindex', flower\.month\.key === key \? '0' : '-1'\)/, 'one month is the tab stop');
  assert.match(gerbera, /class="v3-petal"[^`]*role="button" tabindex="-1"/, 'every petal is a button');
  assert.match(gerbera, /setAttribute\('aria-label', dayLabel\(day, entry\)\)/, 'every petal is a labelled day');
  assert.match(gerbera, /flower\.days\.setAttribute\('aria-hidden', 'true'\)/, 'garden heads hide their petals until the flower opens');
  assert.match(stage, /petal\.index === index \? '0' : '-1'/, 'the selected day is the roving tab stop');
  assert.match(stage, /v3-day-title" tabindex="-1"/, 'the day heading takes focus when the petal opens');
  for (const art of ['v3-petal-art', 'v3-stem', 'v3-blob', 'v3-rings', 'v3-backs', 'v3-disk']) {
    assert.match(gerbera, new RegExp(`class="${art}"[^>]*aria-hidden="true"`), `${art} is decoration`);
  }
});

test('day labels are plain facts in the reader’s language', () => {
  setLanguage('cs');
  const label = dayLabel(day(15), entries['2026-12-15']);
  const future = dayLabel(day(16), entries['2026-12-16']);
  setLanguage('en');
  assert.match(label, /15\. prosince 2026/);
  assert.match(label, /cyklus 7 · den 14/);
  assert.match(label, /36,55 °C/);
  assert.match(label, /tvoje značka/);
  assert.doesNotMatch(label, /plodn/i);
  assert.doesNotMatch(future, /°C/, 'a day still to come shows no record');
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
  const files = [...sourcesIn('garden'), ...sourcesIn('garden/v3'), ...sourcesIn('shell')];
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
  const paths = [...sourcesIn('garden'), ...sourcesIn('garden/v3'),
    'styles/d-scenes.css', 'styles/d-slip.css', 'styles/d-v3.css'];
  for (const path of paths) {
    const source = read(path);
    assert.doesNotMatch(source, /<kbd|aria-keyshortcuts|\binfinite\b/, path);
    assert.doesNotMatch(source, /\.style\.|\.style\s*=|setProperty\(/, `${path} writes no inline styles`);
  }
  assert.match(read('styles/d-index.css'), /d-scenes\.css[\s\S]*d-slip\.css/);
  assert.match(read('styles/d-scenes.css'), /prefers-reduced-motion: reduce/);
  assert.match(read('styles/d-v3.css'), /prefers-reduced-motion: reduce/);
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

test('the chart of a month opens at the start of the cycle that the month begins in', async () => {
  const { chartMonthColumn } = await import('../garden/scenes.js');
  const columns = [
    ['2026-10-28', null], ['2026-10-29', 'c1'], ['2026-10-30', 'c1'], ['2026-11-01', 'c1'], ['2026-11-20', 'c2'], ['2026-12-02', 'c2'], ['2026-12-03', 'c3'],
  ].map(([key, cycleId]) => ({ key, cycleId }));
  assert.equal(chartMonthColumn(columns, '2026-11'), 1, 'November begins inside the cycle from 29 October');
  assert.equal(chartMonthColumn(columns, '2026-12'), 4, 'December begins inside the cycle from 20 November');
  assert.equal(chartMonthColumn(columns, '2026-10'), 0, 'days before the first cycle stand alone');
  assert.equal(chartMonthColumn(columns, '2027-02'), 6, 'a month after the records shows the last cycle');
  assert.equal(chartMonthColumn([], '2026-12'), 0);
});

test('the chart scene keeps the classic chart and paints it from D palette tokens only while shown', () => {
  const css = read('styles/d-chart.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'colours come from the D tokens');
  assert.doesNotMatch(css.replace(/@media \(hover: hover\)\s*\{[\s\S]*?\n\}/g, ''), /:hover/, 'hover only where it exists');
  assert.match(css, /--dc-chart-coverline:/);
  const scenes = read('garden/scenes.js');
  assert.match(scenes, /setChartThemeSource\(/);
  assert.doesNotMatch(scenes, /\.style\.|setProperty\(/);
});
