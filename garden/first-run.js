// garden/first-run.js — which app routes the garden draws, and when it welcomes a new user.
// ─────────────────────────────────────────────
// The garden is the whole app in D: its title screen is Home, its line of flowers is My Maps,
// and the first profile setup is a welcome sheet over the title screen (the router keeps every
// route on profile-setup until a profile is saved). Pure, so tests run without a DOM.

/** The garden draws every route once the router has one. */
export const gardenShowsRoute = route => Boolean(route?.screen);

/** The router holds a new user on profile-setup; the garden answers with its welcome sheet. */
export const isProfileSetup = route => route?.screen === 'profile-setup';
