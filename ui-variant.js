// ui-variant.js — which UI this device shows: the classic app or Variant D (Fantazie).
// ─────────────────────────────────────────────
// A device preference, never part of account state: `?ui=d|classic` wins and is
// remembered in localStorage; otherwise the stored choice applies; otherwise classic.
// The inline script in index.html <head> mirrors resolveUiVariant() so the root classes
// exist before the first paint
// (test/ui-variant.test.js keeps the two in step).

export const UI_VARIANT_STORAGE_KEY = 'cycle-app-ui';
export const UI_VARIANTS = Object.freeze(['classic', 'd']);
const isVariant = value => UI_VARIANTS.includes(value);

/** Pure: the variant to show and the value to remember (null keeps storage as it is). */
export function resolveUiVariant({ search = '', stored = null } = {}) {
  const requested = new URLSearchParams(search).get('ui');
  if (isVariant(requested)) return { variant: requested, persist: requested };
  return { variant: isVariant(stored) ? stored : 'classic', persist: null };
}

function readStorage(storage, key) {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

let controller = null;

/**
 * Applies the variant to the root element and imports the D entry (`load`) the first
 * time D becomes active. The classic variant touches nothing and loads nothing.
 * `setUiVariant()` (the look switches) changes it later without a reload; `unload` takes D down.
 * `load` and `unload` may return a promise that settles once that look is drawn; `set()` hands
 * it on, so the switch animation can wait for it. `preload` fetches the D entry ahead of a switch.
 */
export function startUiVariant({
  location = globalThis.location,
  storage = globalThis.localStorage,
  document = globalThis.document,
  reload = () => globalThis.location?.reload(),
  load,
  unload,
  preload,
} = {}) {
  const resolved = resolveUiVariant({
    search: location?.search ?? '',
    stored: readStorage(storage, UI_VARIANT_STORAGE_KEY),
  });
  let { variant } = resolved;
  if (resolved.persist) {
    try { storage?.setItem(UI_VARIANT_STORAGE_KEY, resolved.persist); } catch { /* The choice lasts for this page only. */ }
  }

  const root = document.documentElement;
  let loaded = false;
  let drawn = Promise.resolve();
  const apply = () => {
    const active = variant === 'd';
    root.classList.toggle('theme-d', active);
    root.classList.toggle('d-active', active);
    if (active && !loaded) {
      loaded = true;
      drawn = Promise.resolve(load?.());
    }
  };
  apply();

  controller = {
    variant,
    current: () => variant,
    active: () => variant === 'd',
    preload: () => { if (variant !== 'd') preload?.(); },
    set(next) {
      if (!isVariant(next)) return Promise.resolve();
      variant = next;
      try { storage?.setItem(UI_VARIANT_STORAGE_KEY, next); } catch { /* The choice lasts for this page only. */ }
      const leaving = next === 'classic' && loaded;
      if (leaving && unload) loaded = false;
      apply();
      if (!leaving) return next === 'd' ? drawn : Promise.resolve();
      // D takes its stage and shell down itself; without that hook a reload is the clean way out
      // (the hash keeps the screen).
      if (unload) return Promise.resolve(unload());
      reload();
      return Promise.resolve();
    },
  };
  return controller;
}

/** The variant this page shows now ('classic' before startUiVariant runs). */
export const currentUiVariant = () => controller?.current() ?? 'classic';

/**
 * Switches the variant live and remembers it on this device. The promise settles once the new look
 * is drawn (signed in) — before sign-in D waits for the account, so callers there must not wait on it.
 */
export function setUiVariant(variant) {
  return controller?.set(variant) ?? Promise.resolve();
}

/** Fetches the new look's code ahead of a switch (hover or focus on "New look"); classic only. */
export function preloadUiVariant() {
  controller?.preload();
}
