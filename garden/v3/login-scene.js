// garden/v3/login-scene.js — the paper ground and the gerbera of the Variant D sign-in (v3).
// ─────────────────────────────────────────────
// Lazy: views/auth.js imports it only while D is on a desktop window, so classic never loads
// it. It paints the v3 paper ground (the rose band, grain) and one gerbera left of the form,
// turning slowly, and hands that gerbera to the garden after sign-in (handoff.js), which flies
// its own copy into today's month. Presentation only: the form, its fields and what a submit
// does stay in views/auth.js and bootstrap.js. Places go into its own <style>, never inline.

import '../../styles/d-index.css';
import { REDUCED_TEMPO, createMotionClock } from '../motion-core.js';
import { gradientDefs, buildGerbera, groundMarkup, petalTurnRules } from './gerbera.js';
import { armFlight, disarmFlight, isFlightArmed, loginMonth, loginPose } from './handoff.js';
import { poseTransform } from './motion.js';

// How long the sign-in waits for the garden to take its gerbera before it simply fades.
const TAKE_WAIT_MS = 1500;
const FADE_MS = 900;
// v3 turns the sign-in gerbera 2.2° a second; a few slow turns, then it rests.
const TURN_MS = 360 / 0.0022;
const TURNS = 3;

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

let mounted = null; // { screen, view, onResize, turning }
const clock = createMotionClock();

/** Paints the ground and the gerbera into `screen`'s `.dl-art` and shows the screen. */
export function mountLoginScene(screen, { document = globalThis.document } = {}) {
  const view = document.defaultView ?? globalThis;
  const art = screen.querySelector('.dl-art');
  if (!art) return;
  art.innerHTML = `<style class="dl-place"></style>
    <svg class="v3-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${gradientDefs()}</defs></svg>
    ${groundMarkup()}
    <div class="dl-flower"></div>`;
  const sheet = art.querySelector('.dl-place');
  const month = loginMonth(todayKey());
  const flower = buildGerbera(document, art.querySelector('.dl-flower'), month, { decorative: true });
  const turns = petalTurnRules(month.days.length);
  flower.root.classList.add('dl-gerbera');
  const turning = clock.tempo === REDUCED_TEMPO ? null
    : flower.spin.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN_MS, iterations: TURNS });

  let size = '';
  function layout() {
    const w = Math.round(view.innerWidth);
    const h = Math.round(view.innerHeight);
    if (`${w}x${h}` === size) return;
    size = `${w}x${h}`;
    const pose = loginPose(w, h);
    sheet.textContent = `${turns}.dl-screen{--v3-tempo:${clock.tempo}}.dl-flower .v3-flower{transform:${poseTransform(pose)}}`
      + `.dl-flower{transform-origin:${pose.x.toFixed(0)}px ${pose.y.toFixed(0)}px}`;
  }
  layout();
  if (mounted?.view) mounted.view.removeEventListener('resize', mounted.onResize);
  let frame = 0;
  const onResize = () => {
    view.cancelAnimationFrame(frame);
    frame = view.requestAnimationFrame(() => (screen.isConnected ? layout() : view.removeEventListener('resize', onResize)));
  };
  view.addEventListener('resize', onResize);
  screen.classList.toggle('is-again', Boolean(mounted));
  mounted = { screen, view, onResize, turning };
  screen.classList.remove('hidden');
}

/** The form was sent: offer the gerbera's pose to the garden (no flight with reduced motion). */
export function armLoginFlight(screen, { view = globalThis } = {}) {
  disarmFlight();
  if (clock.tempo === REDUCED_TEMPO || !screen.isConnected) return;
  const time = Number(mounted?.turning?.currentTime ?? 0);
  const spin = ((time % TURN_MS) / TURN_MS) * 360;
  // The garden flies its own copy from here; the ground and gerbera step aside at once.
  armFlight({ ...loginPose(view.innerWidth, view.innerHeight), spin }, fly => screen.classList.add(fly ? 'is-flown' : 'is-fading'));
}

export const disarmLoginFlight = () => disarmFlight();

/**
 * The account opened: fade the sign-in out over the garden. Returns true; `root` gets its
 * `hidden` class when the fade ends (unless the screen was replaced meanwhile).
 */
export function leaveLoginScene(root, screen, { view = globalThis } = {}) {
  if (screen.classList.contains('is-leaving')) return true;
  screen.classList.add('is-leaving');
  root.inert = true;
  const finish = () => {
    if (!screen.isConnected || root.firstElementChild !== screen) return;
    root.classList.add('hidden');
    root.inert = false;
    // The garden's gradients share these ids: the hidden copy must not stay in the document.
    screen.querySelector('.dl-art')?.replaceChildren();
  };
  const fade = () => {
    if (!screen.classList.contains('is-flown')) screen.classList.add('is-fading');
    view.setTimeout(finish, FADE_MS * clock.tempo + 60);
  };
  if (!isFlightArmed()) { fade(); return true; }
  // The garden takes the gerbera as it shows its first scene; if it never does, just fade.
  const started = view.performance?.now?.() ?? Date.now();
  const poll = () => {
    if (!isFlightArmed()) return fade();
    if ((view.performance?.now?.() ?? Date.now()) - started > TAKE_WAIT_MS) { disarmFlight(); return fade(); }
    view.requestAnimationFrame(poll);
  };
  poll();
  return true;
}
