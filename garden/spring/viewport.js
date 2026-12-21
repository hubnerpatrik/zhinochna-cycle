// garden/spring/viewport.js — viewport size for scene geometry (scenes lay out by pixel maths).

/** { width, height, compact } where compact is the narrow phone layout (≤ 640 px wide). */
export function readViewport(win = globalThis) {
  const width = win.innerWidth ?? 1440;
  const height = win.innerHeight ?? 900;
  return { width, height, compact: width <= 640 };
}
