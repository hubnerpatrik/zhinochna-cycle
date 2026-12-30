// garden/spring/profile-dialog.js — "My Profile" as a modal over the garden.
// ─────────────────────────────────────────────
// The title menu's PROFILE opens it (Patrik, 2026-12-21). It reuses the classic profile editor
// (views/profile.js: name, consultant, photo) and the classic save path (store.saveProfile),
// restyled as a paper sheet (gs-sheet, styles/spring/sheet.css + hud.css). The look is switched by the
// look-switch buttons (ui/look-switch.js), not from the profile.
//
// The same sheet welcomes a new user (openSetup): the classic first profile setup, with its
// title and "Save and continue", over the garden's title screen. The router keeps every route on
// profile-setup until the profile is saved, so this sheet has no Close; a language field stands in
// for the HUD's language menu, which the modal sheet covers.
//
// createProfileDialog(host) → { open(), openSetup({ onDone, onLanguage, draft }), draft() }

import { getLanguage, languages, t } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { store } from '../../store.js';
import { renderProfileScreen } from '../../views/profile.js';
import { withAccountName } from '../../auth/account-name.js';
import { showToast } from './day-dialogs.js';

export function createProfileDialog(host) {
  const dialog = document.createElement('dialog');
  dialog.className = 'gs-sheet gs-profile';
  dialog.setAttribute('aria-label', t('My Profile'));
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'g-focus gs-sheet-btn gs-profile-dialog-close';
  const closeLabel = document.createElement('span');
  closeLabel.textContent = t('Close');
  close.append(closeLabel);
  const body = document.createElement('div');
  body.className = 'gs-profile-dialog-body';
  dialog.append(close, body);
  host.append(dialog);

  // Set while the welcome sheet is up: it closes only by saving.
  let setup = null;

  function hide() {
    if (!dialog.open || dialog.dataset.state === 'closed') return;
    setup = null;
    dialog.dataset.state = 'closed';
    // The pop-out runs 150 ms; then the dialog leaves the top layer and focus returns.
    window.setTimeout(() => { if (dialog.dataset.state === 'closed') dialog.close(); }, 150);
  }

  close.addEventListener('click', hide);
  dialog.addEventListener('cancel', event => {
    // Esc inside the nested photo dialog closes only that one.
    if (event.target !== dialog) return;
    event.preventDefault();
    if (!setup) hide();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog && !setup) hide(); });

  function save(profile) {
    const done = setup?.onDone;
    try {
      store.saveProfile(profile);
    } catch {
      showToast(host, 'Changes could not be saved. Please try again.', { error: true });
      return;
    }
    hide();
    showToast(host, 'Profile saved ✓');
    done?.();
  }

  // What the visitor has typed so far (name, consultant), so a rebuilt sheet keeps it.
  function draft() {
    if (!dialog.open || dialog.dataset.state !== 'open') return null;
    const value = name => body.querySelector(`input[name="${name}"]`)?.value ?? '';
    return { name: value('name'), consultantName: value('consultantName') };
  }

  // A painted select (select-menu.js) of the app's languages, first in the welcome form.
  function addLanguageField(onLanguage) {
    const fields = body.querySelector('.profile-fields');
    if (!fields || !onLanguage) return;
    const field = document.createElement('div');
    field.className = 'modal-section gs-profile-language';
    const options = Object.entries(languages).map(([code, label]) =>
      `<option value="${code}" lang="${code}"${code === getLanguage() ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
    field.innerHTML = `<label><span class="input-label">${escapeHtml(t('Language'))}</span><select name="language">${options}</select></label>`;
    field.querySelector('select').addEventListener('change', event => onLanguage(event.target.value));
    fields.prepend(field);
  }

  function show({ title, subtitle, submitLabel, profile }) {
    // Fresh each time, so it always shows the stored profile.
    renderProfileScreen(body, { title, subtitle, profile, submitLabel, onSave: save });
    close.hidden = Boolean(setup);
    if (setup) addLanguageField(setup.onLanguage);
    dialog.dataset.state = 'open';
    styleSave();
    if (!dialog.open) dialog.showModal();
    // On a phone the keyboard would cover the sheet the moment it opens: the finger picks the field
    // (showModal has already focused the first control, Close or the language).
    if (!globalThis.matchMedia?.('(pointer: coarse)').matches) body.querySelector('input[name="name"]')?.focus();
  }

  // The classic editor's save button gets the shared sheet button look (views/profile.js stays as is).
  function styleSave() {
    const save = body.querySelector('.screen-actions .btn.primary');
    if (!save) return;
    save.classList.add('gs-sheet-btn', 'gs-sheet-btn--primary');
    if (!save.querySelector(':scope > span')) {
      const wrap = document.createElement('span');
      wrap.append(...save.childNodes);
      save.append(wrap);
    }
  }

  return {
    open() {
      if (setup || (dialog.open && dialog.dataset.state === 'open')) return;
      show({
        title: 'My Profile',
        subtitle: 'Manage your name, consultant and profile photo.',
        submitLabel: 'Save profile',
        profile: store.getProfile(),
      });
    },
    /** The first profile setup; onDone runs once the profile is saved. */
    openSetup({ onDone, onLanguage = null, draft: typed = null } = {}) {
      if (setup && dialog.open && dialog.dataset.state === 'open') return;
      setup = { onDone, onLanguage };
      show({
        title: 'Profile Setup',
        subtitle: 'Create your profile to get started.',
        submitLabel: 'Save and continue',
        profile: { ...withAccountName(store.getProfile()), ...typed },
      });
    },
    draft,
  };
}
