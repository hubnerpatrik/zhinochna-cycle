// garden/meadow/login-scene.js — the painted ground and the gerbera of the Variant D sign-in.
// ─────────────────────────────────────────────
// Lazy: views/auth.js imports it only while D is on a desktop window, so classic never loads
// it. It paints the same watercolour ground as the garden and one lavender gerbera left of the
// form (prototype v4), and hands that gerbera to the garden after sign-in (handoff.js). It is
// presentation only: the form, its fields and what a submit does stay in views/auth.js and
// bootstrap.js. Positions go into its own <style> element, never into inline styles.

import '../../styles/d-index.css';
import { REDUCED_TEMPO, createMotionClock } from '../motion-core.js';
import { cssImage, brushImage, washImage } from './textures.js';
import { PETAL_DEFS } from './day-look.js';
import { buildGerbera, setPose } from './gerbera.js';
import { armFlight, disarmFlight, isFlightArmed, loginMonth, loginPose } from './handoff.js';

const NS = 'http://www.w3.org/2000/svg';
// How long the sign-in waits for the garden to take its gerbera before it simply fades.
const TAKE_WAIT_MS = 1500;
const FADE_MS = 900;

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

let mounted = null; // { screen, layout, view }
const clock = createMotionClock();

function attributes(element, values) {
  for (const [name, value] of Object.entries(values)) element.setAttribute(name, String(value));
  return element;
}

/** Paints the ground and the gerbera into `screen`'s `.dl-art` and shows the screen. */
export function mountLoginScene(screen, { document = globalThis.document } = {}) {
  const view = document.defaultView ?? globalThis;
  const art = screen.querySelector('.dl-art');
  if (!art) return;
  const sheet = document.createElement('style');
  art.innerHTML = `
    <svg class="dl-ground" aria-hidden="true" preserveAspectRatio="none"><defs><linearGradient id="dl-ground-wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9ec"/><stop offset=".55" stop-color="#f8ece8"/><stop offset="1" stop-color="#f3eee6"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#dl-ground-wash)"/><image class="dl-sky" preserveAspectRatio="none"/><image class="dl-meadow" preserveAspectRatio="none"/></svg>
    <div class="dm-grain" aria-hidden="true"></div>
    <svg class="dl-flower" aria-hidden="true"><defs>${PETAL_DEFS}</defs></svg>`;
  art.prepend(sheet);
  const flowerLayer = art.querySelector('.dl-flower');
  const flower = buildGerbera(document, flowerLayer, loginMonth(todayKey()));
  flower.stem.remove();
  flower.group.classList.add('dl-gerbera');

  let size = '';
  function layout() {
    const w = Math.round(view.innerWidth);
    const h = Math.round(view.innerHeight);
    if (`${w}x${h}` === size) return;
    size = `${w}x${h}`;
    for (const layer of art.querySelectorAll('svg')) layer.setAttribute('viewBox', `0 0 ${w} ${h}`);
    // the same washes, placed as the garden places them, so the hand-off shows no seam
    attributes(art.querySelector('.dl-sky'), { href: `data:image/svg+xml,${encodeURIComponent(washImage(w, h, 'sky'))}`, x: 0, y: 0, width: w, height: h });
    attributes(art.querySelector('.dl-meadow'), { href: `data:image/svg+xml,${encodeURIComponent(washImage(w, h, 'meadow'))}`, x: -0.06 * w, y: -0.02 * h, width: 1.12 * w, height: 1.04 * h });
    const pose = loginPose(w, h);
    setPose(flower, pose);
    const button = cssImage(brushImage(340, 110, '#1f1a17', { seed: 12, amp: 0.04, inset: 0.08, frayStart: 0.05, frayEnd: 0.1, spatter: 5 }));
    sheet.textContent = `.dl-screen{--dm-tempo:${clock.tempo};--dl-brush-button:${button};--dl-origin:${pose.x.toFixed(0)}px ${pose.y.toFixed(0)}px}`;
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
  mounted = { screen, view, onResize };
  screen.classList.remove('hidden');
}

/** The form was sent: offer the gerbera's pose to the garden (no flight with reduced motion). */
export function armLoginFlight(screen, { view = globalThis } = {}) {
  disarmFlight();
  if (clock.tempo === REDUCED_TEMPO || !screen.isConnected) return;
  // The garden flies its own copy from here; the ground and gerbera step aside at once.
  armFlight(loginPose(view.innerWidth, view.innerHeight), fly => screen.classList.add(fly ? 'is-flown' : 'is-fading'));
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
