// garden/spring/theme.js — the garden's dark and light look (Patrik, 2026-12-24).
// ─────────────────────────────────────────────
// Dark is Metaphor's night: a black painted wall under the same paint blots, line work and paper
// panels. Light is the same composition on warm paper. A device preference, like the tips; it
// lives on <html data-garden-theme> so the sign-in look (outside the stage) follows it too.
// Only styles/spring/ reads the attribute: the classic look never changes.

export const GARDEN_THEMES = Object.freeze(['dark', 'light']);
export const THEME_STORAGE_KEY = 'cycle-garden-theme';

const normalize = value => (GARDEN_THEMES.includes(value) ? value : GARDEN_THEMES[0]);

export function themePreference(storage = defaultStorage()) {
  let current;
  try { current = normalize(storage?.getItem(THEME_STORAGE_KEY)); } catch { current = GARDEN_THEMES[0]; }
  return {
    get: () => current,
    set(next) {
      current = normalize(next);
      try { storage?.setItem(THEME_STORAGE_KEY, current); } catch { /* Kept for this visit. */ }
      return current;
    },
    toggle() { return this.set(current === 'dark' ? 'light' : 'dark'); },
  };
}

export function applyGardenTheme(theme, root = globalThis.document?.documentElement) {
  if (root) root.dataset.gardenTheme = normalize(theme);
}

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}
