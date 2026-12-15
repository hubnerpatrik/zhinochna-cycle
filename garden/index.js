// garden/index.js — lazy entry of Variant D (Fantazie), imported only while D is active.
// ─────────────────────────────────────────────
// It mounts the desktop shell (title band, `Zahrada · Graf`, account menu, keyboard) and the
// scene stage (garden, flower, day; the chart scene reuses the classic chart). Its JS and CSS
// are a separate chunk, so the classic app never downloads any of it.

import '../styles/d-index.css';
import { dFontPreloads } from '../ui-variant.js';
import { D_DESKTOP_QUERY } from '../core.js';
import { attachShell } from '../ui/variant-bridge.js';
import { mountDShell } from '../shell/d-shell.js';
import { createSceneStage } from './scenes.js';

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
  let host = null;
  const stage = createSceneStage({ document, getHost: () => host });
  const shell = mountDShell({ document, stage });
  const root = document.documentElement;
  const sceneOf = () => host?.currentView();
  attachShell({
    connect(value) { host = value; shell.connect(value); },
    update: () => shell.update(),
    // Every scene but the chart covers the classic calendar, rows and chart, so render() may skip them.
    coversStage: () => root.classList.contains('d-desktop') && host?.currentRoute()?.screen === 'active-map' && sceneOf() !== 'chart',
  });
  // Narrowing the window shows the classic panels again: draw them fresh.
  globalThis.matchMedia?.(D_DESKTOP_QUERY).addEventListener?.('change', () => {
    if (host?.currentRoute()?.screen === 'active-map') host.render?.();
  });
  return dFontPreloads(storedLanguage(storage));
}
