// garden/v3/motion.js — scene moves as compositor animations on the v3 clock.
// ─────────────────────────────────────────────
// Every move of the v3 prototype is a function of eased progress. Here it is sampled once
// into Web Animations keyframes of transform and opacity only, so the browser runs it on the
// compositor: no style or layout work per frame. Durations are written at their prototype
// length and run at the clock's tempo (0.5); a click during a transition speeds up the rest
// of it 3.5× (motion-core.js), and so do the animations still running.

import { BOOST } from '../motion-core.js';

const FRAME_MS = 16;

/** CSS transform of a pose { x, y, rot, s } (translate, then turn, then scale). */
export const poseTransform = ({ x, y, rot = 0, s = 1 }) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${s.toFixed(4)})`;

/** `count` + 1 keyframes of `frame(p)` at even raw progress p from 0 to 1. */
export function sampleFrames(count, frame) {
  const frames = [];
  for (let i = 0; i <= count; i += 1) {
    const p = i / count;
    frames.push({ ...frame(p), offset: p });
  }
  return frames;
}

/**
 * Plays sampled moves on the clock. `move(element, ms, frame, ease)` samples
 * `frame(eased, raw)` → { transform?, opacity? } and resolves when it ends; the last frame
 * holds until `release(element)`.
 */
export function createMotion(clock) {
  const live = new Set();

  function play(element, frames, ms, { delay = 0 } = {}) {
    if (!element?.animate) return Promise.resolve();
    const animation = element.animate(frames, { duration: Math.max(1, clock.duration(ms)), delay: clock.duration(delay), easing: 'linear', fill: 'both' });
    if (clock.speed !== 1) animation.updatePlaybackRate(clock.speed);
    live.add(animation);
    const done = () => live.delete(animation);
    return animation.finished.then(done, done);
  }

  function move(element, ms, frame, ease = p => p, options = {}) {
    const count = Math.min(120, Math.max(8, Math.ceil(clock.duration(ms) / FRAME_MS)));
    return play(element, sampleFrames(count, p => frame(ease(p), p)), ms, options);
  }

  /** Drops every held animation of `elements`, so their style sheet rules show again. */
  function release(...elements) {
    for (const element of elements) for (const animation of element?.getAnimations?.() ?? []) {
      if (animation.constructor?.name === 'CSSAnimation' || animation.constructor?.name === 'CSSTransition') continue;
      animation.cancel();
    }
  }

  function boost() {
    if (!clock.busy) return;
    clock.boost();
    for (const animation of live) animation.updatePlaybackRate(BOOST);
  }

  return { play, move, release, boost };
}
