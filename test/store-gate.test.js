import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { createStoreGate, gatedLoad } = await import('../auth/store-gate.js');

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

test('bootstrap gates the D chunk on the account storage and never imports the store early', () => {
  const bootstrap = read('bootstrap.js');
  assert.match(bootstrap, /gatedLoad\(storeGate\.ready/);
  // The gate opens after the persistence of the account is configured and before the app starts.
  const open = bootstrap.indexOf('storeGate.release()');
  assert.ok(open > bootstrap.indexOf('configurePersistence(() => cloud)'), 'released after the cloud adapter is configured');
  assert.ok(open < bootstrap.indexOf('startApplication(auth)'), 'released before the app starts');
  assert.match(bootstrap, /await gardenLoaded/);
  assert.match(read('dev/local-preview.js'), /storeReady\?\.\(\)/);
});
