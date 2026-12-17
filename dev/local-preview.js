import { configurePersistence, LocalStorageAdapter } from "../storage/local-storage-adapter.js";

export const DEVELOPMENT_NAMESPACE = "cycle-development:";
const GARDEN_DEMO_NAMESPACE = "cycle-development-garden:";

/** `?demo=garden` selects the fixed Variant D story; anything else keeps the rolling demo. */
export const demoChoice = search => (new URLSearchParams(search).get("demo") === "garden" ? "garden" : "default");
// Each demo keeps its own storage, so switching never mixes or overwrites the other's data.
export const demoNamespace = choice => (choice === "garden" ? GARDEN_DEMO_NAMESPACE : DEVELOPMENT_NAMESPACE);

export async function startLocalPreview({ app, root, storeReady }) {
  // /#/welcome previews the public welcome page that signed-out visitors see.
  if (location.hash === "#/welcome") {
    const { renderWelcomeView } = await import("../views/welcome.js");
    root.classList.add("is-welcome");
    root.classList.remove("hidden");
    renderWelcomeView(root, { onMode: () => { location.hash = ""; location.reload(); } });
    return;
  }
  // /#/signin-preview shows the sign-in screen (Variant D with ?ui=d); any submit opens the demo,
  // exactly as bootstrap.js does after a real sign-in, so the flight into the garden can be seen.
  if (location.hash === "#/signin-preview") {
    const { renderAuthView, leaveAuthView } = await import("../views/auth.js");
    document.body.classList.add("auth-locked");
    root.classList.remove("hidden");
    const preview = (mode, failure = {}) => renderAuthView(root, {
      mode,
      ...failure,
      onMode: next => { if (next !== "welcome") preview(next); },
      onRetry: () => {},
      onSubmit: async (mode, values) => {
        await new Promise(resolve => setTimeout(resolve, 300));
        // An email starting with "error" previews a failed sign-in.
        if (values.email?.startsWith("error")) {
          preview(mode, { email: values.email, message: "The email or password is incorrect.", error: true, fieldErrors: ["password"] });
          return;
        }
        history.replaceState(null, "", `/${location.search}#/sign-in`);
        await openDemo({ app, storeReady });
        if (!leaveAuthView(root)) root.classList.add("hidden");
      },
    });
    preview("sign-in");
    return;
  }
  await openDemo({ app, storeReady });
  root.classList.add("hidden");
}

async function openDemo({ app, storeReady }) {
  // Select isolated local persistence before the application constructs its store.
  const demo = demoChoice(location.search);
  configurePersistence(() => new LocalStorageAdapter(globalThis.localStorage, demoNamespace(demo)));
  storeReady?.();
  const { store } = await import("../store.js");
  if (demo === "garden") (await import("./demo-garden.js")).seedGardenDemo(store);
  else (await import("./demo-data.js")).seedDemoData(store);
  const { startApplication } = await import("../app.js");
  document.getElementById("accountEmail").textContent = "Local development · data saved in this browser";
  document.getElementById("signOutBtn").remove();
  document.getElementById("cloudStatusPanel").remove();
  app.classList.remove("hidden");
  app.inert = false;
  document.body.classList.remove("auth-locked");
  startApplication();
}
