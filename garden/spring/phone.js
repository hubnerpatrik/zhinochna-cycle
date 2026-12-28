// garden/spring/phone.js — what a phone adds to the new look (Patrik, 2026-12-28).
// ─────────────────────────────────────────────
// Small adapters over the browser's phone features, each a no-op where the feature is missing:
//
// - Share sheet (Web Share with files): an exported map goes straight to mail, a chat or Drive.
//   Only formats the phone accepts are offered. The share carries the file alone, no title or text,
//   so nothing about health shows in the share sheet beyond the file name the person gave the map.
// - Install (Add to Home Screen): Android hands over a beforeinstallprompt event; index.html keeps
//   one that fires before the garden loads (window.__cycleInstallPrompt). iPhones have no prompt,
//   so Settings explains Safari's Share → Add to Home Screen instead.
// - Launch shortcut: the manifest's "Today" shortcut opens /?go=today; the garden opens today's
//   day and removes the parameter so a reload or a shared address stays plain.
// - Status bar colour: <meta name="theme-color"> follows the garden's dark or light look.
//
// The haptics live in haptics.js.

export const LAUNCH_PARAM = 'go';
const LAUNCH_ACTIONS = new Set(['today']);

/** The formats (keys of mimeTypes) whose files this phone's share sheet takes. */
export function shareableFormats(mimeTypes, nav = globalThis.navigator) {
  if (typeof nav?.share !== 'function' || typeof nav?.canShare !== 'function' || typeof File !== 'function') return [];
  return Object.entries(mimeTypes).filter(([format, type]) => {
    try { return nav.canShare({ files: [new File([''], `map.${format}`, { type })] }); } catch { return false; }
  }).map(([format]) => format);
}

/** Opens the share sheet with one file. → 'shared' | 'cancelled'; other failures throw. */
export async function shareFile({ contents, mimeType, filename }, nav = globalThis.navigator) {
  const file = new File([contents], filename, { type: mimeType });
  try {
    await nav.share({ files: [file] });
    return 'shared';
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled';
    throw error;
  }
}

/** The browser's install prompt, kept until Settings uses it. */
export function createInstallOffer(win = globalThis.window) {
  let deferred = win?.__cycleInstallPrompt ?? null;
  const installed = () => Boolean(win?.matchMedia?.('(display-mode: standalone)')?.matches || win?.navigator?.standalone);
  win?.addEventListener?.('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
  });
  win?.addEventListener?.('appinstalled', () => { deferred = null; });
  return {
    installed,
    available: () => Boolean(deferred) && !installed(),
    /** iPhone and iPad Safari: no prompt exists, Share → Add to Home Screen does it. */
    needsSafariSteps() {
      const nav = win?.navigator;
      const ios = /iPad|iPhone|iPod/.test(nav?.userAgent ?? '') || (nav?.platform === 'MacIntel' && nav?.maxTouchPoints > 1);
      return ios && !installed();
    },
    async prompt() {
      const event = deferred;
      if (!event) return 'unavailable';
      deferred = null;
      if (win) win.__cycleInstallPrompt = null;
      event.prompt();
      try { return (await event.userChoice)?.outcome ?? 'dismissed'; } catch { return 'dismissed'; }
    },
  };
}

/** 'today' when the app was opened from the home-screen shortcut, otherwise null. */
export function readLaunchAction(search = globalThis.location?.search ?? '') {
  const action = new URLSearchParams(search).get(LAUNCH_PARAM);
  return LAUNCH_ACTIONS.has(action) ? action : null;
}

/** The current address without the launch parameter. */
export function launchUrlWithout({ pathname, search, hash }) {
  const params = new URLSearchParams(search);
  params.delete(LAUNCH_PARAM);
  const rest = params.toString();
  return `${pathname}${rest ? `?${rest}` : ''}${hash}`;
}

/** Runs the shortcut's action once and cleans the address (history state is kept). */
export function takeLaunchAction(actions, win = globalThis.window) {
  const action = readLaunchAction(win?.location?.search);
  if (!action) return null;
  try { win.history.replaceState(win.history.state, '', launchUrlWithout(win.location)); } catch { /* The address stays. */ }
  actions[action]?.();
  return action;
}

/** The status bar colour of each garden look; null = the classic manifest colour. */
const THEME_COLORS = Object.freeze({ dark: '#121016', light: '#f6f2e9' });
const CLASSIC_THEME_COLOR = '#f7f3f0';

export function themeColorFor(theme) {
  return THEME_COLORS[theme] ?? CLASSIC_THEME_COLOR;
}

export function applyThemeColor(theme, doc = globalThis.document) {
  doc?.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', themeColorFor(theme));
}
