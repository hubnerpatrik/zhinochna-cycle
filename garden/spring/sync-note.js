// garden/spring/sync-note.js — cloud sync warnings in the garden's look.
// ─────────────────────────────────────────────
// The classic status panel (views/cloud-status.js) sits under the stage, so a failed sync or a
// conflict with another device would go unseen. This note shows the same warnings and actions
// (storage/cloud-status-feed.js) on a paper slip at the top of the stage; quiet states hide it.

import { t } from '../../i18n.js';
import { cloudActions, subscribeCloudStatus } from '../../storage/cloud-status-feed.js';

const ACTIONS = [
  ['retry', 'Retry sync', actions => actions.retry?.()],
  ['backup', 'Download local backup', actions => actions.backup?.()],
  ['reload', 'Back up and load cloud version', actions => actions.reload?.()],
];

export function createSyncNote({ subscribe = subscribeCloudStatus, getActions = cloudActions } = {}) {
  const el = document.createElement('aside');
  el.className = 'gs-sync-note';
  el.hidden = true;
  el.setAttribute('role', 'alert');
  el.setAttribute('aria-label', t('Cloud storage'));
  const text = document.createElement('p');
  text.className = 'gs-sync-note-text';
  const row = document.createElement('div');
  row.className = 'gs-sync-note-actions';
  const buttons = ACTIONS.map(([key, label, run]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'g-focus gs-sheet-btn';
    const span = document.createElement('span');
    span.textContent = t(label);
    button.append(span);
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await run(getActions()); } catch { /* The panel reports the new status. */ }
      finally { button.disabled = false; }
    });
    row.append(button);
    return [key, button];
  });
  el.append(text, row);

  const unsubscribe = subscribe(info => {
    el.hidden = !info.warning;
    text.textContent = t(info.message);
    buttons.forEach(([key, button]) => { button.hidden = !info[key]; });
  });

  return { el, destroy: () => unsubscribe() };
}
