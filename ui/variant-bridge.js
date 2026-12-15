// ui/variant-bridge.js — lets an optional variant shell (Variant D) follow the classic app.
// ─────────────────────────────────────────────
// The app provides a host (navigation and the current route); the lazily loaded shell
// attaches itself. Either may come first. Classic pages never attach a shell, so every
// call here is a no-op for them.

let host = null;
let shell = null;

/** Called by app.js once the router exists. */
export function provideShellHost(value) {
  host = value;
  shell?.connect(host);
}

/** Called by the variant entry when it mounts its shell ({ connect(host), update() }). */
export function attachShell(value) {
  shell = value;
  if (host) shell.connect(host);
}

/** True while the variant shell shows its own stage (the D flower) over the classic panels. */
export function shellCoversStage() {
  return Boolean(shell?.coversStage?.());
}

/** The shown route or the active map changed. */
export function notifyShell() {
  shell?.update();
}
