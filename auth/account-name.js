// auth/account-name.js — the name typed at sign-up, offered once in the first profile setup.
// Held in memory only; the profile is still saved by the user, never by sign-in.

let accountName = '';

/** bootstrap.js records the signed-in account's name (Neon Auth user.name). */
export function rememberAccountName(name) {
  accountName = typeof name === 'string' ? name.trim() : '';
}

/** The profile with an empty name filled from the account; anything already typed wins. */
export function withAccountName(profile) {
  if (!accountName || profile?.name) return profile;
  return { ...profile, name: accountName };
}
