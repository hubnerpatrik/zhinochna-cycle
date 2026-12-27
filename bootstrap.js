import { initializeLanguage } from "./i18n.js";
import { initializeHelp } from './ui/help.js';
import { configuredAuth } from "./auth/client.js";
import { authErrorFields, authErrorMessage, isEmailUnverified, readAuthCallback, verifiedUser } from "./auth/service.js";
import { configurePersistence, useAccountStorage } from "./storage/local-storage-adapter.js";
import { CloudStorageAdapter, DATA_REPAIRED_EVENT, createCloudTransport } from "./storage/cloud-storage-adapter.js";
import { setupCloudStatus } from "./views/cloud-status.js";
import { renderAuthView } from "./views/auth.js";
import { renderWelcomeView } from "./views/welcome.js";
import { setupFeedback, concealFeedback } from './ui/feedback.js';
import { FEEDBACK_ENABLED } from './feature-flags.js';
import { initializeFieldErrors } from './ui/field-errors.js';
import { currentUiVariant, setUiVariant, startUiVariant } from "./ui-variant.js";
import { switchLook } from "./ui/look-switch.js";
import { provideAccount } from "./ui/variant-bridge.js";
import { rememberAccountName } from "./auth/account-name.js";
import { createStoreGate, gatedLoad } from "./auth/store-gate.js";

const MAX_TIMER_DELAY_MS = 2_147_483_647;
const CLOUD_CHECK_INTERVAL_MS = 45_000;
const SESSION_CHECK_INTERVAL_MS = 60_000;

const root = document.getElementById("authRoot");
const app = document.getElementById("trackerApp");
// Vite removes this branch from production builds, even if the flag is set.
const developmentAccess = import.meta.env.DEV
  && import.meta.env.VITE_DEV_AUTH_BYPASS === "true"
  && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const callback = readAuthCallback(location.href);
let resetToken = callback.token;
let activeUserId = null;
let pendingCheck = false;
let signingOut = false;
let rememberedEmail = "";
let mode = "sign-in";
let auth;
let channel;
let expiryTimer;
let sessionEpoch = 0;
let mapModeBeforeLock = false;
let cloud;
let cloudReady;
let cloudUserId;

// Variant D is opt-in (?ui=d): its code and styles are a separate chunk that classic never loads.
// The chunk imports the singleton store, so it loads only once the account's storage is chosen.
const storeGate = createStoreGate();
let gardenLoaded = Promise.resolve(null);
// Each switch to D before sign-in queues a garden that starts once the account is chosen; a switch
// back to classic meanwhile drops it, so only the look chosen last starts.
let gardenWanted = 0;
const importGarden = gatedLoad(storeGate.ready, () => import("./garden/index.js"));
startUiVariant({
  load: () => {
    const wanted = ++gardenWanted;
    gardenLoaded = importGarden()
      .then(({ startGarden }) => wanted === gardenWanted ? startGarden() : null)
      .catch(error => { console.error("Variant D failed to load", error); return null; });
    return gardenLoaded;
  },
  // The switch to classic takes the garden down in place: no restart, the screen stays.
  unload: () => {
    gardenWanted++;
    return gardenLoaded.then(stop => stop?.());
  },
  preload: () => { importGarden().catch(() => { /* The switch loads it again. */ }); },
});
// The sign-in screens wear the garden's look while D is on: a small stylesheet of its own and a
// decorative stage behind the form (garden/auth-look.js touches no account data).
function wearAuthLook(options) {
  return Promise.all([
    import("./styles/spring/auth.css").catch(() => { /* The classic look stays. */ }),
    import("./garden/auth-look.js").then(({ mountAuthLook }) => mountAuthLook(options)).catch(() => { /* The plain paper stays. */ }),
  ]);
}
if (currentUiVariant() === "d") {
  void wearAuthLook();
}
initializeLanguage();
initializeHelp();
initializeFieldErrors();
if (!developmentAccess) {
  try { auth = configuredAuth(location.origin); } catch { auth = null; }
  try { channel = new BroadcastChannel("cycle-account-session"); } catch { /* Focus checks still work. */ }
}

// Hides the tracker. `keepDialogs` is for a brief cover (tab hidden, session recheck): open
// dialogs stay open under it (styles/auth.css hides them while locked), so a half-written cycle
// summary or a pending confirmation survives switching tabs. Showing a sign-in screen closes them.
function concealApp({ keepDialogs = false } = {}) {
  concealFeedback();
  if (!keepDialogs) document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  if (!app.classList.contains("hidden")) mapModeBeforeLock = document.body.classList.contains("mobile-map-active");
  app.classList.add("hidden");
  app.inert = true;
  document.body.classList.add("auth-locked");
  document.body.classList.remove("mobile-map-active");
}

function show(requestedMode, message = "", error = false, fieldErrors = []) {
  // The new look has no public home page: signed-out visitors start on sign-in.
  const modeName = requestedMode === "welcome" && currentUiVariant() === "d" ? "sign-in" : requestedMode;
  mode = modeName;
  concealApp();
  root.classList.remove("hidden");
  root.classList.toggle("is-welcome", modeName === "welcome");
  const onMode = (next, email) => {
    if (email !== undefined) rememberedEmail = email.trim();
    if (activeUserId) { location.replace("/"); return; }
    history.replaceState(null, "", `/#/${next}`);
    show(next);
  };
  // Before sign-in the look is switched right here too; the choice is kept on this device, so it
  // lasts through signing in. The other look opens in a circle from the button.
  const look = {
    target: currentUiVariant() === "d" ? "classic" : "d",
    onSwitch: (target, button) => switchLook(async () => {
      const typed = root.querySelector('[name="email"]')?.value;
      if (typed !== undefined) rememberedEmail = typed.trim();
      void setUiVariant(target); // D's garden itself waits for the account: only its sign-in look is awaited.
      if (target === "d") await wearAuthLook({ arrive: false });
      show(mode, message, error, fieldErrors);
    }, { from: button }),
  };
  if (modeName === "welcome") { renderWelcomeView(root, { onMode, look }); return; }
  renderAuthView(root, {
    mode, email: rememberedEmail, message, error, fieldErrors, look,
    onMode,
    onRetry: () => signingOut ? signOut() : checkSession(),
    onSubmit: submit,
  });
}

function restartSession() {
  // A full reload discards the previous account's store, drafts and event handlers.
  concealApp();
  cloud?.stop();
  location.replace("/");
}

async function enter(session, epoch = sessionEpoch) {
  if (signingOut || epoch !== sessionEpoch) return;
  const user = verifiedUser(session);
  if (!user) {
    if (activeUserId) { restartSession(); return; }
    if (session?.user && !session.user.emailVerified) {
      rememberedEmail = session.user.email || "";
      // Keep unverified sessions out of the tracker and allow another account to sign in.
      await auth.signOut();
      show("verify-email");
    } else {
      const requested = location.hash.replace(/^#\//, "");
      show(["sign-up", "forgot-password", "verify-email", "resend-code"].includes(requested) ? requested
        : requested === "sign-in" ? "sign-in" : "welcome");
    }
    return;
  }
  if (activeUserId && activeUserId !== user.id) { restartSession(); return; }
  if (!activeUserId) {
    useAccountStorage(user.id);
    rememberAccountName(user.name);
    if (cloudUserId && cloudUserId !== user.id) { restartSession(); return; }
    if (!cloudReady) {
      cloudUserId = user.id;
      // A token for another account (signed in from another tab) is never used: restart instead.
      cloud = new CloudStorageAdapter({ userId: user.id, request: createCloudTransport(auth, fetch, { onAccountChanged: restartSession }) });
      setupCloudStatus(cloud);
      cloudReady = cloud.initialize().catch(error => { cloudReady = null; throw error; });
    }
    await cloudReady;
    if (signingOut || epoch !== sessionEpoch) return;
    configurePersistence(() => cloud);
    // The store is constructed only after selecting the verified account's namespace.
    storeGate.release();
    await gardenLoaded;
    const { startApplication } = await import("./app.js");
    if (signingOut || epoch !== sessionEpoch) return;
    activeUserId = user.id;
    app.classList.remove("hidden");
    app.inert = false;
    document.body.classList.remove("auth-locked");
    // The garden shows the email and its own Sign out tag (the classic header sits under it).
    provideAccount({ email: user.email || "", signOut });
    startApplication(auth);
    // Readings the cloud refuses were moved into day notes (storage/state-repair.js): say so.
    cloud.setRepairListener(count => window.dispatchEvent(new CustomEvent(DATA_REPAIRED_EVENT, { detail: { count } })));
    if (FEEDBACK_ENABLED) setupFeedback({ auth, app });
    mapModeBeforeLock = document.body.classList.contains("mobile-map-active");
    document.getElementById("accountEmail").textContent = user.email || "";
    document.getElementById("signOutBtn").onclick = signOut;
  }
  clearTimeout(expiryTimer);
  const untilExpiry = new Date(session.session.expiresAt).getTime() - Date.now();
  expiryTimer = setTimeout(() => { concealApp({ keepDialogs: true }); void checkSession(); }, Math.min(untilExpiry, MAX_TIMER_DELAY_MS));
  root.classList.add("hidden");
  document.body.classList.remove("auth-locked");
  document.body.classList.toggle("mobile-map-active", mapModeBeforeLock);
  app.inert = false;
  app.classList.remove("hidden");
}

async function checkSession() {
  if (!auth || pendingCheck || signingOut) return;
  pendingCheck = true;
  const epoch = sessionEpoch;
  try { await enter(await auth.session(), epoch); }
  catch { if (!signingOut && epoch === sessionEpoch) show("error"); }
  finally { pendingCheck = false; }
}

async function signOut() {
  signingOut = true;
  sessionEpoch++;
  clearTimeout(expiryTimer);
  show("loading");
  try {
    await cloud?.flush();
    cloud?.stop();
    await auth.signOut();
    channel?.postMessage("changed");
    restartSession();
  } catch { show("error"); }
}

async function submit(action, values) {
  rememberedEmail = values.email?.trim() || rememberedEmail;
  try {
    if (action === "sign-in") {
      await auth.signIn({ email: rememberedEmail, password: values.password });
      const session = await auth.session({ required: true });
      channel?.postMessage("changed");
      await enter(session);
    } else if (action === "sign-up") {
      await auth.signUp({ name: values.name.trim(), email: rememberedEmail, password: values.password });
      const session = await auth.session();
      if (verifiedUser(session)) await enter(session);
      else {
        if (session?.user) await auth.signOut();
        history.replaceState(null, "", "/#/verify-email");
        show("verify-email", "Enter the verification code from your email.");
      }
    } else if (action === "forgot-password") {
      await auth.requestReset(rememberedEmail);
      show("forgot-password", "If an account exists for this email, a reset link will arrive shortly.");
    } else if (action === "reset-password") {
      if (!resetToken) { show("forgot-password", "This link is invalid or expired. Request a new one.", true); return; }
      await auth.resetPassword(resetToken, values.password);
      resetToken = "";
      history.replaceState(null, "", "/#/sign-in");
      show("sign-in", "Your password has been updated. Sign in with your new password.");
    } else if (action === "verify-email") {
      await auth.verifyEmailCode(rememberedEmail, values.otp.trim());
      history.replaceState(null, "", "/#/sign-in");
      // Verification may or may not create a session. Only a checked session opens the app.
      const session = await auth.session();
      if (verifiedUser(session)) {
        channel?.postMessage("changed");
        await enter(session);
      } else show("sign-in", "Your email is verified. Sign in with your password.");
    } else if (action === "resend-code") {
      await auth.requestVerificationCode(rememberedEmail);
      history.replaceState(null, "", "/#/verify-email");
      show("verify-email", "If verification is needed, a new code will arrive in your email shortly.");
    }
  } catch (error) {
    if (action === "reset-password" && error?.code === "INVALID_TOKEN") {
      // A used or expired link cannot work again: offer a new one, as for a missing token.
      resetToken = "";
      history.replaceState(null, "", "/#/forgot-password");
      show("forgot-password", authErrorMessage(error), true);
      return;
    }
    if (isEmailUnverified(error)) history.replaceState(null, "", "/#/verify-email");
    show(isEmailUnverified(error) ? "verify-email" : action, authErrorMessage(error), true, authErrorFields(error));
  }
}

// Recheck on return and across tabs. Never store session tokens or passwords locally.
channel?.addEventListener("message", () => {
  if (activeUserId) restartSession();
  else if (!["reset-password", "sign-up", "forgot-password"].includes(mode)) void checkSession();
});
document.addEventListener("visibilitychange", () => {
  if (activeUserId && document.visibilityState === "hidden") concealApp({ keepDialogs: true });
  // Back on the tab: confirm the session, then pick up what another device saved meanwhile.
  else if (activeUserId && document.visibilityState === "visible") {
    void checkSession().then(() => { if (activeUserId && !signingOut) void cloud?.check(); });
  }
});
window.addEventListener("pageshow", event => { if (event.persisted) restartSession(); });
window.addEventListener("pagehide", () => { concealApp(); cloud?.stop(); });
window.addEventListener("beforeunload", event => {
  // A stopped adapter (account changed, page leaving) keeps its queue on this device for later.
  if (cloud?.hasPending() && !cloud.stopped && !signingOut) { event.preventDefault(); event.returnValue = ""; }
});
window.addEventListener("online", () => { if (activeUserId && !signingOut) void cloud?.check(); });
setInterval(() => {
  if (activeUserId && !signingOut && document.visibilityState === "visible") void cloud?.check();
}, CLOUD_CHECK_INTERVAL_MS);
setInterval(() => { if (activeUserId && document.visibilityState === "visible") void checkSession(); }, SESSION_CHECK_INTERVAL_MS);

if (developmentAccess) {
  import("./dev/local-preview.js").then(({ startLocalPreview }) => startLocalPreview({ app, root, storeReady: storeGate.release }))
    .catch(error => { console.error("Local preview failed", error); show("error"); });
} else if (!auth) show("configuration");
else if (callback.reset) {
  // Retain the token only in memory, keeping it out of URLs and referrers afterwards.
  history.replaceState(null, "", "/#/reset-password");
  show(resetToken && !callback.error ? "reset-password" : "forgot-password",
    resetToken && !callback.error ? "" : "This link is invalid or expired. Request a new one.", callback.error || !resetToken);
} else if (callback.error) {
  history.replaceState(null, "", "/#/sign-in");
  show("sign-in", "This link is invalid or expired. Request a new one.", true);
} else {
  show("loading");
  void checkSession();
}
