// ui-variant.js — which UI this device shows: the classic app or Variant D (Fantazie).
// ─────────────────────────────────────────────
// A device preference, never part of account state: `?ui=d|classic` wins and is
// remembered in localStorage; otherwise the stored choice applies; otherwise classic.
// The inline script in index.html <head> mirrors resolveUiVariant() and dFontPreloads()
// so the root classes and font preloads exist before the first paint
// (test/ui-variant.test.js keeps the two in step).

import { D_DESKTOP_QUERY } from './core.js';

export const UI_VARIANT_STORAGE_KEY = 'cycle-app-ui';
export const UI_VARIANTS = Object.freeze(['classic', 'd']);
const isVariant = value => UI_VARIANTS.includes(value);

/** Pure: the variant to show and the value to remember (null keeps storage as it is). */
export function resolveUiVariant({ search = '', stored = null } = {}) {
  const requested = new URLSearchParams(search).get('ui');
  if (isVariant(requested)) return { variant: requested, persist: requested };
  return { variant: isVariant(stored) ? stored : 'classic', persist: null };
}

/** D runs only for the D variant on a desktop-wide window; narrower windows keep classic. */
export const isDActive = (variant, desktopMatches) => variant === 'd' && Boolean(desktopMatches);

/** Two critical files per language: Alegreya (body) and Playfair 900 (titles). */
export function dFontPreloads(language) {
  const subset = language === 'uk' ? 'cyrillic' : 'latin';
  return ['alegreya', 'playfair-900'].map(stem => `/fonts/d/${stem}-${subset}.v1.woff2`);
}

function readStorage(storage, key) {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

/**
 * Applies the variant to the root element and imports the D entry (`load`) the first
 * time D becomes active. The classic variant touches nothing and loads nothing.
 */
export function startUiVariant({
  location = globalThis.location,
  storage = globalThis.localStorage,
  matchMedia = globalThis.matchMedia,
  document = globalThis.document,
  load,
} = {}) {
  const { variant, persist } = resolveUiVariant({
    search: location?.search ?? '',
    stored: readStorage(storage, UI_VARIANT_STORAGE_KEY),
  });
  if (persist) {
    try { storage?.setItem(UI_VARIANT_STORAGE_KEY, persist); } catch { /* The choice lasts for this page only. */ }
  }
  if (variant !== 'd') return { variant, active: () => false };

  const root = document.documentElement;
  const media = matchMedia(D_DESKTOP_QUERY);
  let loaded = false;
  const sync = () => {
    const active = isDActive(variant, media.matches);
    root.classList.toggle('d-desktop', active);
    if (active && !loaded) {
      loaded = true;
      load?.();
    }
  };
  root.classList.add('theme-d');
  sync();
  media.addEventListener?.('change', sync);
  return { variant, active: () => isDActive(variant, media.matches) };
}
