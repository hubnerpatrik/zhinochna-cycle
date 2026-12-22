import { currentRelease } from '../release-notes.js';
import { homeMarkup } from './home.js';

// The signed-in menu screen is the home page: an introduction to the app, not a set of shortcuts.
// The header and the phone tab bar navigate; translation happens through the i18n DOM observer.
// The one control on it is the new-look switch (preferences), so the look is changed from Home.
export function renderMenuView(container, { preferences = null } = {}) {
  container.innerHTML = homeMarkup({
    variant: 'member',
    version: currentRelease.version,
    changelogUrl: currentRelease.githubUrl,
    preferences,
  });
  container.querySelector('#homeVariantSwitch')
    ?.addEventListener('change', event => preferences?.onVariantChange?.(event.target.checked ? 'd' : 'classic'));
}
