// garden/spring/shared-layout.js — the one flower element per month across scenes (FLIP).
// ─────────────────────────────────────────────
// The title logo, the garden head and the plucked bloom are the same element
// `flower-YYYY-MM`: only one is shown at a time and the newcomer flies in from where the
// previous one was. The prototype used motion's layoutId; here:
//   1. before a scene change the stage calls snapshot(): every registered flower's screen rect;
//   2. the incoming scene places its box at its final pose and calls morph(id, layer),
//      where `layer` is an inner wrapper (transform-origin 0 0) that nothing else animates;
//   3. morph() hides the previous owner and plays the inverse transform back to none.
// Ancestors may be positioned by transforms, as long as they hold still during the morph.

import { SPRING_PLUCK, prefersReducedMotion, REDUCED } from './motion.js';

export function createSharedLayout() {
  const owners = new Map(); // id → layer element
  const snapshots = new Map(); // id → DOMRect

  function hide(el) {
    if (el) el.style.visibility = 'hidden';
  }

  return {
    /** Remembers where every registered flower is on screen right now. */
    snapshot() {
      snapshots.clear();
      owners.forEach((el, id) => {
        if (!el.isConnected || el.style.visibility === 'hidden') return;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0) snapshots.set(id, rect);
      });
    },

    /** True when a flower with `id` was on screen at the last snapshot. */
    has: id => snapshots.has(id),

    /**
     * Makes `layer` the owner of `id`, hides the previous owner, and flies `layer` from the
     * snapshot rect (if any) to where it is now. Returns the Animation or null.
     */
    morph(id, layer, transition = SPRING_PLUCK) {
      const previous = owners.get(id);
      if (previous && previous !== layer) hide(previous);
      owners.set(id, layer);
      layer.style.visibility = '';
      const first = snapshots.get(id);
      snapshots.delete(id);
      if (!first || typeof layer.animate !== 'function') return null;
      const last = layer.getBoundingClientRect();
      if (!last.width || !layer.offsetWidth) return null;
      if (prefersReducedMotion()) return layer.animate([{ opacity: 0 }, { opacity: 1 }], REDUCED);
      // Screen px per local px of the layer (its ancestors may be scaled).
      const p = last.width / layer.offsetWidth;
      const tx = (first.left - last.left) / p;
      const ty = (first.top - last.top) / p;
      const sx = first.width / last.width;
      const sy = first.height / last.height;
      layer.style.transformOrigin = '0 0';
      return layer.animate(
        [{ transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})` }, { transform: 'none' }],
        { duration: transition.duration, easing: transition.easing },
      );
    },

    /** Registers `layer` as the owner of `id` without animating (e.g. a first mount). */
    register(id, layer) {
      const previous = owners.get(id);
      if (previous && previous !== layer) hide(previous);
      owners.set(id, layer);
      layer.style.visibility = '';
    },

    /** True while `layer` is the shown owner of `id` (no other scene has claimed it). */
    owns: (id, layer) => owners.get(id) === layer,

    /** Forgets `layer` when its scene removes it. */
    release(id, layer) {
      if (owners.get(id) === layer) owners.delete(id);
    },
  };
}
