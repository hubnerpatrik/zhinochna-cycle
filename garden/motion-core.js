// garden/motion-core.js — the clock every Variant D scene transition runs on.
// ─────────────────────────────────────────────
// v3 motion (frozen by Patrik, 2026-12-16): transitions are written at their full length and run
// at `tempo` (0.5 = his approved pace). A click or tap while a transition runs speeds up the rest
// of it 3.5× instead of being ignored or cutting it short, so nobody waits for an animation.
// Reduced motion runs everything faster still. Frames only report progress: callers move
// transform and opacity, never layout. Time and frames are injected so tests run without a DOM.

export const DEFAULT_TEMPO = 0.5;
export const REDUCED_TEMPO = 0.3;
export const BOOST = 3.5;

/** Easing curves of the v3 prototype; each maps 0→0 and 1→1. */
export const EASE = Object.freeze({
  linear: t => t,
  inOut: t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  camera: t => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  sine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  out: t => 1 - (1 - t) ** 4,
  out5: t => 1 - (1 - t) ** 5,
  in: t => t ** 3,
  back: t => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2,
});

const defaultReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * A motion clock. `begin()` / `end()` bracket one scene transition; `tween()` runs one stretch of
 * it; `boost()` (or `watchClicks()`) speeds up whatever is left of the running transition.
 */
export function createMotionClock({
  now = () => globalThis.performance.now(),
  frame = callback => globalThis.requestAnimationFrame(callback),
  reducedMotion = defaultReducedMotion(),
} = {}) {
  const tempo = reducedMotion ? REDUCED_TEMPO : DEFAULT_TEMPO;
  let busy = false;
  let speed = 1;

  const duration = ms => ms * tempo;

  /** Runs `onFrame(eased, raw)` from 0 to 1 over `ms` (written length); resolves at 1. */
  function tween(ms, onFrame, ease = EASE.inOut) {
    return new Promise(resolve => {
      const length = Math.max(1, duration(ms));
      let elapsed = 0;
      let last = now();
      onFrame(ease(0), 0);
      const tick = time => {
        elapsed += Math.max(0, time - last) * speed;
        last = Math.max(last, time);
        const raw = Math.min(1, elapsed / length);
        onFrame(ease(raw), raw);
        if (raw < 1) frame(tick);
        else resolve();
      };
      frame(tick);
    });
  }

  const wait = ms => tween(ms, () => {}, EASE.linear);
  const begin = () => { busy = true; speed = 1; };
  const end = () => { busy = false; speed = 1; };
  const boost = () => { if (busy) speed = BOOST; };

  /** Boosts on any press during a transition (capture phase, before scene handlers). */
  function watchClicks(target = globalThis) {
    target.addEventListener('pointerdown', boost, true);
    return () => target.removeEventListener('pointerdown', boost, true);
  }

  return {
    tempo,
    duration,
    tween,
    wait,
    begin,
    end,
    boost,
    watchClicks,
    get busy() { return busy; },
    get speed() { return speed; },
  };
}
