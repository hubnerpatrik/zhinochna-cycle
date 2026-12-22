import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNDERLINE_SHAPES, underlineShape, underlineState } from '../garden/spring/underline.js';

const numbers = d => (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
const points = d => {
  const n = numbers(d);
  const out = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  return out;
};

test('underline: the swathe is a closed, pre-baked path inside its 400 × 60 box', () => {
  assert.ok(UNDERLINE_SHAPES.length >= 3, 'a few shapes so neighbouring rows do not repeat');
  for (const shape of UNDERLINE_SHAPES) {
    for (const d of [shape.body, shape.streaks, ...shape.spatter, ...shape.spatterExtra]) {
      assert.match(d, /^M /);
      assert.match(d.trim(), /Z$/);
      for (const [x, y] of points(d)) {
        assert.ok(x >= 0 && x <= 400, `x ${x} inside the box`);
        assert.ok(y >= 0 && y <= 60, `y ${y} inside the box`);
      }
    }
    const xs = points(shape.body).map(([x]) => x);
    assert.ok(Math.max(...xs) > 380, 'the frayed tail runs out near the right end');
    assert.ok(Math.min(...xs) < 16, 'the frayed head starts near the left end');
    assert.ok(shape.spatter.length >= 3, 'a few spatter drops at the ends');
  }
});

test('underline: shapes are deterministic per seed and differ between seeds', () => {
  assert.deepEqual(underlineShape(2), underlineShape(2));
  assert.equal(underlineShape(UNDERLINE_SHAPES.length + 1), underlineShape(1), 'seeds wrap around the baked set');
  assert.notEqual(UNDERLINE_SHAPES[0].body, UNDERLINE_SHAPES[1].body);
});

test('underline: the strip (variant B) has frayed ends inside the box', () => {
  for (const { strip } of UNDERLINE_SHAPES) {
    assert.match(strip, /^M [\s\S]*Z$/);
    const pairs = points(strip);
    assert.ok(pairs.length >= 8);
    for (const [x, y] of pairs) {
      assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, `${x}% ${y}% inside`);
    }
  }
});

test('underline: chosen or focused is "on", a pointer over it is "hover", otherwise "off"', () => {
  assert.equal(underlineState({}), 'off');
  assert.equal(underlineState({ hovered: true }), 'hover');
  assert.equal(underlineState({ focused: true }), 'on');
  assert.equal(underlineState({ selected: true, hovered: true }), 'on');
});

test('underline: motion only animates transform and opacity', () => {
  const css = readFileSync(new URL('../styles/spring/underline.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const transitions = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;]+);/g)].map(m => m[1]);
  assert.ok(transitions.length > 0);
  for (const value of transitions) {
    if (/^none$/.test(value.trim())) continue;
    for (const part of value.split(',')) {
      const prop = part.trim().split(/\s+/)[0];
      assert.ok(['transform', 'opacity'].includes(prop), `transition on "${prop}" (${value})`);
    }
  }
  assert.doesNotMatch(css, /clip-path\s*:[^;]*;[^}]*transition/, 'no animated clip-path');
  const index = readFileSync(new URL('../styles/spring/index.css', import.meta.url), 'utf8');
  assert.match(index, /underline\.css/);
});
