// garden/spring/swipe.js — finger gestures of the new look on touch screens (Patrik, 2026-12-28).
// ─────────────────────────────────────────────
// A horizontal swipe walks the garden (map by map), the month flower (day by day, the fan
// follows the finger) and the day page (the previous or next day). Every gesture has a visible
// button too, mice never swipe, and a gesture never fights the system:
//   - starts near the left or right screen edge are the phone's own back gesture, left alone;
//   - a mostly vertical move is the page's scroll (touch-action: pan-y keeps it native);
//   - text fields, drop-downs and open dialogs keep their own touches.
// The decisions are pure functions (classifySwipe, scrubSteps), tested in test/garden-swipe.test.js.

/** px from a screen edge where the system back gesture lives. */
export const EDGE_ZONE = 24;
/** px a finger must travel before a move counts as a swipe (below it, a tap). */
export const SWIPE_SLOP = 10;
/** px of travel that make one swipe step when released slowly. */
export const SWIPE_DISTANCE = 56;
/** px/ms: a quicker flick steps even when it is short. */
export const FLICK_SPEED = 0.45;
/** Horizontal must beat vertical by this factor to be a swipe and not a scroll. */
export const AXIS_RATIO = 1.3;

/** Whether a touch starting at x on a screen `width` wide is left to the system back gesture. */
export function inEdgeZone(x, width, zone = EDGE_ZONE) {
  return x < zone || x > width - zone;
}

/**
 * Which way a finished horizontal gesture steps: -1 (finger went left), 1 (right) or 0 (no step).
 * dx, dy: travel in px; dt: duration in ms.
 */
export function classifySwipe({ dx, dy, dt }) {
  const ax = Math.abs(dx);
  if (ax < SWIPE_SLOP || ax < Math.abs(dy) * AXIS_RATIO) return 0;
  const speed = ax / Math.max(dt, 1);
  if (ax >= SWIPE_DISTANCE || (speed >= FLICK_SPEED && ax >= SWIPE_SLOP * 2)) return Math.sign(dx);
  return 0;
}

/** Whole steps a scrub of `dx` px has earned beyond the `done` steps already taken. */
export function scrubSteps(dx, done, stepPx) {
  return Math.trunc(dx / stepPx) - done;
}

/** Elements whose touches belong to themselves, never to a swipe. */
const OWN_TOUCH = 'input, textarea, select, [contenteditable="true"], dialog, [role="listbox"], [role="slider"], .gs-select-list, .time-picker-panel, [data-no-swipe]';

/**
 * Listens for touch swipes on `el`. `scene()` says which gesture applies now:
 *   { kind: 'swipe', onStep(dir) }                one step per gesture (dir = finger direction)
 *   { kind: 'scrub', stepPx, onStep(dir) }        a step every stepPx while the finger moves
 *   null                                           no gesture here now
 * `onDrag(dx)` / `onRelease()` let a scene follow the finger (optional).
 * Returns a function that removes the listeners.
 */
export function attachSwipe(el, scene) {
  let g = null;
  let suppressUntil = 0;

  const reset = () => {
    if (g?.mode?.onRelease) g.mode.onRelease();
    g = null;
  };

  function onDown(event) {
    // A new touch is a new gesture: a tap right after a swipe must work.
    suppressUntil = 0;
    if (event.pointerType === 'mouse' || !event.isPrimary || g) return;
    const target = event.target;
    if (!(target instanceof Element) || target.closest(OWN_TOUCH)) return;
    if (document.querySelector('dialog[open], .modal.show')) return;
    if (inEdgeZone(event.clientX, window.innerWidth)) return;
    const mode = scene(target);
    if (!mode) return;
    g = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp, mode, axis: null, done: 0 };
  }

  function onMove(event) {
    if (!g || event.pointerId !== g.id) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (!g.axis) {
      if (Math.hypot(dx, dy) < SWIPE_SLOP) return;
      g.axis = Math.abs(dx) >= Math.abs(dy) * AXIS_RATIO ? 'x' : 'y';
      if (g.axis === 'y') { g = null; return; }
    }
    g.mode.onDrag?.(dx);
    if (g.mode.kind === 'scrub') {
      const n = scrubSteps(dx, g.done, g.mode.stepPx);
      for (let i = 0; i < Math.abs(n); i += 1) g.mode.onStep(Math.sign(n));
      g.done += n;
    }
  }

  function onUp(event) {
    if (!g || event.pointerId !== g.id) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (g.axis === 'x') {
      suppressUntil = event.timeStamp + 400;
      if (g.mode.kind === 'swipe') {
        const dir = classifySwipe({ dx, dy, dt: event.timeStamp - g.t });
        if (dir) g.mode.onStep(dir);
      }
    }
    reset();
  }

  function onCancel(event) {
    if (g && event.pointerId === g.id) reset();
  }

  // A swipe that ended over a button must not also press it.
  function onClick(event) {
    // A step that a swipe presses itself (a script click) goes through.
    if (event.isTrusted && event.timeStamp < suppressUntil) {
      event.preventDefault();
      event.stopPropagation();
      suppressUntil = 0;
    }
  }

  el.addEventListener('pointerdown', onDown, { passive: true });
  el.addEventListener('pointermove', onMove, { passive: true });
  el.addEventListener('pointerup', onUp, { passive: true });
  el.addEventListener('pointercancel', onCancel, { passive: true });
  el.addEventListener('click', onClick, true);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('click', onClick, true);
  };
}

// ── sheets: pull down to close (phones) ──
// On a phone every garden sheet stands on the bottom edge (sheet.css). Pulling it down closes it
// the way Esc does (the dialog's own cancel handler decides; a sheet that may not close springs
// back). The pull starts on the sheet's top strip, or anywhere on a sheet that does not scroll.

/** Fraction of the sheet's height, or px/ms of downward speed, that close a pulled sheet. */
export const SHEET_CLOSE_FRACTION = 0.3;
export const SHEET_CLOSE_SPEED = 0.5;
/** px from the sheet's top edge that always start a pull. */
const SHEET_GRIP = 56;

/** 'close' or 'stay' for a pull of dy px (down is positive) over dt ms on a sheet `height` px tall. */
export function sheetDragVerdict({ dy, dt, height }) {
  if (dy <= 0) return 'stay';
  if (dy >= height * SHEET_CLOSE_FRACTION) return 'close';
  return dy / Math.max(dt, 1) >= SHEET_CLOSE_SPEED && dy >= SWIPE_SLOP * 2 ? 'close' : 'stay';
}

const SHEET_FIELDS = 'input, textarea, select, [contenteditable="true"], [role="listbox"], .gs-select-list, .time-picker-panel';

/**
 * Lets phone users pull an open `.gs-sheet` down to close it. `onSnap()` answers a closing pull
 * (a haptic). Only on narrow screens with touch; returns a function that removes the listeners.
 */
export function installSheetDrag(doc = document, { onSnap = () => {}, narrow = () => window.innerWidth <= 640 } = {}) {
  let g = null;

  function onDown(event) {
    if (event.pointerType === 'mouse' || !event.isPrimary || g || !narrow()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const sheet = target.closest('dialog.gs-sheet[open]');
    if (!sheet || sheet.dataset.state === 'closed' || target.closest(SHEET_FIELDS)) return;
    const box = sheet.getBoundingClientRect();
    const scrolls = sheet.scrollHeight > sheet.clientHeight + 1;
    const onGrip = event.clientY - box.top <= SHEET_GRIP;
    if (scrolls && (!onGrip || sheet.scrollTop > 0)) return;
    g = { id: event.pointerId, y: event.clientY, t: event.timeStamp, sheet, height: box.height, dragging: false };
  }

  function onMove(event) {
    if (!g || event.pointerId !== g.id) return;
    const dy = event.clientY - g.y;
    if (!g.dragging) {
      if (Math.abs(dy) < SWIPE_SLOP) return;
      if (dy < 0) { g = null; return; }
      g.dragging = true;
      g.sheet.classList.add('is-dragging');
    }
    // Upwards the sheet gives only a little (it is already fully open).
    const offset = dy > 0 ? dy : dy * 0.15;
    g.sheet.style.setProperty('--gs-sheet-drag', `${Math.round(offset)}px`);
  }

  function settle(sheet) {
    sheet.classList.remove('is-dragging');
    sheet.style.removeProperty('--gs-sheet-drag');
  }

  function onUp(event) {
    if (!g || event.pointerId !== g.id) return;
    const { sheet, dragging } = g;
    const dy = event.clientY - g.y;
    const verdict = dragging ? sheetDragVerdict({ dy, dt: event.timeStamp - g.t, height: g.height }) : 'stay';
    g = null;
    if (!dragging) return;
    // A pull must not also press the row it ended on.
    sheet.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => sheet.removeEventListener('click', swallow, { capture: true }), 400);
    if (verdict === 'close') {
      onSnap();
      // The sheet slides on from where the finger left it (its closing motion adds to the pull).
      sheet.classList.remove('is-dragging');
      sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
      // A sheet that refused to close (or closed at once) drops the pull.
      requestAnimationFrame(() => { if (sheet.dataset.state !== 'closed') settle(sheet); });
      sheet.addEventListener('close', () => settle(sheet), { once: true });
    } else {
      settle(sheet);
    }
  }

  function onCancel(event) {
    if (g && event.pointerId === g.id) { settle(g.sheet); g = null; }
  }

  function swallow(event) { event.preventDefault(); event.stopPropagation(); }

  doc.addEventListener('pointerdown', onDown, { passive: true, capture: true });
  doc.addEventListener('pointermove', onMove, { passive: true, capture: true });
  doc.addEventListener('pointerup', onUp, { passive: true, capture: true });
  doc.addEventListener('pointercancel', onCancel, { passive: true, capture: true });
  return () => {
    doc.removeEventListener('pointerdown', onDown, { capture: true });
    doc.removeEventListener('pointermove', onMove, { capture: true });
    doc.removeEventListener('pointerup', onUp, { capture: true });
    doc.removeEventListener('pointercancel', onCancel, { capture: true });
  };
}
