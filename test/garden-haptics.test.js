import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';
import { createHaptics, HAPTIC_PATTERNS, HAPTICS_STORAGE_KEY } from '../garden/spring/haptics.js';

function phone() {
  const calls = [];
  return { calls, navigator: { vibrate(pattern) { calls.push(pattern); return true; } } };
}

test('each named pattern vibrates once on a phone that can vibrate', () => {
  const device = phone();
  let now = 0;
  const haptics = createHaptics({ navigator: device.navigator, storage: new MemoryStorage(), now: () => (now += 1000) });
  assert.equal(haptics.supported, true);
  for (const name of Object.keys(HAPTIC_PATTERNS)) haptics.play(name);
  assert.deepEqual(device.calls, Object.values(HAPTIC_PATTERNS));
});

test('the patterns are short: no buzz longer than 60 ms, no pattern longer than 200 ms', () => {
  for (const [name, pattern] of Object.entries(HAPTIC_PATTERNS)) {
    const steps = [pattern].flat();
    assert.ok(steps.filter((_, i) => i % 2 === 0).every(ms => ms > 0 && ms <= 60), name);
    assert.ok(steps.reduce((sum, ms) => sum + ms, 0) <= 200, name);
  }
});

test('unknown names and unsupported devices do nothing and never throw', () => {
  const device = phone();
  createHaptics({ navigator: device.navigator, storage: new MemoryStorage() }).play('boom');
  assert.deepEqual(device.calls, []);
  const iphone = createHaptics({ navigator: {}, storage: new MemoryStorage() });
  assert.equal(iphone.supported, false);
  assert.doesNotThrow(() => iphone.play('tap'));
  const throwing = createHaptics({ navigator: { vibrate() { throw new Error('blocked'); } }, storage: new MemoryStorage() });
  assert.doesNotThrow(() => throwing.play('tap'));
});

test('a desktop browser with navigator.vibrate but a mouse is not offered vibration', () => {
  const device = phone();
  const desktop = createHaptics({ navigator: device.navigator, storage: new MemoryStorage(), touchFirst: () => false });
  assert.equal(desktop.supported, false);
  desktop.play('tap');
  assert.deepEqual(device.calls, []);
});

test('the off switch is a device preference that survives a reload', () => {
  const storage = new MemoryStorage();
  const device = phone();
  const first = createHaptics({ navigator: device.navigator, storage });
  assert.equal(first.enabled(), true);
  first.setEnabled(false);
  assert.equal(storage.getItem(HAPTICS_STORAGE_KEY), 'off');
  const again = createHaptics({ navigator: device.navigator, storage });
  assert.equal(again.enabled(), false);
  again.play('save');
  assert.deepEqual(device.calls, []);
  again.setEnabled(true);
  again.play('save');
  assert.equal(device.calls.length, 1);
});

test('a burst of the same pattern buzzes once, a different pattern still plays', () => {
  const device = phone();
  let now = 1000;
  const haptics = createHaptics({ navigator: device.navigator, storage: new MemoryStorage(), now: () => now });
  haptics.play('tick');
  now += 10;
  haptics.play('tick');
  haptics.play('error');
  now += 100;
  haptics.play('tick');
  assert.deepEqual(device.calls, [HAPTIC_PATTERNS.tick, HAPTIC_PATTERNS.error, HAPTIC_PATTERNS.tick]);
});
