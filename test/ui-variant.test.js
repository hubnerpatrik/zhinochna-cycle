import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { MemoryStorage } from './setup.js';

const {
  UI_VARIANT_STORAGE_KEY, resolveUiVariant, startUiVariant, setUiVariant, currentUiVariant, preloadUiVariant,
} = await import('../ui-variant.js');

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

function fakeWindow({ search = '', stored = null } = {}) {
  const storage = new MemoryStorage();
  if (stored) storage.setItem(UI_VARIANT_STORAGE_KEY, stored);
  const root = { classList: classList() };
  const win = {
    storage, root, document: { documentElement: root }, reloads: 0,
    reload: () => { win.reloads += 1; },
    location: { search },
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

test('starting D marks the root at any width and lazy-loads the D entry once', () => {
  const win = fakeWindow({ search: '?ui=d' });
  let loads = 0;
  const state = startUiVariant({ ...win, load: () => { loads += 1; } });
  assert.deepEqual([...win.root.classList.names].sort(), ['d-active', 'theme-d']);
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), 'd', 'the device preference persists');
  assert.equal(state.active(), true);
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
  assert.deepEqual([...win.root.classList.names].sort(), ['d-active', 'theme-d']);
  assert.equal(loads, 1);
  assert.equal(currentUiVariant(), 'd');
  setUiVariant('classic');
  assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), 'classic');
  assert.equal(win.reloads, 1, 'without an unload hook, leaving a mounted D reloads');
  assert.deepEqual([...win.root.classList.names], [], 'classic leaves no D class behind');
  setUiVariant('d');
  assert.equal(loads, 1, 'the D entry is imported once');
  setUiVariant('fancy');
  assert.equal(currentUiVariant(), 'd', 'unknown values are ignored');
});

test('with an unload hook the switch to classic and back runs live, without a reload', () => {
  const win = fakeWindow({ search: '?ui=d' });
  let loads = 0;
  let unloads = 0;
  startUiVariant({ ...win, load: () => { loads += 1; }, unload: () => { unloads += 1; } });
  setUiVariant('classic');
  assert.equal(win.reloads, 0, 'no restart');
  assert.equal(unloads, 1, 'D takes itself down');
  assert.deepEqual([...win.root.classList.names], []);
  setUiVariant('d');
  assert.equal(loads, 2, 'D mounts again');
  assert.deepEqual([...win.root.classList.names].sort(), ['d-active', 'theme-d']);
});

test('a switch hands on the promise of the look being drawn, so the switch animation can wait for it', async () => {
  const win = fakeWindow();
  const order = [];
  let preloads = 0;
  startUiVariant({
    ...win,
    load: () => Promise.resolve().then(() => order.push('garden drawn')),
    unload: () => Promise.resolve().then(() => order.push('garden down')),
    preload: () => { preloads += 1; },
  });
  preloadUiVariant();
  assert.equal(preloads, 1, 'classic fetches the new look ahead of a switch');
  await setUiVariant('d');
  assert.deepEqual(order, ['garden drawn']);
  preloadUiVariant();
  assert.equal(preloads, 1, 'nothing to fetch while the new look is on');
  await setUiVariant('classic');
  assert.deepEqual(order, ['garden drawn', 'garden down']);
  assert.equal(await setUiVariant('fancy'), undefined, 'unknown values still return a settled promise');
});

test('switching to classic does not reload when D never mounted', () => {
  const win = fakeWindow();
  startUiVariant({ ...win });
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

test('the inline head script mirrors ui-variant.js: theme-d and d-active before the first paint', () => {
  const source = headScript();
  assert.ok(source.length <= 1024, `the head script stays under 1 KB (${source.length} B)`);
  const cases = [
    { search: '' }, { search: '?ui=d' }, { stored: 'd' }, { search: '?ui=classic', stored: 'd' }, { search: '?ui=x', stored: 'd' },
  ];
  for (const options of cases) {
    const win = fakeWindow(options);
    vm.runInNewContext(source, { location: win.location, localStorage: win.storage, document: win.document, URLSearchParams });
    const expected = resolveUiVariant({ search: options.search ?? '', stored: options.stored ?? null });
    const label = JSON.stringify(options);
    assert.equal(win.root.classList.contains('theme-d'), expected.variant === 'd', `${label}: theme-d`);
    assert.equal(win.root.classList.contains('d-active'), expected.variant === 'd', `${label}: d-active`);
    assert.equal(win.storage.getItem(UI_VARIANT_STORAGE_KEY), expected.persist ?? options.stored ?? null, `${label}: storage`);
  }
});

test('a broken storage never stops the page from starting', () => {
  const win = fakeWindow({ search: '?ui=d' });
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.doesNotThrow(() => vm.runInNewContext(headScript(), {
    location: win.location, localStorage: storage, document: win.document, URLSearchParams,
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

test('the sign-in stage of D loads only under D and touches no account data', () => {
  const bootstrap = read('bootstrap.js');
  assert.match(bootstrap, /function wearAuthLook\(options\) \{\n(?:.*\n){0,3}?\s*import\("\.\/garden\/auth-look\.js"\)/);
  const wears = [...bootstrap.matchAll(/^.*wearAuthLook\(.*$/gm)].map(match => match[0].trim());
  assert.deepEqual(wears, [
    'function wearAuthLook(options) {',
    'void wearAuthLook();',
    'if (target === "d") await wearAuthLook({ arrive: false });',
  ], 'worn at start-up under D, or when the sign-in switch turns D on');
  assert.match(bootstrap, /if \(currentUiVariant\(\) === "d"\) \{\n\s*void wearAuthLook\(\);/);
  const imports = [...read('garden/auth-look.js').matchAll(/^import .* from ['"](.+)['"];?$/gm)].map(match => match[1]);
  assert.deepEqual(imports, ['../i18n.js'], 'only the translations, never the store or the garden chunk');
});

test('the variant is a device preference, never part of account state', () => {
  for (const path of ['store.js', 'data-validation.js', 'backup.js']) {
    assert.doesNotMatch(read(path), /cycle-app-ui|ui-variant/, `${path} knows nothing about the UI variant`);
  }
});
