import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { cycleStatus, paddedNumeral, statusChipMarkup, viewTabsMarkup, ghostWord } = await import('../shell/d-shell.js');
const {
  HUB_ITEMS, hubRoute, routeHref, hubIndexForRoute, moveHubIndex, hubMenuMarkup, createFocusReturn,
} = await import('../shell/esc-menu.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sources = dir => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter(name => /\.(js|css)$/.test(name)).map(name => `${dir}/${name}`);
const dFiles = () => [...sources('shell'), ...sources('garden'), ...sources('styles').filter(path => /styles\/d-/.test(path))];

const entries = {
  '2026-11-01': { bleeding: 'menstruation' },
  '2026-12-02': { bleeding: 'menstruation' },
  '2026-12-15': { temp: 36.5 },
};

test('the status chip states the cycle and its day for a day, and nothing before the first cycle', () => {
  assert.deepEqual(cycleStatus({ entries, key: '2026-12-15' }), { cycle: 2, day: 14 });
  assert.deepEqual(cycleStatus({ entries, key: '2026-12-01' }), { cycle: 1, day: 31 });
  assert.equal(cycleStatus({ entries, key: '2026-10-15' }), null);
  assert.equal(cycleStatus({ entries, key: null }), null);
});

test('numerals dim their padding zeros but read as plain numbers', () => {
  assert.deepEqual(paddedNumeral(7, 2), { pad: '0', digits: '7' });
  assert.deepEqual(paddedNumeral(14, 3), { pad: '0', digits: '14' });
  assert.deepEqual(paddedNumeral(123, 2), { pad: '', digits: '123' });
  const chip = statusChipMarkup({ cycle: 7, day: 14 });
  assert.match(chip, /<span class="d-pad" aria-hidden="true">0<\/span>7/);
  assert.match(chip, /<span class="d-pad" aria-hidden="true">0<\/span>14/);
  assert.equal(statusChipMarkup(null), '');
});

test('the view tabs are real links to the active map views, the current one marked', () => {
  const html = viewTabsMarkup({ view: 'chart', mapId: 'map-1' });
  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)];
  assert.equal(links.length, 3);
  assert.deepEqual(links.map(([, href]) => href), [
    '#/active-map?map=map-1', '#/active-map?map=map-1&amp;view=chart', '#/active-map?map=map-1&amp;view=garden',
  ]);
  assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
  assert.match(html, /aria-current="page"[^>]*data-view="chart"|data-view="chart"[^>]*aria-current="page"/);
  assert.equal(viewTabsMarkup({ view: null, mapId: 'x' }).includes('aria-current'), false, 'no tab is current off the map');
  assert.doesNotMatch(html, /[123]</, 'tabs carry no key numbers');
});

test('the ghost word names the screen: the month on the flower, the view name otherwise', () => {
  assert.equal(ghostWord({ screen: 'active-map', view: 'flower', month: 'prosinec' }), 'prosinec');
  assert.equal(ghostWord({ screen: 'active-map', view: 'chart', month: 'prosinec' }), 'Graph');
  assert.equal(ghostWord({ screen: 'active-map', view: 'garden' }), 'Garden');
  assert.equal(ghostWord({ screen: 'my-maps' }), 'Maps');
  assert.equal(ghostWord({ screen: 'my-profile' }), 'Profile');
  assert.equal(ghostWord({ screen: 'menu' }), 'Home');
});

test('the hub has six words in order, each a link to an existing screen', () => {
  assert.deepEqual(HUB_ITEMS.map(item => item.id), ['flower', 'chart', 'garden', 'maps', 'backup', 'profile']);
  assert.deepEqual(HUB_ITEMS.map(item => item.label), ['Flower', 'Graph', 'Garden', 'Maps', 'Backup', 'Profile']);
  const href = id => routeHref(hubRoute(id, { mapId: 'm1' }));
  assert.equal(href('flower'), '#/active-map?map=m1');
  assert.equal(href('chart'), '#/active-map?map=m1&view=chart');
  assert.equal(href('garden'), '#/active-map?map=m1&view=garden');
  assert.equal(href('maps'), '#/my-maps');
  assert.equal(href('backup'), '#/my-maps', 'export and import live on My Maps');
  assert.equal(href('profile'), '#/my-profile');
  assert.equal(routeHref(hubRoute('chart', { mapId: null })), '#/my-maps', 'without a map the views lead to My Maps');
});

test('the hub opens on the word for the current screen and arrows move without wrapping', () => {
  const route = (screen, params = {}) => ({ screen, params: new URLSearchParams(params) });
  assert.equal(hubIndexForRoute(route('active-map', { map: 'a' })), 0);
  assert.equal(hubIndexForRoute(route('active-map', { map: 'a', view: 'garden' })), 2);
  assert.equal(hubIndexForRoute(route('my-maps')), 3);
  assert.equal(hubIndexForRoute(route('my-profile')), 5);
  assert.equal(hubIndexForRoute(route('menu')), 0);
  assert.equal(hubIndexForRoute(null), 0);
  assert.equal(moveHubIndex(0, 'ArrowDown'), 1);
  assert.equal(moveHubIndex(0, 'ArrowUp'), 0);
  assert.equal(moveHubIndex(5, 'ArrowDown'), 5);
  assert.equal(moveHubIndex(3, 'Home'), 0);
  assert.equal(moveHubIndex(1, 'End'), 5);
  assert.equal(moveHubIndex(2, 'KeyE'), null);
});

test('the hub markup is a labelled navigation list with one selected word and escaped user text', () => {
  const html = hubMenuMarkup({
    selected: 4, mapId: 'm1', mapName: '<b>My</b> map', month: 'December 2026',
    today: new Date(2026, 11, 15), status: { cycle: 7, day: 14 },
  });
  assert.match(html, /<nav [^>]*aria-label="Main menu"/);
  const words = [...html.matchAll(/<a class="d-hub-link"[^>]*href="([^"]+)"/g)].map(([, href]) => href);
  assert.equal(words.length, 6);
  assert.equal((html.match(/class="d-hub-item is-selected"/g) || []).length, 1);
  assert.match(html, /data-index="4"[^>]*class="d-hub-item is-selected"|class="d-hub-item is-selected"[^>]*data-index="4"/);
  const bands = html.match(/class="d-hub-band"[^>]*tabindex="-1"[^>]*aria-hidden="true"/g) || [];
  assert.equal(bands.length, 6, 'each word has a full-width pointer band outside the tab order');
  assert.match(html, /&lt;b&gt;My&lt;\/b&gt; map/);
  assert.doesNotMatch(html, /<b>My/);
  assert.match(html, /aria-describedby="dHubHelp4"/);
});

test('closing a layer returns focus to the control that opened it, or to a fallback when it is gone', () => {
  const focused = [];
  const control = (name, connected = true) => ({ name, isConnected: connected, focus: () => focused.push(name) });
  const document = { activeElement: control('emblem'), body: control('body') };
  const focusReturn = createFocusReturn(document);
  focusReturn.remember();
  focusReturn.restore(control('fallback'));
  assert.deepEqual(focused, ['emblem']);
  document.activeElement = control('removed', false);
  focusReturn.remember();
  focusReturn.restore(control('fallback'));
  assert.deepEqual(focused, ['emblem', 'fallback']);
  document.activeElement = document.body;
  focusReturn.remember();
  focusReturn.restore(null);
  assert.deepEqual(focused, ['emblem', 'fallback'], 'the page body is never a target');
});

test('every shell text has Czech, Slovak and Ukrainian translations', () => {
  const missing = [];
  for (const path of sources('shell').filter(name => name.endsWith('.js'))) {
    for (const [, source, context] of read(path).matchAll(/\bt\(\s*'([^']+)'(?:,\s*'([^']+)')?/g)) {
      const key = context ? `${source}|${context}` : source;
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.push(`${path}: ${key}`);
    }
    for (const [, key] of read(path).matchAll(/(?:label|helper): '([^']+)'/g)) {
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.push(`${path}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
  setLanguage('cs');
  assert.equal(hubMenuMarkup({ selected: 0, today: new Date(2026, 11, 15) }).includes('>K<'), true, 'Květ starts with its big initial');
  setLanguage('en');
});

test('Variant D has no endless motion and no key caps', () => {
  for (const path of dFiles()) {
    const source = read(path).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(source, /\binfinite\b/, `${path} has no infinite animation`);
    assert.doesNotMatch(source, /<kbd|\bkbd\b|aria-keyshortcuts/, `${path} shows no key caps`);
  }
});

test('the D shell paints selection and hover as an accent underlay, never red', () => {
  const css = read('styles/d-shell.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /--d-coverline|#a3222d|\bred\b/);
  assert.match(css, /\.d-tab:hover/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('My Profile has the Variant D preview switch; language and sign-out sit there for D', () => {
  const profile = read('views/profile.js');
  assert.match(profile, /type="checkbox" role="switch" id="uiVariantSwitch"/);
  assert.match(profile, /data-i18n>Variant D preview</);
  assert.match(profile, /class="profile-account d-only"[^>]*>[\s\S]*class="language-picker"[\s\S]*id="profileSignOutBtn"/);
  const router = read('router.js');
  const setup = router.slice(router.indexOf('case "profile-setup"'), router.indexOf('case "menu"'));
  const mine = router.slice(router.indexOf('case "my-profile"'), router.indexOf('case "my-maps"'));
  assert.doesNotMatch(setup, /preferences/, 'first-run setup stays as it is');
  assert.match(mine, /preferences: \{[^}]*variant: currentUiVariant\(\)[^}]*onVariantChange: setUiVariant/);
  assert.match(read('styles/base.css'), /\.d-only\s*\{\s*display:\s*none/);
  assert.match(read('styles/d-shell.css'), /html\.theme-d\.d-desktop \.d-only/);
});
