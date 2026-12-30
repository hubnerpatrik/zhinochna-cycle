// ui/drag-scroll.js — click and drag a scrolling list with the mouse, like a finger on a phone.
// ─────────────────────────────────────────────
// Touch already scrolls a list by dragging; a mouse only gets the wheel and the scrollbar. This
// lets the main mouse button grab the list: the content follows the pointer, a quick release keeps
// it gliding and slowing down, and `onEnd()` runs once it rests; the list wears `is-drag-scrolling`
// until then (the time pickers snap to the
// number in the middle there). A press that moves less than DRAG_THRESHOLD_PX stays a click; the
// click that ends a real drag is swallowed so it does not pick the number under the pointer.
// Touch and pen are left to the browser.
//
//   attachDragScroll(list, { onEnd, momentum }) → detach()

export const DRAG_THRESHOLD_PX = 4;
const VELOCITY_WINDOW_MS = 100;
const MIN_FLING_SPEED = 0.25; // px per ms; slower releases stop where they are
const STOP_SPEED = 0.02;
const FRICTION_PER_FRAME = 0.94; // speed kept per 16.7 ms frame

/**
 * Scroll speed at release (px per ms) from samples { t, top }, newest last: measured over the
 * last VELOCITY_WINDOW_MS. A pause before letting go leaves no newer sample, so the speed is 0.
 */
export function releaseVelocity(samples) {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let first = null;
  for (let i = samples.length - 2; i >= 0 && last.t - samples[i].t <= VELOCITY_WINDOW_MS; i--) first = samples[i];
  if (!first || last.t === first.t) return 0;
  return (last.top - first.top) / (last.t - first.t);
}

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function attachDragScroll(list, { onEnd = () => {}, momentum = true } = {}) {
  let press = null; // { id, y, top, dragging, samples }
  let swallowClick = false;
  let glide = 0;

  const stopGlide = () => { if (glide) cancelAnimationFrame(glide); glide = 0; };
  // The class stays on while the list glides, so callers can ignore their own scroll handling until onEnd.
  const finish = () => { list.classList.toggle('is-drag-scrolling', false); onEnd(); };

  function glideFrom(speed) {
    let last = performance.now();
    const frame = now => {
      const dt = Math.min(48, now - last);
      last = now;
      const before = list.scrollTop;
      list.scrollTop = before + speed * dt;
      speed *= FRICTION_PER_FRAME ** (dt / 16.7);
      if (Math.abs(speed) < STOP_SPEED || list.scrollTop === before) { glide = 0; finish(); return; }
      glide = requestAnimationFrame(frame);
    };
    glide = requestAnimationFrame(frame);
  }

  function onDown(event) {
    if (glide) { stopGlide(); finish(); }
    swallowClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    press = { id: event.pointerId, y: event.clientY, top: list.scrollTop, dragging: false, samples: [] };
  }

  function onMove(event) {
    if (!press || event.pointerId !== press.id) return;
    const dy = event.clientY - press.y;
    if (!press.dragging) {
      if (Math.abs(dy) < DRAG_THRESHOLD_PX) return;
      press.dragging = true;
      list.setPointerCapture?.(press.id);
      list.classList.toggle('is-drag-scrolling', true);
    }
    list.scrollTop = press.top - dy;
    press.samples.push({ t: event.timeStamp, top: list.scrollTop });
    if (press.samples.length > 12) press.samples.shift();
  }

  function onUp(event) {
    if (!press || event.pointerId !== press.id) return;
    const { dragging, samples } = press;
    press = null;
    if (!dragging) return;
    if (list.hasPointerCapture?.(event.pointerId)) list.releasePointerCapture(event.pointerId);
    swallowClick = event.type === 'pointerup';
    if (swallowClick) setTimeout(() => { swallowClick = false; }, 0);
    samples.push({ t: event.timeStamp, top: list.scrollTop });
    const speed = releaseVelocity(samples);
    if (momentum && event.type === 'pointerup' && Math.abs(speed) >= MIN_FLING_SPEED && !reducedMotion()) glideFrom(speed);
    else finish();
  }

  function onClick(event) {
    if (!swallowClick) return;
    swallowClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  const listeners = [
    ['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp],
    ['wheel', () => { if (glide) { stopGlide(); finish(); } }], ['click', onClick, true],
  ];
  listeners.forEach(([type, fn, capture]) => list.addEventListener(type, fn, capture ? { capture: true } : undefined));
  return () => {
    stopGlide();
    listeners.forEach(([type, fn, capture]) => list.removeEventListener(type, fn, capture ? { capture: true } : undefined));
  };
}
