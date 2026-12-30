import test from 'node:test';
import assert from 'node:assert/strict';
import { focusHeadCentre, geomAt, headBox, lineLayout } from '../garden/spring/garden-line.js';
import { compassTarget } from '../garden/spring/spring-backdrop.js';

// The garden's backdrop ring is the reticle around the focused flower: whatever the screen
// shape, its centre must sit on the centre of the focused head (Patrik 2026-12-30: "not centred").
const SCREENS = [
  { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 },
  { width: 2560, height: 1080 }, { width: 1024, height: 1366 }, { width: 390, height: 844 },
  { width: 320, height: 640 }, { width: 640, height: 360 },
].map(s => ({ ...s, compact: s.width <= 640 }));

test('focusHeadCentre is the centre of the focused head box', () => {
  for (const vp of SCREENS) {
    const box = headBox(geomAt(0, lineLayout(vp), vp), vp, false, 1);
    const c = focusHeadCentre(vp);
    assert.ok(Math.abs(c.x - (box.left + box.width / 2)) < 1e-9);
    assert.ok(Math.abs(c.y - (box.top + box.height / 2)) < 1e-9);
  }
});

test('garden ring is centred on the focused flower on every screen shape', () => {
  for (const vp of SCREENS) {
    const ring = compassTarget('garden', vp)[0];
    const c = focusHeadCentre(vp);
    // The box is scaled and rotated about its centre, so its centre is x + base/2, y + base/2.
    assert.ok(Math.abs(ring.x + ring.base / 2 - c.x) < 0.5, `${vp.width}x${vp.height} x`);
    assert.ok(Math.abs(ring.y + ring.base / 2 - c.y) < 0.5, `${vp.width}x${vp.height} y`);
    assert.equal(ring.opacity, 1);
  }
});

test('other scenes keep their own ring poses', () => {
  const vp = SCREENS[0];
  const ring = compassTarget('title', vp)[0];
  assert.ok(Math.abs(ring.x + ring.base / 2 - 0.74 * vp.width) < 0.5);
  assert.equal(ring.opacity, 0);
});
