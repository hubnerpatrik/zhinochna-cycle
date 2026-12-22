import test from 'node:test';
import assert from 'node:assert/strict';
import { lineLayout, geomAt, pick, dimPoint, headBox, headOpacity, helixPath, monthSeed, stalkShape } from '../garden/spring/garden-line.js';

const vp = { width: 1440, height: 900, compact: false };

test('desktop layout matches the 1440x900 design numbers', () => {
  const L = lineLayout(vp);
  assert.equal(Math.round(L.anchor.x), 490);
  assert.equal(Math.round(L.anchor.y), 639);
  assert.equal(Math.round(L.base), 459);
  assert.ok(Math.abs(L.angleDeg - 23.1) < 0.1);
});

test('pick continues by the last step past the table end', () => {
  assert.equal(pick([0, 1, 3], 1), 1);
  assert.equal(pick([0, 1, 3], 4), 7);
  assert.equal(pick([5], 3), 5);
});

test('geomAt puts nodes on the strand and clamps the size factor', () => {
  const L = lineLayout(vp);
  const g = geomAt(3, L, vp);
  assert.ok(Math.abs(g.node.y - (L.anchor.y - (g.node.x - L.anchor.x) * L.slope)) < 1e-9);
  assert.equal(geomAt(20, L, vp).k, 0.16);
  assert.ok(geomAt(0, L, vp).stemH > 0);
});

test('dimPoint is the identity when not dimmed and shifts left when dimmed', () => {
  const p = { x: 300, y: 300 };
  assert.deepEqual(dimPoint(p, vp, false), p);
  assert.ok(dimPoint(p, vp, true).x < p.x);
});

test('headBox is centred on the head and enlarged for buds', () => {
  const L = lineLayout(vp);
  const g = geomAt(0, L, vp);
  const box = headBox(g, vp, false, 1);
  assert.ok(Math.abs(box.left + box.width / 2 - (g.node.x + g.lean)) < 1e-9);
  assert.ok(Math.abs(headBox(g, vp, false, 1, 0, true).width - g.size * 1.6) < 1e-9);
});

test('helix and stalk helpers produce well-formed paths', () => {
  assert.match(helixPath(0, 100, 50, 10), /^M 0\.0 0( C [-\d. ,]+)+$/);
  assert.equal(monthSeed('2026-12'), 2026 * 12 + 12);
  const L = lineLayout(vp);
  const s = stalkShape(geomAt(1, L, vp), 5);
  assert.equal(s.leaves.length, 2);
  assert.equal(s.tearAt, 0.58);
});

test('headOpacity hides the new-map plus behind an open flower and keeps maps faint', () => {
  assert.equal(headOpacity(0, { dimmed: false, isAdd: false }), 1);
  assert.equal(headOpacity(0, { dimmed: false, isAdd: true }), 1);
  assert.ok(headOpacity(2, { dimmed: false, isAdd: false }) < 1);
  assert.equal(headOpacity(0, { dimmed: true, isAdd: true }), 0);
  assert.equal(headOpacity(1, { dimmed: true, isAdd: true }), 0);
  assert.equal(headOpacity(0, { dimmed: true, isAdd: false }), 0.2);
});
