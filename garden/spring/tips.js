// garden/spring/tips.js — first-run tips: a short card the first time each scene opens.
// ─────────────────────────────────────────────
// Patrik (2026-12-23): pop-up windows like a tutorial that say what is what the first time the
// app is opened; they can be switched off in Settings. One paper card per scene (title, garden,
// month, day, chart) with at most three tips, Next / Got it and "Skip tips". It never covers an
// open dialog, never takes the focus away from the garden and blocks nothing: the garden works
// underneath. Seen scenes and the on/off switch are a device preference in localStorage, never
// account data. Texts explain the controls only (an educational tool: no fertility advice).
//
// tipsPreference(storage) → { enabled(), setEnabled(on), shouldShow(scene), markSeen(scene) }
// createTips(host, { storage }) → { sceneChanged(scene), setEnabled(on), enabled(), destroy() }

import { t } from '../../i18n.js';

export const TIPS_STORAGE_KEY = 'cycle-garden-tips';

/** The tips of each scene, in the order the scenes are usually met. English source strings. */
export const GARDEN_TIPS = Object.freeze({
  title: {
    title: 'Welcome to Cycle Garden',
    steps: ['Garden opens your maps, Today opens today\'s record and Profile your details.'],
  },
  garden: {
    title: 'Your garden',
    steps: [
      'Each flower is one of your maps. Click a flower to open it.',
      'Edit by a flower renames, closes or deletes the map; the + flower starts a new one.',
      'The top bar has import & export, What\'s new, the language and the way back to Classic view.',
    ],
  },
  month: {
    title: 'A month',
    steps: [
      'The flower is one month of the map: each petal is one day, numbered by the day of the cycle.',
      'The marks on a petal are your own records, as in the classic legend: menstruation, spotting, fertile day, influence factors, sex and additional symptoms. The ring at a petal\'s tip is today.',
      'Click a petal to record that day. The wheel or the arrow keys walk the days, past the last petal into the next or previous month; the dated ink tags at the flower\'s ends are the neighbouring months\' days. Graph opens the temperature chart.',
    ],
  },
  day: {
    title: 'A day',
    steps: [
      'Fill in what you observed and press Save. Leaving with unsaved changes asks first.',
      'Previous and Next move to the neighbouring days, also into the next or previous month. BBT, mucus and cervix markers are set on the chart.',
    ],
  },
  chart: {
    title: 'The chart',
    steps: [
      'The chart shows one whole cycle; the arrows under the title step to the previous or next cycle.',
      'Click a day to see everything recorded for it.',
      'The chart\'s tools set coverlines, markers, crossed cells and fertile days.',
    ],
  },
});

/** The device preference: on unless switched off; which scenes' tips were already read. */
export function tipsPreference(storage) {
  let state = { off: false, seen: [] };
  try {
    const saved = JSON.parse(storage?.getItem(TIPS_STORAGE_KEY) ?? 'null');
    if (saved && typeof saved === 'object') {
      state = { off: saved.off === true, seen: Array.isArray(saved.seen) ? saved.seen.filter(s => typeof s === 'string') : [] };
    }
  } catch { /* A broken or blocked value means fresh tips. */ }
  const save = () => {
    try { storage?.setItem(TIPS_STORAGE_KEY, JSON.stringify(state)); } catch { /* Kept for this visit. */ }
  };
  return {
    enabled: () => !state.off,
    setEnabled(on) {
      // Switching them on again starts over, so every scene explains itself once more.
      state = on ? { off: false, seen: [] } : { ...state, off: true };
      save();
    },
    shouldShow: scene => !state.off && Object.hasOwn(GARDEN_TIPS, scene) && !state.seen.includes(scene),
    markSeen(scene) {
      if (state.seen.includes(scene)) return;
      state = { ...state, seen: [...state.seen, scene] };
      save();
    },
  };
}

function readStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

// The scene's own entrance runs first; the card follows once it has landed.
const SETTLE_MS = 1700;
const RETRY_MS = 1200;

export function createTips(host, { storage = readStorage() } = {}) {
  const preference = tipsPreference(storage);
  const reduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  let timer = 0;
  let card = null;
  let current = null;

  function remove() {
    if (!card) return;
    const leaving = card;
    card = null;
    current = null;
    leaving.dataset.state = 'closed';
    window.setTimeout(() => leaving.remove(), reduced() ? 0 : 160);
  }

  function finish(scene) {
    preference.markSeen(scene);
    remove();
  }

  function show(scene) {
    if (!preference.shouldShow(scene) || host.hidden) return;
    // Never over an open dialog (the first profile setup, a sheet): wait until it is closed.
    if (document.querySelector('dialog[open]')) {
      timer = window.setTimeout(() => show(scene), RETRY_MS);
      return;
    }
    remove();
    const { title, steps } = GARDEN_TIPS[scene];
    let index = 0;
    current = scene;
    card = el('aside', 'gs-tip', host);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'false');
    card.setAttribute('aria-labelledby', 'gs-tip-title');
    const kicker = el('p', 'gs-tip-kicker', card);
    el('h2', 'gs-tip-title', card, t(title)).id = 'gs-tip-title';
    const text = el('p', 'gs-tip-text', card);
    text.setAttribute('aria-live', 'polite');
    const actions = el('div', 'gs-tip-actions', card);
    const skip = el('button', 'g-focus gs-tip-skip', actions, t('Skip tips'));
    skip.type = 'button';
    const next = el('button', 'g-focus gs-sheet-btn gs-sheet-btn--primary gs-tip-next', actions);
    next.type = 'button';
    const nextLabel = el('span', null, next);

    function paint() {
      kicker.textContent = steps.length > 1 ? `${t('Tip')} ${index + 1} / ${steps.length}` : t('Tip');
      text.textContent = t(steps[index]);
      nextLabel.textContent = t(index < steps.length - 1 ? 'Next tip' : 'Got it');
    }
    paint();
    next.addEventListener('click', () => {
      if (index < steps.length - 1) { index += 1; paint(); return; }
      finish(scene);
    });
    skip.addEventListener('click', () => { preference.setEnabled(false); remove(); });
    // Esc inside the card closes it (the stage would take it as "back").
    card.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      finish(scene);
    });
    card.dataset.state = 'open';
  }

  return {
    /** A scene became current: drop the other scene's card and offer this one's after it lands. */
    sceneChanged(scene) {
      window.clearTimeout(timer);
      if (current && current !== scene) remove();
      if (!preference.shouldShow(scene)) return;
      timer = window.setTimeout(() => show(scene), reduced() ? 300 : SETTLE_MS);
    },
    enabled: () => preference.enabled(),
    setEnabled(on) {
      preference.setEnabled(on);
      if (!on) remove();
    },
    destroy() {
      window.clearTimeout(timer);
      card?.remove();
    },
  };
}
