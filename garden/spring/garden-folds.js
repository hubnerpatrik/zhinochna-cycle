// garden/spring/garden-folds.js — which small gardens (years of older maps) are unfolded.
// ─────────────────────────────────────────────
// A device preference like the theme: it only changes how the garden line is shown, never the
// saved maps. Every year starts folded.

const KEY = 'cycle-garden-open-years';

function read(storage) {
  try {
    const value = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter(Number.isInteger).sort((a, b) => a - b) : [];
  } catch {
    return [];
  }
}

/** { get() → years unfolded, toggle(year) → years unfolded after the change } */
export function openYearsPreference(storage = globalThis.localStorage) {
  let years = read(storage);
  return {
    get: () => years,
    toggle(year) {
      years = years.includes(year) ? years.filter(y => y !== year) : [...years, year].sort((a, b) => a - b);
      try { storage?.setItem(KEY, JSON.stringify(years)); } catch { /* the line still works this visit */ }
      return years;
    },
  };
}
