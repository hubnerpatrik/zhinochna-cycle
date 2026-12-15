// garden/index.js — lazy entry of Variant D (Fantazie), imported only while D is active.
// ─────────────────────────────────────────────
// It mounts the desktop shell (title band, view tabs, hub menu, keyboard shortcuts);
// the month flower and garden arrive in later phases. Its JS and CSS are a separate
// chunk, so the classic app never downloads any of it.

import '../styles/d-index.css';
import { dFontPreloads } from '../ui-variant.js';
import { attachShell } from '../ui/variant-bridge.js';
import { mountDShell } from '../shell/d-shell.js';

const LANGUAGE_STORAGE_KEY = 'cycle-app-language';
// One sample per critical face; loading them uses the preloads from index.html.
const CRITICAL_FACES = ['400 1em "D Alegreya"', '900 1em "D Playfair Display"'];

function storedLanguage(storage) {
  try { return storage?.getItem(LANGUAGE_STORAGE_KEY) ?? null; } catch { return null; }
}

/** Starts Variant D for this page. Returns the critical font files it warmed. */
export function startGarden({ document = globalThis.document, storage = globalThis.localStorage } = {}) {
  const sample = storedLanguage(storage) === 'uk' ? 'Квітень' : 'Květen';
  CRITICAL_FACES.forEach(face => document.fonts?.load(face, sample).catch(() => {}));
  attachShell(mountDShell({ document }));
  return dFontPreloads(storedLanguage(storage));
}
