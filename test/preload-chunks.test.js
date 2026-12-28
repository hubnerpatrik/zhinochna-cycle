import test from 'node:test';
import assert from 'node:assert/strict';
import { preloadTags } from '../scripts/preload-chunks.js';

const chunk = (fileName, facadeModuleId, imports = [], css = []) => ({
  type: 'chunk', fileName, facadeModuleId, imports, viteMetadata: { importedCss: new Set(css) },
});
const bundle = Object.fromEntries([
  chunk('assets/index-a.js', '/repo/index.html', ['assets/i18n-b.js']),
  chunk('assets/app-c.js', '/repo/app.js', ['assets/bindings-d.js', 'assets/i18n-b.js']),
  chunk('assets/bindings-d.js', null),
  chunk('assets/garden-e.js', '/repo/garden/index.js', ['assets/bindings-d.js'], ['assets/garden-f.css']),
].map(item => [item.fileName, item]));

test('the app chunk is fetched while the sign-in check runs, not after it', () => {
  const html = preloadTags(bundle, '/');
  assert.match(html, /<link rel="modulepreload" crossorigin fetchpriority="low" href="\/assets\/app-c\.js">/);
  assert.match(html, /<link rel="modulepreload" crossorigin fetchpriority="low" href="\/assets\/bindings-d\.js">/);
  assert.doesNotMatch(html, /i18n-b\.js/, 'the entry already loads it');
});

test('only the new look fetches its own code and styles early', () => {
  const html = preloadTags(bundle, '/');
  const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? '';
  assert.match(script, /classList\.contains\('d-active'\)/, 'classic never downloads the garden');
  assert.match(script, /\/assets\/garden-e\.js/);
  assert.match(script, /\/assets\/garden-f\.css/);
  assert.doesNotMatch(html.replace(script, ''), /garden-e\.js/);
});

test('nothing is added when the chunks are missing', () => {
  assert.equal(preloadTags({}, '/'), '');
});
