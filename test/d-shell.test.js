import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { cycleStatus, paddedNumeral, statusChipMarkup, ghostWord } = await import('../shell/d-shell.js');
const { switcherMarkup, accountMenuMarkup, mapMenuMarkup, ACCOUNT_ITEMS, accountAction, routeHref } = await import('../shell/switcher.js');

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

test('the switcher offers Zahrada · Graf as real links, the current one marked, no key numbers', () => {
  const links = html => [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)];
  const flower = switcherMarkup({ scene: 'flower', mapId: 'map-1', month: '2026-11' });
  assert.deepEqual(links(flower).map(([, href]) => href), ['#/active-map?map=map-1', '#/active-map?map=map-1&amp;view=chart&amp;month=2026-11']);
  assert.match(flower, /<nav class="d-switch" aria-label="Views">/);
  assert.match(flower, /data-scene="chart" data-month="2026-11"/, 'the chart link carries its month');
  const current = html => [...html.matchAll(/<a [^>]*data-scene="(\w+)"[^>]*aria-current="page"/g)].map(([, scene]) => scene);
  assert.deepEqual(current(flower), ['garden'], 'a flower lives in the garden');
  assert.deepEqual(current(switcherMarkup({ scene: 'day', mapId: 'm', month: '2026-11' })), ['garden']);
  assert.deepEqual(current(switcherMarkup({ scene: 'chart', mapId: 'm', month: '2026-11' })), ['chart']);
  assert.deepEqual(current(switcherMarkup({ scene: null, mapId: 'm' })), [], 'nothing is current off the map');
  assert.doesNotMatch(flower, /[123]</);
  assert.match(flower, /<button type="button" class="d-account d-underlay"[^>]*popovertarget="dAccountMenu"[^>]*aria-label="Account"/);
});

test('the map switcher is a solid chip with the map name; its menu lists every map and a new one', () => {
  const html = switcherMarkup({ scene: 'garden', mapId: 'map-1', mapName: 'Moje <mapa>' });
  assert.match(html, /^<button type="button" class="d-map-chip" popovertarget="dMapMenu" aria-label="Maps">Moje &lt;mapa&gt;<span aria-hidden="true">▾<\/span><\/button>/);
  assert.doesNotMatch(switcherMarkup({ scene: 'garden', mapId: null }), /d-map-chip/, 'no map, no chip');
  const menu = mapMenuMarkup({ maps: [{ id: 'map-1', name: 'Moje mapa' }, { id: 'map-2', name: 'Starší & mapa' }], mapId: 'map-1' });
  assert.match(menu, /<div class="d-map-menu" id="dMapMenu" popover aria-label="Maps">/);
  assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ['#/active-map?map=map-1', '#/active-map?map=map-2']);
  assert.match(menu, /href="#\/active-map\?map=map-1"[^>]*aria-current="true"/);
  assert.match(menu, /Starší &amp; mapa/);
  assert.match(menu, /<button type="button" class="d-account-item d-underlay" data-map-new>\+ New map<\/button>/);
});

test('Graf exists only for an open month: hidden in the garden and off the map', () => {
  const scenes = html => [...html.matchAll(/<a [^>]*data-scene="(\w+)"/g)].map(([, scene]) => scene);
  const garden = switcherMarkup({ scene: 'garden', mapId: 'map-1' });
  assert.deepEqual(scenes(garden), ['garden']);
  assert.doesNotMatch(garden, /d-switch-dot/, 'no lone separator');
  assert.deepEqual(scenes(switcherMarkup({ scene: null, mapId: 'm' })), ['garden']);
  assert.deepEqual(scenes(switcherMarkup({ scene: 'flower', mapId: 'm' })), ['garden'], 'no month, no chart');
  assert.deepEqual([...switcherMarkup({ scene: null, mapId: null }).matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ['#/my-maps'],
    'without a map the garden leads to My Maps');
});

test('the account menu holds Mapy · Záloha · Profil · Odhlásit; Záloha opens the export, not Maps', () => {
  assert.deepEqual(ACCOUNT_ITEMS.map(item => item.id), ['maps', 'backup', 'profile', 'classic-look', 'sign-out']);
  assert.deepEqual(accountAction('maps'), { type: 'route', route: 'my-maps' });
  assert.deepEqual(accountAction('backup'), { type: 'export' });
  assert.deepEqual(accountAction('profile'), { type: 'route', route: 'my-profile' });
  assert.deepEqual(accountAction('classic-look'), { type: 'variant', variant: 'classic' });
  assert.deepEqual(accountAction('sign-out'), { type: 'sign-out' });
  assert.equal(accountAction('nonsense'), null);
  setLanguage('cs');
  const html = accountMenuMarkup({ hasMap: true, canSignOut: true });
  setLanguage('en');
  assert.match(html, /<div class="d-account-menu" id="dAccountMenu" popover aria-label="Účet">/);
  const words = [...html.matchAll(/data-account="([^"]+)"[^>]*>([^<]+)</g)].map(([, id, word]) => `${id}:${word}`);
  assert.deepEqual(words, ['maps:Mapy', 'backup:Záloha', 'profile:Profil', 'classic-look:Klasický vzhled', 'sign-out:Odhlásit']);
  assert.ok([...html.matchAll(/<button [^>]*class="([^"]+)"/g)].every(([, classes]) => classes.includes('d-underlay')));
  const bare = accountMenuMarkup({ hasMap: false, canSignOut: false });
  assert.match(bare, /data-account="backup" disabled/, 'nothing to back up without a map');
  assert.match(bare, /data-account="sign-out" disabled/, 'local preview has no session');
  assert.equal(routeHref({ screen: 'my-maps', params: new URLSearchParams() }), '#/my-maps');
});

test('the ghost word names the scene: the month on a flower or a day, the scene name otherwise', () => {
  assert.equal(ghostWord({ screen: 'active-map', scene: 'flower', month: 'prosinec' }), 'prosinec');
  assert.equal(ghostWord({ screen: 'active-map', scene: 'day', month: 'prosinec' }), 'prosinec');
  assert.equal(ghostWord({ screen: 'active-map', scene: 'chart', month: 'prosinec' }), 'Graph');
  assert.equal(ghostWord({ screen: 'active-map', scene: 'garden' }), 'Garden');
  assert.equal(ghostWord({ screen: 'my-maps' }), 'Maps');
  assert.equal(ghostWord({ screen: 'my-profile' }), 'Profile');
  assert.equal(ghostWord({ screen: 'menu' }), 'Home');
})

test('every shell text has Czech, Slovak and Ukrainian translations', () => {
  const missing = [];
  for (const path of sources('shell').filter(name => name.endsWith('.js'))) {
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
  assert.match(css, /\.d-underlay:hover[^{]*::before\s*\{[^}]*background: var\(--d-accent/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('My Profile has the new-look switch; language and sign-out sit there for D', () => {
  const profile = read('views/profile.js');
  assert.match(profile, /type="checkbox" role="switch" id="uiVariantSwitch"/);
  assert.match(profile, /data-i18n>New look</);
  assert.match(profile, /class="profile-account d-only"[^>]*>[\s\S]*class="language-picker"[\s\S]*id="profileSignOutBtn"/);
  const router = read('router.js');
  const setup = router.slice(router.indexOf('case "profile-setup"'), router.indexOf('case "menu"'));
  const mine = router.slice(router.indexOf('case "my-profile"'), router.indexOf('case "my-maps"'));
  assert.doesNotMatch(setup, /preferences/, 'first-run setup stays as it is');
  assert.match(mine, /preferences: \{[^}]*variant: currentUiVariant\(\)[^}]*onVariantChange: setUiVariant/);
  assert.match(read('styles/base.css'), /\.d-only\s*\{\s*display:\s*none/);
  assert.match(read('styles/d-shell.css'), /html\.theme-d\.d-desktop \.d-only/);
});

test('the D account menu offers a way back to the classic look; it switches live in the shell', () => {
  assert.match(accountMenuMarkup({ hasMap: true, canSignOut: true }), /data-account="classic-look"[^>]*>Classic look</);
  assert.match(read('shell/d-shell.js'), /action\?\.type === 'variant'[\s\S]*setUiVariant\(action\.variant\)/);
  for (const key of ['New look', 'Classic look']) {
    assert.equal(messages[key]?.length, 3, `${key} has cs, sk and uk`);
  }
  assert.equal(messages['New look'][0], 'Nový vzhled');
  assert.equal(messages['Classic look'][0], 'Klasický vzhled');
});
