import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMotionClock, EASE, DEFAULT_TEMPO, BOOST, REDUCED_TEMPO } from '../garden/motion-core.js';

// A fake frame loop: every step() advances time by `ms` and runs the queued frames.
function fakeTime() {
  let time = 0;
  let queue = [];
  return {
    now: () => time,
    frame: callback => { queue.push(callback); },
    step(ms = 16) {
      time += ms;
      const run = queue;
      queue = [];
      run.forEach(callback => callback(time));
    },
    get pending() { return queue.length; },
  };
}

test('the approved tempo is 0.5: every duration runs at half its written length', () => {
  assert.equal(DEFAULT_TEMPO, 0.5);
  const clock = createMotionClock(fakeTime());
  assert.equal(clock.tempo, 0.5);
  assert.equal(clock.duration(1750), 875);
});

test('reduced motion runs everything faster still, never slower', () => {
  const clock = createMotionClock({ ...fakeTime(), reducedMotion: true });
  assert.equal(clock.tempo, REDUCED_TEMPO);
  assert.ok(REDUCED_TEMPO < DEFAULT_TEMPO);
});

test('every easing starts at 0 and ends at 1', () => {
  for (const [name, ease] of Object.entries(EASE)) {
    assert.ok(Math.abs(ease(0)) < 1e-9, `${name}(0)`);
    assert.ok(Math.abs(ease(1) - 1) < 1e-9, `${name}(1)`);
  }
  assert.ok(EASE.back(0.8) > 1, 'back overshoots before it settles');
});

test('a tween reports eased progress each frame and resolves at the end', async () => {
  const time = fakeTime();
  const clock = createMotionClock(time);
  const seen = [];
  let done = false;
  const tween = clock.tween(200, (eased, raw) => seen.push(raw), EASE.linear).then(() => { done = true; });
  assert.deepEqual(seen, [0]);
  time.step(50);
  assert.equal(seen.at(-1), 0.5); // 200 ms at tempo 0.5 = 100 ms
  time.step(50);
  await tween;
  assert.equal(seen.at(-1), 1);
  assert.ok(done);
  assert.equal(time.pending, 0);
});

test('a click during a transition speeds the rest of it up 3.5×; the next one starts at normal speed', async () => {
  const time = fakeTime();
  const clock = createMotionClock(time);
  const seen = [];
  clock.begin();
  clock.boost(); // no effect without a running transition? it is running: begin() marks it busy
  assert.equal(BOOST, 3.5);
  const tween = clock.tween(400, (eased, raw) => seen.push(raw), EASE.linear); // 200 ms
  time.step(20);
  assert.equal(seen.at(-1), 0.35); // 20 ms × 3.5 = 70 ms of 200
  time.step(200);
  await tween;
  clock.end();
  assert.equal(clock.busy, false);
  clock.boost(); // idle: ignored
  const next = [];
  clock.tween(400, (eased, raw) => next.push(raw), EASE.linear);
  time.step(20);
  assert.equal(next.at(-1), 0.1);
});

test('a click while nothing moves does not speed up the next transition', () => {
  const time = fakeTime();
  const clock = createMotionClock(time);
  clock.boost();
  const seen = [];
  clock.begin();
  clock.tween(400, (eased, raw) => seen.push(raw), EASE.linear);
  time.step(20);
  assert.equal(seen.at(-1), 0.1);
});

test('watchClicks boosts on pointerdown during a transition and can be removed', () => {
  const time = fakeTime();
  const clock = createMotionClock(time);
  const listeners = {};
  const target = {
    addEventListener: (type, fn, capture) => { listeners[type] = { fn, capture }; },
    removeEventListener: (type, fn) => { if (listeners[type]?.fn === fn) delete listeners[type]; },
  };
  const stop = clock.watchClicks(target);
  assert.equal(listeners.pointerdown.capture, true);
  clock.begin();
  listeners.pointerdown.fn();
  assert.equal(clock.speed, BOOST);
  stop();
  assert.equal(listeners.pointerdown, undefined);
});

test('CSS uses the same tempo, so CSS transitions keep the pace of the JS timeline', () => {
  const css = readFileSync(new URL('../styles/d-motion.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`--d-tempo: ${DEFAULT_TEMPO};`));
  assert.match(css, new RegExp(`prefers-reduced-motion: reduce\\)[^}]*--d-tempo: ${REDUCED_TEMPO};`));
});

test('a frame stamped before the tween began never reports negative progress', () => {
  // requestAnimationFrame passes the frame's start time, which may precede now() at the call.
  const queue = [];
  const clock = createMotionClock({ now: () => 100, frame: callback => queue.push(callback) });
  const seen = [];
  clock.tween(200, (eased, raw) => seen.push(raw), EASE.out5);
  queue.shift()(90);
  assert.ok(seen.every(raw => raw >= 0), `progress ${seen.join(', ')}`);
});
