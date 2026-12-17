import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { createStoreGate, gatedLoad, landingMode } = await import('../auth/d-entry.js');

test('Variant D code that builds the store waits until the account storage is chosen', async () => {
  const gate = createStoreGate();
  const calls = [];
  const load = gatedLoad(gate.ready, () => { calls.push('loaded'); return 'chunk'; });
  const loading = load();
  await Promise.resolve();
  assert.deepEqual(calls, [], 'the D chunk (which imports the singleton store) must not load before sign-in');
  gate.release();
  assert.equal(await loading, 'chunk');
  assert.deepEqual(calls, ['loaded']);
  assert.equal(await gatedLoad(gate.ready, () => 'again')(), 'again', 'after release it loads at once');
});

test('signed-out visitors of Variant D land on the painted sign-in, not the classic welcome page', () => {
  assert.equal(landingMode('welcome', true), 'sign-in');
  assert.equal(landingMode('welcome', false), 'welcome');
  for (const mode of ['sign-in', 'sign-up', 'forgot-password', 'verify-email', 'loading', 'error']) {
    assert.equal(landingMode(mode, true), mode);
  }
});

test('bootstrap gates the D chunk on the account storage and never imports the store early', () => {
  const bootstrap = read('bootstrap.js');
  assert.match(bootstrap, /gatedLoad\(storeGate\.ready/);
  // The gate opens after the persistence of the account is configured and before the app starts.
  const open = bootstrap.indexOf('storeGate.release()');
  assert.ok(open > bootstrap.indexOf('configurePersistence(() => cloud)'), 'released after the cloud adapter is configured');
  assert.ok(open < bootstrap.indexOf('startApplication(auth)'), 'released before the app starts');
  assert.match(bootstrap, /await gardenLoaded/);
  assert.match(bootstrap, /landingMode\(/);
  assert.match(read('dev/local-preview.js'), /storeReady\?\.\(\)/);
});

test('the D sign-in has no way back to the classic welcome page', () => {
  const auth = read('views/auth.js');
  assert.match(auth, /!d && \(mode === "sign-in" \|\| mode === "sign-up"\)[^\n]*data-auth-mode="welcome"/);
});

test('the D session check shows no gerbera and no unstyled text', () => {
  const auth = read('views/auth.js');
  assert.match(auth, /d && mode === "loading"[\s\S]{0,400}dl-screen hidden/);
});
