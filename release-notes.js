// Update together with package.json when preparing a release. Keep copy user-facing.
export const currentRelease = {
  version: '0.20.2',
  githubUrl: 'https://github.com/hubnerpatrik/zhinochna-cycle/releases',
  // The full list of changes, linked from What's new in both looks.
  changelogUrl: 'https://github.com/hubnerpatrik/zhinochna-cycle/blob/main/CHANGELOG.md',
  // A picture of the release, shown at the top of What's new (public/release/, keep it small).
  image: {
    src: '/release/new-look.webp',
    width: 1200,
    height: 750,
    alt: 'The new look: a garden with one flower for each map',
  },
  changes: [
    "Cycle Garden, a new look: each map is a flower and each petal is one day. Try it with the New look button; Classic view brings you back at any time.",
    "In the garden you record a day right on its petal, and the temperature chart shows one whole cycle.",
    "Both looks share the same maps, records and exports, so you can switch whenever you like.",
  ],
};
export const RELEASE_SEEN_KEY = 'cycle-release-notes-seen';
const VERSION_COMPONENT_COUNT = 3;
export function isNewRelease(version, seen) {
  if (!/^\d+\.\d+\.\d+$/.test(seen || '')) return true;
  const current = version.split('.').map(Number), previous = seen.split('.').map(Number);
  for (let index = 0; index < VERSION_COMPONENT_COUNT; index++) {
    if (current[index] !== previous[index]) return current[index] > previous[index];
  }
  return false;
}
export function releasePreference(storage, release = currentRelease) {
  let seen;
  try { seen = storage?.getItem(RELEASE_SEEN_KEY); } catch { /* Storage can be blocked. */ }
  return {
    isUnread: () => isNewRelease(release.version, seen),
    dismiss() {
      if (isNewRelease(release.version, seen)) seen = release.version;
      try { storage?.setItem(RELEASE_SEEN_KEY, seen); } catch { /* Still dismiss for this session. */ }
    },
  };
}
