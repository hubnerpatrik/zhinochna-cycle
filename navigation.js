const NAVIGATION_SESSION = "cycle-tracker-v1";

// URL/history coordination, independent of rendering and stored observations.
export function createNavigation({ browser = window, normalize, render }) {
  let current = null;
  let started = false;
  const ownsCurrentHistoryEntry = () => browser.history.state?.cycleNavigation?.session === NAVIGATION_SESSION;

  function navigate(route, { replace = false, silent = false } = {}) {
    const next = normalize(route);
    const hash = `#/${next.screen}${next.params.size ? `?${next.params}` : ""}`;
    const same = browser.location.hash === hash;
    const previous = ownsCurrentHistoryEntry() ? browser.history.state.cycleNavigation : null;
    const depth = previous?.depth ?? 0;
    const metadata = { session: NAVIGATION_SESSION, depth: replace || same ? depth : depth + 1 };
    // Re-reading the same page keeps what a view stored on its entry (the garden's scene).
    const kept = same && browser.history.state ? browser.history.state : {};
    browser.history[replace || same ? "replaceState" : "pushState"](
      { ...kept, cycleNavigation: metadata }, "", hash,
    );
    current = next;
    if (!silent) render(next);
  }

  function locationRoute() {
    const [screen, query = ""] = browser.location.hash.replace(/^#\/?/, "").split("?");
    return { screen, params: new URLSearchParams(query) };
  }

  function read() {
    navigate(locationRoute(), { replace: true });
  }

  function back(fallback = "menu") {
    if (ownsCurrentHistoryEntry() && browser.history.state.cycleNavigation.depth > 0) browser.history.back();
    else navigate(fallback, { replace: true });
  }

  return {
    navigate,
    back,
    start({ resume } = {}) {
      if (started) { read(); return; }
      browser.addEventListener("popstate", read);
      browser.addEventListener("hashchange", onHashChange);
      started = true;
      const route = locationRoute();
      const resumed = resume?.(route, { ownEntry: ownsCurrentHistoryEntry() }) ?? null;
      navigate(resumed ?? route, { replace: true });
    },
    dispose() {
      browser.removeEventListener("popstate", read);
      browser.removeEventListener("hashchange", onHashChange);
      started = false;
    },
    get current() { return current; },
  };

  function onHashChange() {
    // A browser traversal already renders in popstate; a manually edited hash does not.
    const expected = current && `#/${current.screen}${current.params.size ? `?${current.params}` : ""}`;
    if (browser.location.hash !== expected) read();
  }
}
