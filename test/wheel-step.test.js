import test from 'node:test';
import assert from 'node:assert/strict';
import { createWheelStepper } from '../ui/wheel-step.js';

test('one mouse-wheel notch is one value, however large its delta', () => {
  const step = createWheelStepper();
  assert.equal(step(100), 1);
  assert.equal(step(240), 1, 'a fast notch still moves one value');
  assert.equal(step(-120), -1);
  assert.equal(step(3, 1), 1, 'line-mode notch');
  assert.equal(step(-1, 2), -1, 'page-mode notch');
  assert.equal(step(0), 0);
});

test('trackpad deltas add up to one step and a reversal starts afresh', () => {
  const step = createWheelStepper({ threshold: 50 });
  assert.deepEqual([20, 20, 20].map(d => step(d)), [0, 0, 1]);
  assert.deepEqual([20, -20, -20, -20].map(d => step(d)), [0, 0, 0, -1]);
});
