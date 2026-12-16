// Scene transition effects for Variant D, taken from the reference motion study (d-motion-ref):
// a skewed bar wipe (R4), concentric hairline rings that announce an arrival (R7) and
// 20 ms staggered entrances (R5). Everything is skipped when the caller says motion is reduced.

export const EASE_WIPE = 'cubic-bezier(0.35, 0.1, 0.65, 0.9)'; // near-constant speed, no slow ending
export const EASE_SNAP = 'cubic-bezier(0.2, 0.9, 0.25, 1)';
export const STAGGER_MS = 20;

function overlay(className) {
  const node = document.createElement('div');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  document.body.append(node);
  return node;
}

function playAndRemove(node, keyframes, options) {
  const animation = node.animate(keyframes, options);
  const done = () => node.remove();
  animation.finished.then(done).catch(done);
  return animation;
}

/** A narrow skewed bar crossing the whole window from the left (R4: ~4 % wide, 160 ms). */
export function playBarWipe({ delay = 0, duration = 170 } = {}) {
  const bar = overlay('d-wipe-bar');
  playAndRemove(bar, [
    { transform: 'translateX(-12vw) skewX(-12deg)', opacity: 0.9 },
    { transform: 'translateX(112vw) skewX(-12deg)', opacity: 0.9 },
  ], { duration, delay, easing: EASE_WIPE, fill: 'backwards' });
}

/** Two hairline rings spreading from a point (R7), 60 ms apart. */
export function playRings(x, y, { delay = 0 } = {}) {
  [0, 60].forEach(extra => {
    const ring = overlay('d-wipe-ring');
    playAndRemove(ring, [
      { transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%) scale(0.2)`, opacity: 0.7 },
      { transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%) scale(1)`, opacity: 0 },
    ], { duration: 340, delay: delay + extra, easing: 'ease-out', fill: 'backwards' });
  });
}

/** Items slide in 24 px from the wipe side, each 20 ms after the previous one (R5, R8). */
export function staggerIn(items, { delay = 0, step = STAGGER_MS, distance = 24 } = {}) {
  Array.from(items).forEach((item, index) => {
    if (typeof item.animate !== 'function') return;
    item.animate([
      { transform: `translateX(${-distance}px)`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: 180, delay: delay + index * step, easing: EASE_SNAP, fill: 'backwards' });
  });
}
