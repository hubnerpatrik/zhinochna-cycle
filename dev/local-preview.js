import { configurePersistence, LocalStorageAdapter } from "../storage/local-storage-adapter.js";

export const DEVELOPMENT_NAMESPACE = "cycle-development:";
const GARDEN_DEMO_NAMESPACE = "cycle-development-garden:";

/** `?demo=garden` selects the fixed Variant D story; anything else keeps the rolling demo. */
export const demoChoice = search => (new URLSearchParams(search).get("demo") === "garden" ? "garden" : "default");
// Each demo keeps its own storage, so switching never mixes or overwrites the other's data.
export const demoNamespace = choice => (choice === "garden" ? GARDEN_DEMO_NAMESPACE : DEVELOPMENT_NAMESPACE);

export async function startLocalPreview({ app, root }) {
  // /#/welcome previews the public welcome page that signed-out visitors see.
  if (location.hash === "#/welcome") {
    const { renderWelcomeView } = await import("../views/welcome.js");
    root.classList.add("is-welcome");
    root.classList.remove("hidden");
    renderWelcomeView(root, { onMode: () => { location.hash = ""; location.reload(); } });
    return;
  }
  // Select isolated local persistence before the application constructs its store.
  const demo = demoChoice(location.search);
  configurePersistence(() => new LocalStorageAdapter(globalThis.localStorage, demoNamespace(demo)));
  const { store } = await import("../store.js");
  if (demo === "garden") (await import("./demo-garden.js")).seedGardenDemo(store);
  else (await import("./demo-data.js")).seedDemoData(store);
  const { startApplication } = await import("../app.js");
  document.getElementById("accountEmail").textContent = "Local development · data saved in this browser";
  document.getElementById("signOutBtn").remove();
  document.getElementById("cloudStatusPanel").remove();
  root.classList.add("hidden");
  app.classList.remove("hidden");
  app.inert = false;
  document.body.classList.remove("auth-locked");
  startApplication();
}
