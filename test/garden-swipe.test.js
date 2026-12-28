import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySwipe, inEdgeZone, scrubSteps, sheetDragVerdict } from '../garden/spring/swipe.js';

test('a long horizontal swipe steps in the finger direction', () => {
  assert.equal(classifySwipe({ dx: -80, dy: 6, dt: 400 }), -1);
  assert.equal(classifySwipe({ dx: 90, dy: -10, dt: 500 }), 1);
});

test('a short slow move is not a swipe, a short quick flick is', () => {
  assert.equal(classifySwipe({ dx: 30, dy: 0, dt: 400 }), 0);
  assert.equal(classifySwipe({ dx: 30, dy: 0, dt: 50 }), 1);
});

test('a mostly vertical move stays the page scroll', () => {
  assert.equal(classifySwipe({ dx: 70, dy: 80, dt: 200 }), 0);
  assert.equal(classifySwipe({ dx: 4, dy: 0, dt: 10 }), 0);
});

test('touches at the screen edges are left to the system back gesture', () => {
  assert.equal(inEdgeZone(10, 390), true);
  assert.equal(inEdgeZone(380, 390), true);
  assert.equal(inEdgeZone(195, 390), false);
});

test('a scrub earns one step per stepPx of travel, in both directions', () => {
  assert.equal(scrubSteps(25, 0, 30), 0);
  assert.equal(scrubSteps(65, 0, 30), 2);
  assert.equal(scrubSteps(65, 2, 30), 0);
  assert.equal(scrubSteps(-35, 0, 30), -1);
  assert.equal(scrubSteps(10, 2, 30), -2);
});

test('a sheet pulled far enough or flung down closes, a small pull springs back', () => {
  assert.equal(sheetDragVerdict({ dy: 200, dt: 600, height: 400 }), 'close');
  assert.equal(sheetDragVerdict({ dy: 60, dt: 80, height: 400 }), 'close');
  assert.equal(sheetDragVerdict({ dy: 60, dt: 600, height: 400 }), 'stay');
  assert.equal(sheetDragVerdict({ dy: -40, dt: 50, height: 400 }), 'stay');
});
