// The petal shape is locked (Patrik, 2026-12-16): one lancet outline for every Variant D petal.
// Change it only when he asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rayPetalPath } from '../garden/ray-petal.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the ray petal outline is locked', () => {
  assert.equal(
    rayPetalPath({ length: 100, half: 10 }),
    'M0 0C-2.2 -16 -10 -36 -10 -62C-10 -82 -5 -94 -1 -100L1 -100C5 -94 10 -82 10 -62C10 -36 2.2 -16 0 0Z',
  );
});

test('every scene draws its petals with the shared outline', () => {
  for (const file of ['garden/flower-arc.js', 'garden/garden-art.js', 'garden/bloom-art.js', 'garden/petal-art.js']) {
    assert.match(read(file), /rayPetalPath/, `${file} uses the shared petal outline`);
  }
});
