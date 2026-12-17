// auth/d-entry.js — how the sign-in lifecycle hands over to Variant D. Pure.
// ─────────────────────────────────────────────
// The D chunk imports the singleton `store`, which reads its persistence when it is first
// imported. It must therefore load only after bootstrap.js has chosen the signed-in account's
// storage, never at page start (that would bind the store to an empty, anonymous namespace).

/** A one-shot gate: `ready` resolves once `release()` is called. */
export function createStoreGate() {
  let release = () => {};
  const ready = new Promise(resolve => { release = resolve; });
  return { ready, release };
}

/** Wraps `load` so it runs only after `ready`. */
export const gatedLoad = (ready, load) => () => ready.then(load);

/** Signed-out visitors of Variant D (desktop) land on its painted sign-in, not the classic welcome page. */
export const landingMode = (mode, dDesktop) => (mode === 'welcome' && dDesktop ? 'sign-in' : mode);
