// The petal shape is the frozen v3 gerbera petal (Patrik, 2026-12-16 "finalizuj"): one notched
// ray-petal outline for every Variant D petal. Change it only when he asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rayPetalPath, petalPoints, petalProfile } from '../garden/ray-petal.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const numbers = path => path.match(/-?\d+(\.\d+)?/g).map(Number);

test('the profile is narrow at the base, widest past the middle and closed at the tip', () => {
  assert.ok(petalProfile(0) > 0 && petalProfile(0) < 0.2);
  assert.equal(petalProfile(0.56), 1);
  assert.ok(petalProfile(0.3) < 1 && petalProfile(0.8) < 1);
  assert.ok(petalProfile(1) < 1e-6);
});

test('a straight petal is symmetric, as long and as wide as asked, with a notch in its tip', () => {
  const points = petalPoints(100, 10);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  assert.ok(Math.abs(Math.max(...xs) - 10) < 1e-3 && Math.abs(Math.min(...xs) + 10) < 1e-3);
  assert.ok(Math.min(...ys) < -99 && Math.min(...ys) >= -100);
  const notch = points[(points.length - 1) / 2];
  assert.ok(Math.abs(notch[0]) < 1e-9, 'the notch sits on the middle line');
  assert.ok(notch[1] > Math.min(...ys) + 3, 'the notch dips below the two tip lobes');
});

test('the outline is locked', () => {
  const path = rayPetalPath({ length: 100, half: 10 });
  assert.match(path, /^M1 0C.*Z$/);
  assert.match(path, / 0\.8 -95\.8 0 -95\.8C/, 'the notch point');
  assert.equal(numbers(path).length, 176);
});

test('the axis, start, cross and bend options move and curl the same outline', () => {
  const up = numbers(rayPetalPath({ length: 50, half: 6, start: 20, cross: 3 }));
  const right = numbers(rayPetalPath({ length: 50, half: 6, start: 20, cross: 3, axis: 'right' }));
  for (let index = 0; index < up.length; index += 2) {
    assert.ok(Math.abs(right[index] - -up[index + 1]) < 0.11);
    assert.ok(Math.abs(right[index + 1] - up[index]) < 0.11);
  }
  const bent = petalPoints(100, 10, 0.8);
  assert.ok(bent[(bent.length - 1) / 2][0] > 20, 'a bent petal curls its tip sideways');
});

test('every scene draws its petals with the shared outline', () => {
  for (const file of ['garden/flower-arc.js', 'garden/garden-art.js', 'garden/flower-heart.js', 'garden/petal-art.js']) {
    assert.match(read(file), /rayPetalPath/, `${file} uses the shared petal outline`);
  }
});

test('the Flower scene petals are the shared outline, with no hand-drawn petal left', async () => {
  const { petalPath, ARC } = await import('../garden/flower-arc.js');
  assert.equal(petalPath(), rayPetalPath({ length: ARC.length, half: ARC.width * 0.62 }));
  for (const file of ['garden/flower-arc.js', 'garden/flower-markup.js', 'garden/garden-art.js', 'garden/flower-heart.js', 'garden/petal-art.js']) {
    assert.doesNotMatch(read(file), /Q\$\{|Q-?\d|-w \* 0\.64|L0 \$\{-l \+ 15\}/, `${file} draws no petal of its own`);
  }
});
