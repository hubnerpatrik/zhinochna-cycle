import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelBox, wheelTurn, WHEEL_POINTS_AT } from '../garden/spring/day-wheel-model.js';

test('wheelBox fills the empty left side of the day page on a wide desktop', () => {
  const box = wheelBox(1920, 1080, false);
  assert.ok(box, 'shown at 1920 × 1080');
  assert.ok(box.size >= 520, `size ${box.size} should use the free space`);
  // Clear of the specimen card and its tag, which start left of the day sheet.
  assert.ok(box.cx + box.size / 2 <= 800, `right edge ${box.cx + box.size / 2} must stay left of the specimen`);
  assert.ok(box.cx - box.size / 2 >= 40, 'clear of the vertical page caption on the left edge');
  assert.ok(box.cy - box.size / 2 >= 110, 'below the HUD bar');
  assert.ok(box.cy + box.size / 2 <= 1080 - 40, 'above the bottom edge and its caption');
});

test('wheelBox shrinks on a 1440 desktop and hides where it would be too small', () => {
  const box = wheelBox(1440, 900, false);
  assert.ok(box && box.size >= 220 && box.size < 300, `1440: got ${box && box.size}`);
  assert.equal(wheelBox(1280, 800, false), null);
  assert.equal(wheelBox(390, 844, true), null, 'never on phones');
});

test('wheelTurn points the open day at the specimen card', () => {
  assert.equal(WHEEL_POINTS_AT, 90);
  // Day 1 sits at the top (0°); turned a quarter right it points at the card.
  assert.equal(wheelTurn(0, 31, null), 90);
  // Day 2 is drawn at −360/31°, so the flower turns further.
  assert.ok(Math.abs(wheelTurn(1, 31, null) - (90 + 360 / 31)) < 1e-9);
});

test('wheelTurn takes the short way round from the previous turn', () => {
  const last = wheelTurn(30, 31, null); // 90 + 30·360/31 ≈ 438.4
  const first = wheelTurn(0, 31, last);
  assert.ok(Math.abs(first - last - 360 / 31) < 1e-9, `${last} → ${first} should step one petal forward`);
  const back = wheelTurn(30, 31, first);
  assert.ok(Math.abs(back - last) < 1e-9);
});
