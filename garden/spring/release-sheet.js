// garden/spring/release-sheet.js — "What's new" as a paper sheet over the garden.
// ─────────────────────────────────────────────
// Patrik (2026-12-23): What's new must be in the new look too, with a picture of the release and
// a link to the changelog. The content is the classic dialog's (release-notes.js), and so is the
// read state: reading the notes in either look clears the unread mark in both.
//
// createReleaseSheet(host, { storage, onChange }) → { open({ back }?), isUnread() }
//   open() resolves once the sheet is gone: SHEET_BACK after Back (opened from Settings with
//   back: true, sheet-back.js), otherwise null
//   onChange() runs whenever the unread state changes (the HUD shows or hides its mark).

import { t } from '../../i18n.js';
import { currentRelease, isNewRelease, RELEASE_SEEN_KEY, releasePreference } from '../../release-notes.js';
import { SHEET_BACK, leaveLabel } from './sheet-back.js';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

function readStorage() {
  try { return globalThis.localStorage; } catch { return null; /* Blocked storage: read state lasts this session. */ }
}

function link(parent, href, text) {
  const anchor = el('a', 'g-focus gs-release-link', parent, text);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

export function createReleaseSheet(host, { storage = readStorage(), onChange = () => {} } = {}) {
  const preference = releasePreference(storage);
  let unread = preference.isUnread();

  const dialog = el('dialog', 'gs-sheet gs-release', host);
  dialog.setAttribute('aria-labelledby', 'gs-release-title');
  el('p', 'gs-sheet-label gs-release-version', dialog, `${t('Version')} ${currentRelease.version}`);
  el('h2', 'gs-sheet-title', dialog, t("What's new")).id = 'gs-release-title';

  const image = currentRelease.image;
  if (image) {
    const figure = el('figure', 'gs-release-figure', dialog);
    const picture = el('img', 'gs-release-image', figure);
    // Fetched only when the sheet opens: most visits never open it.
    picture.loading = 'lazy';
    picture.decoding = 'async';
    picture.width = image.width;
    picture.height = image.height;
    picture.alt = t(image.alt);
    picture.dataset.src = image.src;
  }

  const list = el('ul', 'gs-release-list', dialog);
  currentRelease.changes.forEach(change => el('li', null, list, t(change)));

  const links = el('p', 'gs-release-links', dialog);
  link(links, currentRelease.changelogUrl, t('Changelog'));
  link(links, currentRelease.githubUrl, t('Full release notes on GitHub'));

  const actions = el('div', 'gs-sheet-actions', dialog);
  const close = el('button', 'g-focus gs-sheet-btn gs-sheet-btn--primary', actions);
  close.type = 'button';
  const closeLabel = el('span', null, close, t('Close'));
  // SHEET_BACK while Settings opened the sheet (Close goes back there), else null.
  let backTo = null;
  let resolveClosed = () => {};
  close.addEventListener('click', () => hide(backTo));

  function markRead() {
    preference.dismiss();
    if (!unread) return;
    unread = false;
    onChange();
  }

  function hide(outcome = null) {
    if (!dialog.open || dialog.dataset.state === 'closed') return;
    dialog.dataset.state = 'closed';
    const resolve = resolveClosed;
    resolveClosed = () => {};
    // The pop-out runs 150 ms; then the dialog leaves the top layer and focus returns.
    window.setTimeout(() => {
      if (dialog.dataset.state === 'closed') dialog.close();
      resolve(outcome);
    }, 150);
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); hide(backTo); });
  dialog.addEventListener('click', event => { if (event.target === dialog) hide(); });
  // Read in another tab (either look): the mark goes here too.
  globalThis.addEventListener?.('storage', event => {
    if (event.key !== RELEASE_SEEN_KEY || !unread || isNewRelease(currentRelease.version, event.newValue)) return;
    unread = false;
    onChange();
  });

  return {
    open({ back = false } = {}) {
      markRead();
      if (dialog.open && dialog.dataset.state === 'open') return Promise.resolve(null);
      backTo = back ? SHEET_BACK : null;
      closeLabel.textContent = t(leaveLabel(back, 'Close'));
      const picture = dialog.querySelector('.gs-release-image');
      if (picture && !picture.src) picture.src = picture.dataset.src;
      dialog.dataset.state = 'open';
      if (!dialog.open) dialog.showModal();
      close.focus();
      return new Promise(resolve => { resolveClosed = resolve; });
    },
    isUnread: () => unread,
  };
}
