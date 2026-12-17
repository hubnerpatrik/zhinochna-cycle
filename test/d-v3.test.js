import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const geometry = await import('../garden/v3/geometry.js');
const { sampleFrames, poseTransform } = await import('../garden/v3/motion.js');
const { petalState } = await import('../garden/v3/petal-look.js');
const { seededRandom, brushPath, brushImage, parchmentImage } = await import('../garden/v3/textures.js');
const { dayFacts } = await import('../garden/v3/words.js');

const W = 1440;
const H = 900;

test('the v3 petal is a closed lancet: base at the heart, tip at its full length', () => {
  const points = geometry.petalPoints(geometry.PETAL_LENGTH, geometry.PETAL_WIDTH);
  const tip = points.reduce((far, point) => (point[1] < far[1] ? point : far));
  assert.ok(Math.abs(tip[1] + geometry.PETAL_LENGTH) < 1.5, 'the tip lobes reach the full length');
  const notch = points[Math.floor(points.length / 2)];
  assert.ok(notch[1] > tip[1], 'the notch sits below the tip lobes');
  assert.ok(geometry.petalProfile(0) < 0.2 && geometry.petalProfile(0.5) > 0.9 && geometry.petalProfile(1) < 0.05);
  const path = geometry.petalPath(78, 16);
  assert.match(path, /^M[-\d.]+,[-\d.]+C/);
  assert.match(path, /Z$/);
  assert.notEqual(geometry.petalPath(78, 16, 0.6), path, 'a bend curls the petal');
});

test('the garden is one diagonal rod rising to the right, extended straight for older months', () => {
  const start = geometry.rodPoint(0, W, H);
  const end = geometry.rodPoint(1, W, H);
  assert.ok(end[0] > start[0] && end[1] < start[1], 'it rises from bottom left to top right');
  const older = geometry.rodPoint(-0.5, W, H);
  assert.ok(older[0] < start[0] && older[1] > start[1], 'older months continue down to the left');
  const normal = geometry.rodNormal(0.5, W, H);
  assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-9);
});

test('months take the v3 slots: the current month largest, older ones smaller, the next month a bud', () => {
  const current = geometry.slotOf(0);
  assert.equal(current.t, 0.765);
  assert.equal(current.rad, 98);
  assert.equal(geometry.slotOf(-1).t, 0.885, 'the bud follows the current month');
  for (let d = 1; d < 10; d += 1) assert.ok(geometry.slotOf(d).rad <= geometry.slotOf(d - 1).rad, `month ${d} back is not larger`);
  assert.ok(geometry.slotOf(9).t < 0, 'months older than the v3 seven continue on the extension');
});

test('the heads stand apart as generously as in v3: neighbours never touch', () => {
  const unit = geometry.unitOf(W, H);
  const heads = Array.from({ length: 10 }, (_, d) => geometry.gardenPose(geometry.slotOf(d), W, H));
  for (let d = 1; d < heads.length; d += 1) {
    const a = heads[d - 1];
    const b = heads[d];
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    const radii = (geometry.slotOf(d - 1).rad + geometry.slotOf(d).rad) * unit;
    assert.ok(gap > radii, `months ${d - 1} and ${d}: ${gap.toFixed(0)} px apart, radii ${radii.toFixed(0)} px`);
  }
});

test('scrolling pans along the line and stops at both ends', () => {
  assert.equal(geometry.panLimit(7), 3, 'seven months: the oldest may come to the middle');
  assert.equal(geometry.panLimit(2), 0, 'a short map never scrolls');
  assert.equal(geometry.clampPan(-2, 7), 0);
  assert.equal(geometry.clampPan(9, 7), 3);
  assert.deepEqual(geometry.panShift(0, W, H), { x: 0, y: 0 });
  const back = geometry.panShift(1, W, H);
  assert.ok(back.x > 0 && back.y < 0, 'going back in time moves the line up and to the right');
  assert.ok(geometry.wheelPan(120) > 0 && geometry.wheelPan(-120) < 0, 'wheel down goes back in time');
});

test('the scenes stand where v3 put them', () => {
  assert.deepEqual(geometry.flowerPose(W, H), { x: 0.035 * W, y: 0.985 * H, rot: 0, s: (0.9 * H) / 100 });
  const day = geometry.dayPose(W, H);
  assert.equal(day.dir, -94);
  assert.equal(day.L, 0.8 * H);
  assert.deepEqual(geometry.loginPose(W, H), { x: 0.27 * W, y: 0.5 * H, rot: -4, s: (0.36 * H) / 100 });
  const middle = geometry.arcPoint({ x: 0, y: 500 }, { x: 1000, y: 400 }, 80, 0.5);
  assert.ok(middle.y < 400, 'a flight lifts above both ends');
  assert.equal(geometry.nearestTurn(350, 0), 360);
});

test('a flower turns so the chosen day points up and to the right, toward the headline', () => {
  assert.equal(geometry.selectedTurn(0, 31, 0), 40);
  const turn = geometry.selectedTurn(15, 31, 40);
  assert.ok(Math.abs(turn - (40 - 15 * (360 / 31))) < 1e-9 || Math.abs(turn - (400 - 15 * (360 / 31))) < 1e-9);
  assert.equal(geometry.wrappedDistance(1, 30, 31), 2);
});

test('motion is sampled into compositor keyframes: transform and opacity only', () => {
  const frames = sampleFrames(4, p => ({ transform: poseTransform({ x: p * 10, y: 0, rot: 0, s: 1 }), opacity: p }));
  assert.equal(frames.length, 5);
  assert.equal(frames[0].offset, 0);
  assert.equal(frames.at(-1).offset, 1);
  assert.equal(frames.at(-1).opacity, 1);
  assert.match(frames.at(-1).transform, /^translate\(10\.00px, 0\.00px\) rotate\(0\.000deg\) scale\(1\.0000\)$/);
  for (const frame of frames) assert.deepEqual(Object.keys(frame).sort(), ['offset', 'opacity', 'transform']);
});

test('a petal shows only what was recorded, never a verdict', () => {
  assert.equal(petalState({ isFuture: true, bleeding: 'menstruation' }), 'future');
  assert.equal(petalState({ bleeding: 'spotting', hasRecord: true }), 'spot');
  assert.equal(petalState({ bleeding: 'menstruation', hasRecord: true }), 'bleed');
  assert.equal(petalState({ userMark: true, hasRecord: true }), 'mark');
  assert.equal(petalState({ hasRecord: true }), 'rec');
  assert.equal(petalState({}), 'empty');
});

test('textures are painted from a seed, so every visit looks the same', () => {
  const a = seededRandom(7);
  const b = seededRandom(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(brushPath(200, 20, { seed: 4 }), brushPath(200, 20, { seed: 4 }));
  assert.equal(parchmentImage(400, 300, 3), parchmentImage(400, 300, 3));
  assert.doesNotMatch(brushImage(300, 60, '#2a2326'), /linearGradient|stroke-dasharray/, 'solid strokes, never streaked');
});

test('the flower headline lists the recorded facts of a day', () => {
  assert.equal(dayFacts({ isFuture: true }).length, 1);
  assert.equal(dayFacts({ hasRecord: false }).length, 1);
  const facts = dayFacts({ hasRecord: true, temp: 36.55, bleeding: 'menstruation', userMark: true }, { sensation: 'wet' });
  assert.deepEqual(facts.map(fact => fact.kind), ['', 'bleed', '', 'mark']);
});

test('the v3 stage replaces the meadow and animates only transform and opacity', () => {
  for (const path of ['garden/meadow/meadow-stage.js', 'garden/meadow/gerbera.js', 'styles/d-meadow.css']) {
    assert.equal(existsSync(new URL(`../${path}`, import.meta.url)), false, `${path} is gone`);
  }
  const stage = read('garden/v3/stage.js');
  const motion = read('garden/v3/motion.js');
  assert.match(read('garden/scenes.js'), /createV3Stage/);
  assert.match(motion, /\.animate\(/, 'scene moves run as compositor animations');
  assert.doesNotMatch(motion + stage, /setAttribute\('transform'/, 'no per-frame SVG transforms');
  const css = read('styles/d-v3.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, property] of css.matchAll(/transition(?:-property)?:\s*([a-z-]+)/g)) {
    assert.ok(['transform', 'opacity', 'visibility', 'none', 'color', 'background-color', 'fill', 'stroke'].includes(property), `transition of ${property}`);
  }
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('showing the scene already on its way does not hurry it; a new destination does', () => {
  const stage = read('garden/v3/stage.js');
  const run = stage.slice(stage.indexOf('async function run()'), stage.indexOf('async function run()') + 400);
  assert.doesNotMatch(run, /if \(running\) \{ motion\.boost\(\); return; \}/, 'a repeated render must not boost');
  assert.match(run, /if \(running\) \{ if \(!sameScene\(wanted, heading\)\) motion\.boost\(\); return; \}/);
});

test('the focused garden head stands in a halo dial: two thin rings and a tick scale, no day tracker', async () => {
  const { dialMarkup } = await import('../garden/v3/focus-dial.js');
  const pose = geometry.gardenPose(geometry.slotOf(0), W, H);
  const svg = dialMarkup(pose, geometry.unitOf(W, H));
  assert.equal((svg.match(/class="v3-dial"/g) || []).length, 2, 'two thin halo rings around the head');
  assert.equal((svg.match(/M/g) || []).length, 60, 'a tick every 6 degrees');
  assert.doesNotMatch(svg, /style=|<text|v3-mark/, 'decoration only: no inline styles, no day marks or labels');
  assert.doesNotMatch(read('garden/v3/stage.js'), /dayRuler|rulerMarkup|v3-ruler/, 'the day tracker is gone');
});

test('the garden wheel moves exactly one month per gesture', async () => {
  const { createMonthGate } = await import('../garden/v3/focus-dial.js');
  const gate = createMonthGate();
  assert.equal(gate(100, 0), 1, 'one mouse notch down: one month back');
  assert.equal(gate(100, 40), 0, 'a fast spin keeps moving only that one month');
  assert.equal(gate(100, 400), 1, 'a new notch after a pause: the next month');
  assert.equal(gate(-100, 800), -1, 'up: forward in time');
  const pad = createMonthGate();
  let moved = 0;
  for (let ms = 2000; ms < 3200; ms += 16) moved += Math.abs(pad(12, ms));
  assert.equal(moved, 1, 'a whole trackpad fling, momentum included, is one month');
  const stage = read('garden/v3/stage.js');
  assert.match(stage, /setPan\(Math\.round\(pan\) \+ /, 'the wheel lands on whole months');
});

test('the chosen petal is painted over with a ragged brush swathe from the heart outward, as in the Flower design', async () => {
  const { brushMarkup } = await import('../garden/v3/gerbera.js');
  const svg = brushMarkup(31);
  assert.equal((svg.match(/class="v3-brush"/g) || []).length, 31, 'one brush per day');
  assert.match(svg, /data-index="30" transform="rotate\(348\.387\)"/, 'each brush turns with its petal');
  assert.doesNotMatch(svg, /style=/, 'no inline styles');
  const ys = [...svg.split('<path')[1].matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map(m => Number(m[1]));
  assert.ok(Math.min(...ys) < -(geometry.HEART + geometry.PETAL_LENGTH), 'the swathe runs out past the petal tip');
  const css = read('styles/d-v3.css');
  assert.doesNotMatch(css + read('garden/v3/gerbera.js'), /v3-halo\b/, 'the petal halo is replaced by the brush');
  const brushRules = css.split('\n').filter(line => line.includes('.v3-bru')).join('\n');
  assert.match(brushRules, /is-sel/, 'the chosen day keeps its brush');
  assert.match(brushRules, /is-hov/, 'a hovered day gets a lighter brush');
  assert.doesNotMatch(brushRules.replace(/transition:[^;]*;/g, ''), /\b(width|height|left|top|fill-opacity)\s*:/, 'the brush moves by transform and opacity only');
});
