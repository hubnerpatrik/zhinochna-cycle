import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { MemoryStorage } from './setup.js';

const {
  UI_VARIANT_STORAGE_KEY, resolveUiVariant, isDActive, dFontPreloads, startUiVariant, setUiVariant, currentUiVariant,
} = await import('../ui-variant.js');
const { D_DESKTOP_QUERY } = await import('../core.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function classList() {
  const names = new Set();
  return {
    names,
    add: (...items) => items.forEach(item => names.add(item)),
    remove: (...items) => items.forEach(item => names.delete(item)),
    toggle: (item, force) => { (force ? names.add(item) : names.delete(item)); return force; },
    contains: item => names.has(item),
  };
}

test('the variant comes from ?ui first, then the stored device preference, else classic', () => {
  assert.deepEqual(resolveUiVariant({ search: '', stored: null }), { variant: 'classic', persist: null });
  assert.deepEqual(resolveUiVariant({ search: '?ui=d', stored: null }), { variant: 'd', persist: 'd' });
  assert.deepEqual(resolveUiVariant({ search: '?ui=classic', stored: 'd' }), { variant: 'classic', persist: 'classic' });
  assert.deepEqual(resolveUiVariant({ search: '', stored: 'd' }), { variant: 'd', persist: null });
  assert.deepEqual(resolveUiVariant({ search: '?demo=garden&ui=d', stored: 'classic' }), { variant: 'd', persist: 'd' });
  assert.deepEqual(resolveUiVariant({ search: '?ui=fancy', stored: 'garbage' }), { variant: 'classic', persist: null });
});

test('D is active only for the D variant on a desktop-wide window', () => {
  assert.equal(D_DESKTOP_QUERY, '(min-width: 1024px)');
  assert.equal(isDActive('d', true), true);
  assert.equal(isDActive('d', false), false);
  assert.equal(isDActive('classic', true), false);
});

test('D font preloads are two files per language, Cyrillic only for Ukrainian', () => {
  assert.deepEqual(dFontPreloads('cs'), ['/fonts/d/alegreya-latin.v1.woff2', '/fonts/d/playfair-900-latin.v1.woff2']);
  assert.deepEqual(dFontPreloads('uk'), ['/fonts/d/alegreya-cyrillic.v1.woff2', '/fonts/d/playfair-900-cyrillic.v1.woff2']);
  assert.deepEqual(dFontPreloads(null), dFontPreloads('en'));
  for (const url of [...dFontPreloads('cs'), ...dFontPreloads('uk')]) {
    assert.ok(existsSync(new URL(`../public${url}`, import.meta.url)), `${url} exists`);
  }
});

function fakeWindow({ search = '', stored = null, wide = true, language = null } = {}) {
  const storage = new MemoryStorage();
  if (stored) storage.setItem(UI_VARIANT_STORAGE_KEY, stored);
  if (language) storage.setItem('cycle-app-language', language);
  const media = { matches: wide, listeners: [], addEventListener(type, listener) { this.listeners.push(listener); } };
  const queries = [];
  const preloads = [];
  const root = { classList: classList() };
  const document = {
    documentElement: root,
    head: { appendChild: node => preloads.push(node) },
    createElement: () => ({}),
  };
  const win = {
    storage, media, queries, preloads, root, document, reloads: 0,
    reload: () => { win.reloads += 1; },
    location: { search },
    matchMedia: query => { queries.push(query); return media; },
  };
  return win;
}

test('starting the classic variant changes nothing and loads no D code', async () => {
  const win = fakeWindow();
  let loads = 0;
  const state = startUiVariant({ ...win, load: () => { loads += 1; } });
  assert.equal(state.variant, 'classic');
  assert.deepEqual([...win.root.classList.names], []);
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), null, 'nothing is written without ?ui');
  assert.equal(loads, 0);
});

test('starting D on a desktop marks the root and lazy-loads the D entry once', () => {
  const win = fakeWindow({ search: '?ui=d' });
  let loads = 0;
  startUiVariant({ ...win, load: () => { loads += 1; } });
  assert.deepEqual([...win.root.classList.names].sort(), ['d-desktop', 'theme-d']);
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), 'd', 'the device preference persists');
  assert.deepEqual(win.queries, [D_DESKTOP_QUERY]);
  assert.equal(loads, 1);
  win.media.matches = false;
  win.media.listeners.forEach(listener => listener());
  assert.equal(win.root.classList.contains('d-desktop'), false, 'narrow windows fall back to the classic layout');
  win.media.matches = true;
  win.media.listeners.forEach(listener => listener());
  assert.equal(win.root.classList.contains('d-desktop'), true);
  assert.equal(loads, 1, 'the entry is imported only once');
});

test('a narrow window keeps the classic layout until it becomes desktop-wide', () => {
  const win = fakeWindow({ stored: 'd', wide: false });
  let loads = 0;
  startUiVariant({ ...win, load: () => { loads += 1; } });
  assert.deepEqual([...win.root.classList.names], ['theme-d']);
  assert.equal(loads, 0);
  win.media.matches = true;
  win.media.listeners.forEach(listener => listener());
  assert.equal(win.root.classList.contains('d-desktop'), true);
  assert.equal(loads, 1);
});

test('the Profile switch turns D on and off live and remembers the choice on this device', () => {
  const win = fakeWindow();
  let loads = 0;
  const state = startUiVariant({ ...win, load: () => { loads += 1; } });
  assert.equal(state.current(), 'classic');
  assert.equal(currentUiVariant(), 'classic');
  setUiVariant('d');
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), 'd');
  assert.deepEqual([...win.root.classList.names].sort(), ['d-desktop', 'theme-d']);
  assert.equal(loads, 1);
  assert.equal(currentUiVariant(), 'd');
  setUiVariant('classic');
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), 'classic');
  assert.equal(win.reloads, 1, 'leaving a mounted D reloads, so no D markup stays behind the classic UI');
  assert.deepEqual([...win.root.classList.names], [], 'classic leaves no D class behind');
  win.media.listeners.forEach(listener => listener());
  assert.deepEqual([...win.root.classList.names], [], 'a later resize does not bring D back');
  setUiVariant('d');
  assert.equal(loads, 1, 'the D entry is imported once');
  assert.equal(win.media.listeners.length, 1, 'one width listener, however often it is switched');
  setUiVariant('fancy');
  assert.equal(currentUiVariant(), 'd', 'unknown values are ignored');
});

test('switching to classic does not reload when D never mounted (a narrow window)', () => {
  const win = fakeWindow({ stored: 'd', wide: false });
  startUiVariant({ ...win, load: () => assert.fail('D must not load') });
  setUiVariant('classic');
  assert.equal(win.reloads, 0);
  assert.deepEqual([...win.root.classList.names], []);
});

function headScript() {
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  const scripts = [...head.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, 'index.html has one inline head script');
  assert.ok(head.indexOf(scripts[0][0]) < head.indexOf('styles/index.css'), 'it runs before the stylesheet');
  return scripts[0][1];
}

test('the inline head script mirrors ui-variant.js and preloads D fonts only when D is active', () => {
  const source = headScript();
  assert.ok(source.length <= 1024, `the head script stays under 1 KB (${source.length} B)`);
  assert.ok(source.includes(`'${D_DESKTOP_QUERY}'`), 'the head script uses D_DESKTOP_QUERY from core.js');
  const cases = [
    { search: '' }, { search: '?ui=d' }, { search: '?ui=d', wide: false }, { stored: 'd' },
    { stored: 'd', language: 'uk' }, { search: '?ui=classic', stored: 'd' }, { search: '?ui=x', stored: 'd' },
  ];
  for (const options of cases) {
    const win = fakeWindow(options);
    vm.runInNewContext(source, {
      location: win.location, localStorage: win.storage, matchMedia: win.matchMedia, document: win.document,
      URLSearchParams,
    });
    const expected = resolveUiVariant({ search: options.search ?? '', stored: options.stored ?? null });
    const active = isDActive(expected.variant, options.wide ?? true);
    const label = JSON.stringify(options);
    assert.equal(win.root.classList.contains('theme-d'), expected.variant === 'd', `${label}: theme-d`);
    assert.equal(win.root.classList.contains('d-desktop'), active, `${label}: d-desktop`);
    assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), expected.persist ?? options.stored ?? null, `${label}: storage`);
    assert.deepEqual(win.preloads.map(link => link.href), active ? dFontPreloads(options.language) : [], `${label}: preloads`);
    for (const link of win.preloads) {
      assert.deepEqual([link.rel, link.as, link.type, link.crossOrigin], ['preload', 'font', 'font/woff2', 'anonymous']);
    }
  }
});

test('a broken storage never stops the page from starting', () => {
  const win = fakeWindow({ search: '?ui=d' });
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.doesNotThrow(() => vm.runInNewContext(headScript(), {
    location: win.location, localStorage: storage, matchMedia: win.matchMedia, document: win.document, URLSearchParams,
  }));
  assert.doesNotThrow(() => startUiVariant({ ...win, storage, load: () => {} }));
});

function sourceFiles(directory = new URL('../', import.meta.url), prefix = '') {
  return readdirSync(directory).flatMap(name => {
    if (['node_modules', 'dist', 'work', 'test', '.git'].includes(name)) return [];
    const url = new URL(name, directory);
    if (statSync(url).isDirectory()) return sourceFiles(new URL(`${name}/`, directory), `${prefix}${name}/`);
    return name.endsWith('.js') ? [`${prefix}${name}`] : [];
  });
}

test('classic users download nothing of D: the D entry and its CSS load only through one dynamic import', () => {
  assert.doesNotMatch(read('styles/index.css'), /d-[\w-]+\.css/, 'the classic stylesheet imports no D CSS');
  const outside = sourceFiles().filter(path => !path.startsWith('garden/') && !path.startsWith('dev/'));
  const staticImports = outside.filter(path => /from\s+["'][./]*garden\//.test(read(path)));
  assert.deepEqual(staticImports, [], 'nothing outside garden/ imports it statically');
  const dynamic = outside.filter(path => /import\(["']\.\/garden\/index\.js["']\)/.test(read(path)));
  assert.deepEqual(dynamic, ['bootstrap.js']);
  assert.match(read('bootstrap.js'), /startUiVariant\(\{[^}]*load:/);
  assert.match(read('garden/index.js'), /import ["']\.\.\/styles\/spring\/index\.css["']/);
  assert.doesNotMatch(read('styles/index.css'), /spring\//, 'the classic stylesheet imports no garden CSS');
});

test('the variant is a device preference, never part of account state', () => {
  for (const path of ['store.js', 'data-validation.js', 'backup.js']) {
    assert.doesNotMatch(read(path), /cycle-app-ui|ui-variant/, `${path} knows nothing about the UI variant`);
  }
});
