// storage/cloud-status-feed.js — the cloud sync status for every view that shows it.
// ─────────────────────────────────────────────
// views/cloud-status.js fills the classic panel; Variant D covers that panel with its stage,
// so it subscribes here and shows warnings in its own look. The panel's actions (retry,
// download a backup, load the cloud version) are shared the same way.

const STATUS_MESSAGES = {
  loading: "Loading your cloud maps…",
  saved: "Saved to your account",
  saving: "Saving to your account…",
  pending: "Changes saved on this device. Waiting to sync…",
  error: "Cloud sync failed. Your changes remain on this device. Retry when connected.",
  conflict: "Maps changed on another device. Download your local backup, then load the cloud version.",
  "local-conflict": "Maps changed in another tab. Download your local backup, then reload.",
  "too-large": "Your maps exceed the cloud storage limit. Download a backup and reduce their size.",
  invalid: "Your account did not accept these maps. Download a backup and report the problem.",
};
const WARNING_STATES = ["error", "conflict", "local-conflict", "too-large", "invalid"];
const RETRY_STATES = ["error", "pending", "too-large", "invalid"];

/** Pure: the English message of a status and which actions it offers. */
export function cloudStatusInfo(state) {
  const warning = WARNING_STATES.includes(state);
  return {
    state,
    message: STATUS_MESSAGES[state] || STATUS_MESSAGES.error,
    warning,
    retry: RETRY_STATES.includes(state),
    reload: ["conflict", "local-conflict"].includes(state),
    backup: warning,
  };
}

const listeners = new Set();
let current = null;
let actions = {};

export function publishCloudStatus(state) {
  current = cloudStatusInfo(state);
  listeners.forEach(fn => fn(current));
}

/** Calls `fn` with the current status (if any) and on every change; returns the unsubscribe. */
export function subscribeCloudStatus(fn) {
  listeners.add(fn);
  if (current) fn(current);
  return () => listeners.delete(fn);
}

export function setCloudActions(value) {
  actions = { ...value };
}

/** { retry(), backup(), reload() } of the signed-in account; empty before sign-in. */
export const cloudActions = () => actions;
