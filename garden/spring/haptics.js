// garden/spring/haptics.js — short vibrations that answer a touch (Patrik, 2026-12-28).
// ─────────────────────────────────────────────
// The new look answers on the phone with a small buzz: a tick while a wheel or a swipe walks the
// days, a tap on a button, a firmer double pulse when a day is saved, a soft knock at an end
// (no future day, the first map) and a rough triple pulse on an error. Scenes call
// haptics.play(name) right inside the event that the person caused; nothing buzzes on its own.
//
// Where it works: Android browsers (Chrome, Edge, Samsung Internet, Firefox) through
// navigator.vibrate. Safari on iPhone and iPad has no vibration API; the old hidden
// <input switch> trick was closed by Apple in iOS 26.5, so iPhones stay silent instead of
// relying on it. Desktop browsers have no motor and ignore the call.
//
// The off switch is a device preference (localStorage), like the tips and the theme, never account
// data; Settings shows it only where the phone can vibrate.
//
// haptic(name) = haptics.play(name)   name ∈ HAPTIC_PATTERNS; unknown names do nothing
// haptics.enabled() / setEnabled(on) / toggle()
// haptics.supported         true on a touch-first device with navigator.vibrate
// createHaptics({ navigator, storage, now, touchFirst }) builds another instance (tests).

export const HAPTICS_STORAGE_KEY = 'cycle-garden-haptics';

/** Milliseconds: buzz, pause, buzz… Kept short; Android rounds very short buzzes up. */
export const HAPTIC_PATTERNS = Object.freeze({
  /** A wheel, swipe or arrow moved to the next day, month or cycle. */
  tick: 6,
  /** A button, petal, flower or menu row was pressed. */
  tap: 10,
  /** A choice was switched on or off, a marker placed or removed. */
  toggle: 16,
  /** A dragged sheet or panel settled at its end, or was flung shut. */
  snap: 12,
  /** A day or a map was saved. */
  save: Object.freeze([14, 60, 24]),
  /** The end was reached: no next day, no earlier cycle, a pull past the edge. */
  limit: Object.freeze([8, 40, 8]),
  /** Something failed or was refused. */
  error: Object.freeze([30, 50, 30, 50, 30]),
});

/** The same pattern again within this time is one buzz: a fast wheel must not rattle. */
const REPEAT_GAP_MS = 40;

export function createHaptics({
  navigator = globalThis.navigator,
  storage = defaultStorage(),
  now = () => globalThis.performance?.now?.() ?? Date.now(),
  // Desktop Chrome has navigator.vibrate but no motor: only a touch-first device counts.
  touchFirst = () => globalThis.matchMedia?.('(pointer: coarse)')?.matches ?? true,
} = {}) {
  const supported = typeof navigator?.vibrate === 'function' && touchFirst();
  let on = true;
  try { on = storage?.getItem(HAPTICS_STORAGE_KEY) !== 'off'; } catch { /* Stays on. */ }
  let lastName = '';
  let lastAt = -Infinity;

  return {
    supported,
    enabled: () => on,
    setEnabled(next) {
      on = Boolean(next);
      try { storage?.setItem(HAPTICS_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* Kept for this visit. */ }
      return on;
    },
    toggle() { return this.setEnabled(!on); },
    play(name) {
      const pattern = Object.hasOwn(HAPTIC_PATTERNS, name) ? HAPTIC_PATTERNS[name] : null;
      if (!pattern || !on || !supported) return false;
      const at = now();
      if (name === lastName && at - lastAt < REPEAT_GAP_MS) return false;
      lastName = name;
      lastAt = at;
      try {
        // Arrays are copied: some browsers reject frozen arrays.
        return navigator.vibrate(Array.isArray(pattern) ? [...pattern] : pattern) !== false;
      } catch {
        return false;
      }
    },
  };
}

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

/** The app's one instance: every scene imports this. */
export const haptics = createHaptics();

/** Shorthand for scenes: haptic('tap'). Never throws, returns nothing useful. */
export function haptic(name) {
  haptics.play(name);
}
