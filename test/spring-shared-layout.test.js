import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedLayout } from '../garden/spring/shared-layout.js';

const fakeLayer = () => ({ style: {}, isConnected: true });

test('owns: a layer keeps the flower until another scene claims it', () => {
  const layout = createSharedLayout();
  const title = fakeLayer();
  const head = fakeLayer();
  layout.register('flower-map-a', title);
  assert.equal(layout.owns('flower-map-a', title), true);
  layout.morph('flower-map-a', head);
  assert.equal(layout.owns('flower-map-a', title), false);
  assert.equal(layout.owns('flower-map-a', head), true);
  assert.equal(title.style.visibility, 'hidden');
});

test('owns: an unclaimed flower (empty garden) stays with its layer until released', () => {
  const layout = createSharedLayout();
  const title = fakeLayer();
  layout.register('flower-map-null', title);
  assert.equal(layout.owns('flower-map-null', title), true);
  layout.release('flower-map-null', title);
  assert.equal(layout.owns('flower-map-null', title), false);
});
