// auth/store-gate.js — how the sign-in lifecycle hands over to the lazily loaded Variant D chunk. Pure.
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
