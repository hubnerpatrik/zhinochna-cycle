import { currentRelease } from '../release-notes.js';
import { homeMarkup } from './home.js';
import { switchLook } from '../ui/look-switch.js';

// The signed-in menu screen is the home page: an introduction to the app, not a set of shortcuts.
// The header and the phone tab bar navigate; translation happens through the i18n DOM observer.
// The one control on it is the way to the new look (preferences), so the look is changed from Home:
// the garden opens in a circle from the button.
export function renderMenuView(container, { preferences = null } = {}) {
  container.innerHTML = homeMarkup({
    variant: 'member',
    version: currentRelease.version,
    changelogUrl: currentRelease.githubUrl,
    lookSwitch: Boolean(preferences),
  });
  const button = container.querySelector('[data-look-switch]');
  if (!button) return;
  // Hover or focus fetches the garden's code, so the switch does not wait for the network.
  const warm = () => preferences.onPreload?.();
  button.addEventListener('pointerenter', warm, { once: true });
  button.addEventListener('focus', warm, { once: true });
  button.addEventListener('click', () => switchLook(() => preferences.onVariantChange?.('d'), { from: button }));
}
