// garden/spring/profile-dialog.js — "My Profile" as a modal over the garden.
// ─────────────────────────────────────────────
// The title menu's PROFILE opens it (Patrik, 2026-12-21). It reuses the classic profile editor
// (views/profile.js: name, consultant, photo) and the classic save path (store.saveProfile),
// restyled as a paper sheet in styles/spring/hud.css. The new-look switch is left out: the
// garden's Settings already offers "Classic view".
//
// createProfileDialog(host) → { open() }

import { t } from '../../i18n.js';
import { store } from '../../store.js';
import { renderProfileScreen } from '../../views/profile.js';
import { showToast } from './day-dialogs.js';

export function createProfileDialog(host) {
  const dialog = document.createElement('dialog');
  dialog.className = 'gs-hud-popover gs-profile';
  dialog.setAttribute('aria-label', t('My Profile'));
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'g-focus gs-profile-dialog-close';
  close.textContent = t('Close');
  const body = document.createElement('div');
  body.className = 'gs-profile-dialog-body';
  dialog.append(close, body);
  host.append(dialog);

  function hide() {
    if (!dialog.open || dialog.dataset.state === 'closed') return;
    dialog.dataset.state = 'closed';
    // The pop-out runs 150 ms; then the dialog leaves the top layer and focus returns.
    window.setTimeout(() => { if (dialog.dataset.state === 'closed') dialog.close(); }, 150);
  }

  close.addEventListener('click', hide);
  dialog.addEventListener('cancel', event => {
    // Esc inside the nested photo dialog closes only that one.
    if (event.target !== dialog) return;
    event.preventDefault();
    hide();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) hide(); });

  function save(profile) {
    try {
      store.saveProfile(profile);
    } catch {
      showToast(host, 'Changes could not be saved. Please try again.', { error: true });
      return;
    }
    hide();
    showToast(host, 'Profile saved ✓');
  }

  return {
    open() {
      if (dialog.open && dialog.dataset.state === 'open') return;
      // Fresh each time, so it always shows the stored profile.
      renderProfileScreen(body, {
        title: 'My Profile',
        subtitle: 'Manage your name, consultant and profile photo.',
        profile: store.getProfile(),
        submitLabel: 'Save profile',
        onSave: save,
      });
      dialog.dataset.state = 'open';
      if (!dialog.open) dialog.showModal();
      body.querySelector('input[name="name"]')?.focus();
    },
  };
}
