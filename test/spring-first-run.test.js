import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';
globalThis.localStorage = new MemoryStorage();
const { gardenShowsRoute, isProfileSetup } = await import('../garden/first-run.js');
const { ADD_MAP_KEY } = await import('../garden/spring/garden-model.js');
const { createNavStore } = await import('../garden/spring/nav-store.js');

test('the garden covers every screen, the first profile setup included', () => {
  for (const screen of ['profile-setup', 'menu', 'my-maps', 'my-profile', 'create-map', 'active-map']) {
    assert.equal(gardenShowsRoute({ screen }), true, screen);
  }
  assert.equal(gardenShowsRoute(null), false, 'nothing to show before the router starts');
});

test('only the profile-setup route asks the garden for its welcome sheet', () => {
  assert.equal(isProfileSetup({ screen: 'profile-setup' }), true);
  assert.equal(isProfileSetup({ screen: 'my-maps' }), false);
  assert.equal(isProfileSetup(null), false);
});

test('after the welcome sheet a user without maps lands in the garden on the new map plus', () => {
  const nav = createNavStore({ today: () => '2026-12-22', gardenKeys: () => [ADD_MAP_KEY] });
  assert.equal(nav.get().scene, 'title');
  nav.enterGarden();
  assert.equal(nav.get().scene, 'garden');
  assert.equal(nav.get().focusMap, ADD_MAP_KEY);
});
