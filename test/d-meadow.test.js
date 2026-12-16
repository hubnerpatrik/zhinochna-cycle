import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { seededRandom, brushPath, brushImage, parchmentImage } = await import('../garden/meadow/textures.js');
const { petalProfile, petalPoints, PETAL_LENGTH } = await import('../garden/meadow/petal-shape.js');
const { measureLine, headPlace, monthDistance, offsetAt, scaleAt, opacityAt, unitOf } = await import('../garden/meadow/meadow-line.js');
const { petalState } = await import('../garden/meadow/day-look.js');
const { dayFacts } = await import('../garden/meadow/meadow-words.js');

test('meadow textures are painted from a seed, so every visit looks the same', () => {
  const a = seededRandom(7);
  const b = seededRandom(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(brushPath(200, 20, { seed: 4 }), brushPath(200, 20, { seed: 4 }));
  assert.notEqual(brushPath(200, 20, { seed: 4 }), brushPath(200, 20, { seed: 5 }));
  assert.equal(parchmentImage(400, 300, 3), parchmentImage(400, 300, 3));
});

test('brushes are solid strokes with frayed ends, never streaked', () => {
  const svg = brushImage(300, 60, '#c84a32');
  assert.match(svg, /feTurbulence/);
  assert.doesNotMatch(svg, /linearGradient|stroke-dasharray/, 'no streaks or bristle lines');
});

test('a gerbera petal is narrow at the heart, widest before the middle and ends in a point', () => {
  assert.ok(petalProfile(0) < 0.3);
  assert.ok(petalProfile(0.5) > 0.85);
  assert.ok(petalProfile(1) < 0.05);
  const points = petalPoints(PETAL_LENGTH, 10);
  const tip = points.reduce((far, point) => (point[1] < far[1] ? point : far));
  assert.ok(Math.abs(tip[1] + PETAL_LENGTH) < 1, 'the tip sits at the full length');
});

test('months along the meadow line shrink and fade with distance from the focus', () => {
  const unit = unitOf(1440, 900);
  const line = measureLine(1440, 900);
  const near = headPlace(5, 5, line, unit);
  const far = headPlace(1, 5, line, unit);
  assert.equal(near.scale, 1);
  assert.equal(near.opacity, 1);
  assert.ok(far.scale < near.scale && far.opacity < near.opacity);
  assert.ok(opacityAt(40) >= 0.22, 'the oldest months never vanish');
  assert.ok(scaleAt(2) < scaleAt(1));
  assert.ok(Math.abs(offsetAt(monthDistance(2.5, unit), unit) - 2.5) < 0.01, 'distance and offset are inverses');
});

test('a petal shows only what was recorded, never a verdict', () => {
  assert.equal(petalState({ isFuture: true, bleeding: 'menstruation' }), 'future');
  assert.equal(petalState({ bleeding: 'spotting', hasRecord: true }), 'spot');
  assert.equal(petalState({ bleeding: 'menstruation', hasRecord: true }), 'bleed');
  assert.equal(petalState({ userMark: true, hasRecord: true }), 'mark');
  assert.equal(petalState({ hasRecord: true }), 'rec');
  assert.equal(petalState({}), 'empty');
});

test('the flower headline lists the recorded facts of a day', () => {
  assert.equal(dayFacts({ isFuture: true }).length, 1);
  assert.equal(dayFacts({ hasRecord: false }).length, 1);
  const facts = dayFacts({ hasRecord: true, temp: 36.55, bleeding: 'menstruation', userMark: true }, { sensation: 'wet' });
  assert.equal(facts.length, 4);
  assert.deepEqual(facts.map(fact => fact.kind), ['', 'bleed', '', 'mark']);
});
