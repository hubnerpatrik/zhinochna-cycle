// garden/spring/motion.js — one motion vocabulary for the whole canvas, on the Web Animations API.
// ─────────────────────────────────────────────
// The prototype used motion/react springs; here each spring is sampled once into a CSS
// linear() easing (60 samples over its settle time), with a cubic-bezier fallback.
//   snap   – selection / cursor moves: quick with a small overshoot
//   drift  – large scene moves (garden line, recede): no overshoot
//   pluck  – the shared flower element, stem release: soft
// Every move is retargetable: a new animateTo() commits where the running one is and
// starts from there. Under prefers-reduced-motion moves become ≤ 150 ms opacity fades.
// Durations are milliseconds everywhere in this module.

const SAMPLES = 60;

function supportsLinearEasing() {
  try { return Boolean(globalThis.CSS?.supports?.('animation-timing-function', 'linear(0, 0.5, 1)')); } catch { return false; }
}

/** Samples a damped spring from 0 to 1 into { easing, duration } (ms). */
export function springTransition(stiffness, damping, mass = 1, fallback = 'cubic-bezier(.16,1,.3,1)') {
  const dt = 1 / 1000;
  let x = 0;
  let v = 0;
  let t = 0;
  let calm = 0;
  const trace = [0];
  // Integrate until it has stayed within 0.1 % of rest for 20 ms (cap 3 s).
  while (t < 3 && calm < 0.02) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    trace.push(x);
    calm = Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.05 ? calm + dt : 0;
  }
  const duration = Math.round(t * 1000);
  if (!supportsLinearEasing()) return { duration, easing: fallback };
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    if (i === SAMPLES) return 1;
    const value = trace[Math.round((i / SAMPLES) * (trace.length - 1))];
    return Math.round(value * 10000) / 10000;
  });
  return { duration, easing: `linear(${points.join(', ')})` };
}

export const SPRING_SNAP = springTransition(520, 28, 0.7);
export const SPRING_DRIFT = springTransition(170, 26, 1);
export const SPRING_PLUCK = springTransition(120, 20, 1.1);
/** Letters of the title menu landing. */
export const SPRING_SCATTER = springTransition(420, 26, 0.8);
/** The day page paper sliding in. */
export const SPRING_PAPER = springTransition(210, 20, 1);
/** The "Saved" stamp (≈ 20 % overshoot). */
export const SPRING_STAMP = springTransition(560, 16, 0.6);

/** Overshooting tween for entrances. */
export const EASE_OVERSHOOT = 'cubic-bezier(.22,1.4,.36,1)';
/** Decisive ease-out for reveals, headers and wipes. */
export const EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
export const EASE_WIPE = 'cubic-bezier(.7,0,.2,1)';
/** Ease-in for slashing out. */
export const EASE_SLASH = 'cubic-bezier(.7,0,.84,0)';

/** Seconds in the prototype; 40 ms here. */
export const STAGGER = 40;
/** Back plays roughly 20 % faster than forward. */
export const BACK_SPEED = 0.8;
/** Fades used instead of every move when the visitor prefers reduced motion. */
export const REDUCED = Object.freeze({ duration: 150, easing: 'ease-out' });

/** A plain tween transition. */
export const tween = (duration, easing = EASE_OUT) => ({ duration, easing });

/** Scales a transition's duration (and delay) by `factor`, e.g. BACK_SPEED. */
export const scaled = (transition, factor) => ({ ...transition, duration: transition.duration * factor });

export function prefersReducedMotion() {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

// ─── retargetable channel animation ───

const running = new WeakMap(); // el → Animation
const channels = new WeakMap(); // el → last known transform channels

const DEFAULTS = Object.freeze({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotate: 0, skewX: 0 });
const TRANSFORM_KEYS = new Set(['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate', 'skewX']);
const px = value => (typeof value === 'number' ? `${value}px` : value);

function mergeChannels(el, target) {
  const next = { ...DEFAULTS, ...(channels.get(el) || {}) };
  for (const key of Object.keys(target)) {
    if (key === 'scale') { next.scaleX = target.scale; next.scaleY = target.scale; }
    else if (TRANSFORM_KEYS.has(key)) next[key] = target[key];
  }
  return next;
}

/** CSS properties for a target: individual transform properties + skew in `transform`, plus raw props. */
function toCss(el, target) {
  const css = {};
  const touchesTransform = Object.keys(target).some(key => TRANSFORM_KEYS.has(key));
  if (touchesTransform) {
    const c = mergeChannels(el, target);
    css.translate = `${px(c.x)} ${px(c.y)}`;
    css.rotate = `${c.rotate}deg`;
    css.scale = c.scaleX === c.scaleY ? `${c.scaleX}` : `${c.scaleX} ${c.scaleY}`;
    css.transform = c.skewX ? `skewX(${c.skewX}deg)` : 'none';
    channels.set(el, c);
  }
  for (const [key, value] of Object.entries(target)) {
    if (!TRANSFORM_KEYS.has(key)) css[key] = key === 'opacity' ? String(value) : px(value);
  }
  return css;
}

function settle(el, animation) {
  try { animation.commitStyles(); } catch { /* not rendered: nothing to keep */ }
  animation.cancel();
  if (running.get(el) === animation) running.delete(el);
}

/** Stops a running animateTo() where it is. */
export function stop(el) {
  const animation = running.get(el);
  if (animation) settle(el, animation);
}

/** Sets channels at once (no animation), cancelling anything running. */
export function setTo(el, target) {
  if (!el) return;
  stop(el);
  Object.assign(el.style, toCss(el, target));
}

/**
 * Animates `el` from wherever it is now to `target`
 * ({ x, y, scale, scaleX, scaleY, rotate, skewX, opacity, …raw CSS props }).
 * `transition` is { duration, easing } (a spring or a tween); options: { delay } in ms.
 * Returns the Animation (or null when nothing ran).
 */
export function animateTo(el, target, transition = SPRING_SNAP, { delay = 0, reduced = prefersReducedMotion() } = {}) {
  if (!el) return null;
  stop(el);
  if (reduced) {
    const { opacity, ...rest } = target;
    Object.assign(el.style, toCss(el, rest));
    if (opacity === undefined) return null;
    return startAnimation(el, { opacity: String(opacity) }, REDUCED, 0);
  }
  return startAnimation(el, toCss(el, target), transition, delay);
}

function startAnimation(el, css, transition, delay) {
  if (typeof el.animate !== 'function') { Object.assign(el.style, css); return null; }
  const animation = el.animate([css], { duration: transition.duration, easing: transition.easing, delay, fill: 'both' });
  running.set(el, animation);
  animation.finished.then(() => settle(el, animation), () => {});
  return animation;
}

/**
 * One-shot keyframes (with optional `offset`s), e.g. a flight or a shake. Not retargetable;
 * under reduced motion only the final opacity is faded in 150 ms (or the call is skipped
 * when `skipWhenReduced`). Resolves when done. Options: { duration, easing, delay, fill }.
 */
export function play(el, keyframes, { duration, easing = 'linear', delay = 0, fill = 'both', skipWhenReduced = false } = {}) {
  if (!el || typeof el.animate !== 'function') return Promise.resolve();
  if (prefersReducedMotion()) {
    if (skipWhenReduced) return Promise.resolve();
    const last = keyframes[keyframes.length - 1] || {};
    if (last.opacity === undefined) return Promise.resolve();
    return el.animate([{ opacity: last.opacity }], { ...REDUCED, fill }).finished.catch(() => {});
  }
  return el.animate(keyframes, { duration, easing, delay, fill }).finished.catch(() => {});
}

/** Draws an SVG path whose pathLength is 1: `from`/`to` are 0…1 visible lengths. */
export function drawPath(path, to, transition, options = {}) {
  if (!path) return null;
  path.setAttribute('pathLength', '1');
  path.style.strokeDasharray = '1 1';
  return animateTo(path, { strokeDashoffset: String(1 - to) }, transition, options);
}

/** Sets a drawn path's visible length at once. */
export function setPathLength(path, value) {
  if (!path) return;
  path.setAttribute('pathLength', '1');
  path.style.strokeDasharray = '1 1';
  setTo(path, { strokeDashoffset: String(1 - value) });
}

/** A seeded pseudo-random generator (mulberry32) for stable ornament layouts. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
