// Colours the temperature chart draws with. Canvas cannot read CSS variables cheaply on every frame,
// so the values mirror styles/tokens.css; test/chart-palette.test.js keeps the two in sync.
const CLASSIC_COLORS = Object.freeze({
  // Interface (from --ink, --ink-muted, --surface, --action).
  ink: '#1f1a17',
  inkMuted: '#6f655c',
  paper: '#ffffff',
  gridMajor: 'rgba(31,26,23,0.26)',
  gridMinor: 'rgba(31,26,23,0.09)',
  selection: 'rgba(200,74,50,0.08)',
  hover: 'rgba(200,74,50,0.45)',

  // Observations (from the --data-* tokens).
  adjusted: '#2563eb',
  fertile: '#16a34a',
  fertileFill: 'rgba(207,231,180,0.28)',
  fertileLine: 'rgba(22,163,74,0.78)',
  peakRing: 'rgba(22,163,74,0.75)',
  coverline: '#b41414',
  coverlineMuted: 'rgba(180,20,20,0.8)',
  coverlineGlow: 'rgba(180,20,20,0.35)',
  overflow: '#b43c45',
  influence: '#ff0000',
});

// Same stack as the page (--font-sans) so canvas labels match the HTML text.
const CLASSIC_FONT = '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

/** The colours and font of the next draw. Live bindings: a theme source may swap them. */
export let CHART_COLORS = CLASSIC_COLORS;
export let CHART_FONT = CLASSIC_FONT;

let themeSource = null;
let lastTheme = null;

/**
 * A variant (Variant D) may repaint the chart: `source()` returns `{ colors, font }` overrides,
 * or null for the classic look. Classic pages never set a source.
 */
export function setChartThemeSource(source) {
  themeSource = typeof source === 'function' ? source : null;
}

/** Reads the theme source before a draw; unchanged themes keep the same palette object. */
export function refreshChartTheme() {
  const theme = themeSource?.() ?? null;
  if (theme === lastTheme) return;
  lastTheme = theme;
  CHART_COLORS = theme?.colors ? Object.freeze({ ...CLASSIC_COLORS, ...theme.colors }) : CLASSIC_COLORS;
  CHART_FONT = theme?.font || CLASSIC_FONT;
}
