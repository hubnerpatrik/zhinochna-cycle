import { escapeHtml, gardenSprig } from "./view-utils.js";
import { makeSheetDialog } from '../ui/sheet-dialog.js';
import { prepareProfilePhoto, isStoredProfilePhoto } from '../profile-photo.js';
import { mountLanguagePicker, setText } from '../i18n.js';

// Device preferences under My Profile: the Variant D preview switch, plus language and sign-out,
// which Variant D shows here because its frame has no classic header (`.d-only`).
function preferencesMarkup({ variant }) {
  return `
        <section class="screen-card profile-preferences" aria-label="Variant D preview" data-i18n-aria-label="Variant D preview">
          <label class="variant-switch">
            <input type="checkbox" role="switch" id="uiVariantSwitch"${variant === 'd' ? ' checked' : ''}>
            <span data-i18n>Variant D preview</span>
          </label>
          <p class="field-hint" data-i18n>Desktop only, at least 1024 px wide. Applies to this device only.</p>
          <div class="profile-account d-only">
            <details class="language-picker"></details>
            <button type="button" class="btn secondary" id="profileSignOutBtn" data-i18n>Sign out</button>
          </div>
        </section>`;
}

function bindPreferences(container, { onVariantChange }) {
  container.querySelector('#uiVariantSwitch')?.addEventListener('change', event => onVariantChange?.(event.target.checked ? 'd' : 'classic'));
  mountLanguagePicker(container.querySelector('.profile-account .language-picker'));
  const signOut = container.querySelector('#profileSignOutBtn');
  // The header's sign-out owns the session flow (bootstrap.js); local preview has none.
  const headerSignOut = globalThis.document?.getElementById('signOutBtn');
  if (!headerSignOut) signOut?.remove();
  else signOut?.addEventListener('click', () => headerSignOut.click());
}

// The profile holds account identity only; measurement settings are stored with each map.
function readProfile(container) {
  return {
    name: container.querySelector("[name='name']")?.value ?? "",
    consultantName: container.querySelector("[name='consultantName']")?.value ?? "",
  };
}

export function renderProfileScreen(container, {
  title,
  subtitle,
  profile,
  submitLabel,
  onSave,
  preferences = null,
}) {
  let photo = isStoredProfilePhoto(profile.photo) ? profile.photo : '';
  let photoGeneration = 0;
  let processingPhoto = false;
  container.innerHTML = `
    <section class="screen screen-form" aria-label="${escapeHtml(title)}" data-i18n-aria-label="${escapeHtml(title)}">
      <div class="screen-shell">
        <div class="screen-hero">
          ${gardenSprig()}
          <h2> <span data-i18n>${escapeHtml(title)}</span></h2>
          <p> <span data-i18n>${escapeHtml(subtitle)}</span></p>
        </div>

        <form class="screen-card screen-form-card profile-editor-card" id="profileScreenForm">
          <div class="profile-editor-layout">
            <div class="profile-fields">
              <div class="modal-section">
                <div class="input-label" data-i18n>Name</div>
                <input name="name" type="text" placeholder="Name" data-i18n-placeholder="Name" value="${escapeHtml(profile.name)}">
              </div>

              <div class="modal-section">
                <div class="input-label" data-i18n>Consultant name</div>
                <input name="consultantName" type="text" placeholder="Consultant name" data-i18n-placeholder="Consultant name" value="${escapeHtml(profile.consultantName)}">
              </div>

              <p class="field-hint" data-i18n>Measurement time, method and age are set for each map when you create it.</p>

              <div class="modal-actions screen-actions">
                <button type="submit" class="btn primary"> <span data-i18n>${escapeHtml(submitLabel)}</span></button>
              </div>
            </div>

            <aside class="profile-photo-control" aria-label="Profile photo" data-i18n-aria-label="Profile photo">
              <button type="button" id="profilePhotoActions" class="profile-photo-placeholder" aria-label="Profile photo" data-i18n-aria-label="Profile photo" aria-haspopup="dialog" aria-controls="profilePhotoDialog">
                <img class="profile-photo-image" alt="Profile photo" data-i18n-alt="Profile photo" ${photo ? `src="${escapeHtml(photo)}"` : 'hidden'}>
                <svg viewBox="0 0 96 96" aria-hidden="true">
                  <circle cx="48" cy="35" r="17"></circle>
                  <path d="M18 84c2-19 14-30 30-30s28 11 30 30"></path>
                </svg>
              </button>
              <input id="profilePhotoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
              <p id="profilePhotoStatus" role="status" aria-live="polite"></p>
              <dialog id="profilePhotoDialog" class="map-dialog profile-photo-dialog" aria-labelledby="profilePhotoTitle">
                <h2 id="profilePhotoTitle" data-i18n>Profile photo</h2>
                <p data-i18n>JPG, PNG or WebP · up to 10 MB. Saved as a small square JPG.</p>
                <button type="button" class="btn primary" id="profilePhotoChoose" data-i18n>Choose photo</button>
                <button type="button" class="btn secondary" id="profilePhotoRemove" data-i18n>Remove photo</button>
                <button type="button" class="btn secondary" id="profilePhotoClose" data-i18n>Close</button>
              </dialog>
            </aside>
          </div>
        </form>
        ${preferences ? preferencesMarkup(preferences) : ''}
      </div>
    </section>
  `;

  const form = container.querySelector("#profileScreenForm");
  if (!form) return;
  if (preferences) bindPreferences(container, preferences);
  const photoImage = container.querySelector('.profile-photo-image');
  const placeholder = container.querySelector('.profile-photo-placeholder svg');
  const removePhoto = container.querySelector('#profilePhotoRemove');
  const fileInput = container.querySelector('#profilePhotoFile');
  const photoStatus = container.querySelector('#profilePhotoStatus');
  const submit = form.querySelector('[type="submit"]');
  const photoDialog = container.querySelector('#profilePhotoDialog');
  const photoActions = container.querySelector('#profilePhotoActions');
  makeSheetDialog(photoDialog);
  photoActions.onclick = () => photoDialog.showModal();
  container.querySelector('#profilePhotoClose').onclick = () => photoDialog.close();
  photoDialog.addEventListener('close', () => photoActions.focus({ preventScroll: true }));
  container.querySelector('#profilePhotoChoose').onclick = () => { photoDialog.close(); fileInput.click(); };
  const updatePhoto = () => {
    photoImage.hidden = !photo;
    if (photo) photoImage.src = photo;
    else photoImage.removeAttribute('src');
    placeholder.classList.toggle('has-profile-photo', Boolean(photo));
    removePhoto.disabled = !photo && !processingPhoto;
    submit.disabled = processingPhoto;
  };
  updatePhoto();
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const generation = ++photoGeneration;
    processingPhoto = true;
    setText(photoStatus, 'Preparing photo…');
    updatePhoto();
    try {
      const prepared = await prepareProfilePhoto(file);
      if (generation !== photoGeneration || container.querySelector('#profileScreenForm') !== form) return;
      photo = prepared;
      setText(photoStatus, 'Photo ready. Save your profile to keep it.');
    } catch (error) {
      if (generation !== photoGeneration || container.querySelector('#profileScreenForm') !== form) return;
      setText(photoStatus, error.message);
    } finally {
      if (generation === photoGeneration && container.querySelector('#profileScreenForm') === form) {
        processingPhoto = false;
        fileInput.value = '';
        updatePhoto();
      }
    }
  });
  removePhoto.addEventListener('click', () => {
    photoDialog.close();
    ++photoGeneration;
    processingPhoto = false;
    photo = '';
    fileInput.value = '';
    setText(photoStatus, 'Photo removed. Save your profile to keep the change.');
    updatePhoto();
  });
  form?.addEventListener("submit", event => {
    event.preventDefault();
    if (!processingPhoto) onSave?.({ ...readProfile(container), photo });
  });

}
