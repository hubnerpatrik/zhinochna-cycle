// garden/spring/scene-wipe.js — scene-change effects of the canvas (decorative, never blocks input).
// ─────────────────────────────────────────────
//   sweep  – a paper panel with an ink edge slashes across the screen, trailed by a
//            colour splash (menu → submenu feel); used between the title and the garden
//   splash – a paint blot in the month colour bursts behind the next layer
//            (pluck a flower, tear a petal) without hiding the hero motion on top
// Plays once and calls onDone. Under prefers-reduced-motion nothing is drawn and onDone is
// never called (the prototype renders null there; the stage does not start wipes at all).
// Port of the prototype scene-wipe.tsx.

import { animateTo, play, prefersReducedMotion, setTo, tween, EASE_OUT, EASE_WIPE } from './motion.js';
import { createPaintBlot } from './atl.js';

function div(className, parent) {
  const node = document.createElement('div');
  node.className = className;
  if (parent) parent.append(node);
  return node;
}

function buildSplash(shot, back, onDone) {
  const root = div('gs-wipe');
  // The stage passes its viewport: reading window.innerWidth here, right after the scene's DOM
  // writes, forced a whole-page layout at the start of every pluck and tear (~30 ms on a phone).
  const width = shot.width ?? window.innerWidth;
  const height = shot.height ?? window.innerHeight;
  const x = shot.x ?? width * 0.6;
  const y = shot.y ?? height * 0.5;
  const size = Math.max(width, height) * 0.9;
  const box = div('gs-wipe-splash', root);
  box.style.left = `${x - size / 2}px`;
  box.style.top = `${y - size / 2}px`;
  box.style.width = `${size}px`;
  box.style.height = `${size * 0.75}px`;
  box.append(createPaintBlot({ color: shot.color, variant: shot.id % 6, className: 'gs-wipe-fill' }).el);

  setTo(box, { scale: 0.15, rotate: back ? 8 : -14, opacity: 0.95 });
  const duration = back ? 550 : 800;
  // scale + opacity keyframes at times [0, .55, 1], eased per segment like motion's `ease`
  play(box, [
    { scale: 0.15, opacity: 0.95, offset: 0, easing: EASE_OUT },
    { scale: 1.05, opacity: 0.9, offset: 0.55, easing: EASE_OUT },
    { scale: 1.12, opacity: 0, offset: 1 },
  ], { duration, easing: 'linear' }).then(onDone);
  play(box, [{ rotate: `${back ? 8 : -14}deg` }, { rotate: `${back ? 0 : -4}deg` }], { duration, easing: EASE_OUT });
  return root;
}

function buildSweep(shot, back, onDone) {
  const root = div('gs-wipe');
  const from = back ? '120vw' : '-120vw';
  const to = back ? '-120vw' : '120vw';

  // colour splash that trails the panel
  const trail = div('gs-wipe-trail', root);
  trail.append(createPaintBlot({ color: shot.color, variant: (shot.id + 2) % 6, className: 'gs-wipe-fill' }).el);
  setTo(trail, { x: from, skewX: -16, opacity: 1 });
  animateTo(trail, { x: to, skewX: -16, opacity: 1 }, tween(620, EASE_WIPE), { delay: 40 });

  // paper panel with an ink edge
  const panel = div(back ? 'gs-wipe-panel gs-wipe-panel--back' : 'gs-wipe-panel', root);
  div('g-grain gs-wipe-grain', panel);
  div('gs-wipe-line gs-wipe-line--thin', panel);
  div('gs-wipe-line gs-wipe-line--thick', panel);
  setTo(panel, { x: from, skewX: -16 });
  const animation = animateTo(panel, { x: to, skewX: -16 }, tween(560, EASE_WIPE));
  if (animation) animation.finished.then(onDone, () => {});
  return root;
}

/** createSceneWipe({ shot: { id, kind, color, direction, x?, y?, width?, height? }, onDone }) → { el } */
export function createSceneWipe({ shot, onDone = () => {} }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'gs-wipe-host';
  if (prefersReducedMotion()) return { el: wrapper };
  const back = shot.direction === -1;
  const effect = shot.kind === 'splash' ? buildSplash(shot, back, onDone) : buildSweep(shot, back, onDone);
  effect.setAttribute('aria-hidden', 'true');
  wrapper.append(effect);
  return { el: wrapper };
}
