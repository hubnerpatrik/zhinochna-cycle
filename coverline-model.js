// coverline-model.js — Which stored coverline a map shows
// ─────────────────────────────────────────────
// Pure, so the chart and the PDF export draw the same line. A map keeps one coverline under
// "default"; maps saved before cycle navigation was removed kept one per cycle ("cycle-N"),
// and of those only the latest is shown.

const LEGACY_CYCLE_PREFIX = 'cycle-';

/** The key of the newest legacy per-cycle coverline, or undefined. */
export function latestLegacyCoverlineKey(coverlines) {
  return Object.keys(coverlines || {})
    .filter(key => /^cycle-\d+$/.test(key))
    .sort((first, second) => Number(first.slice(LEGACY_CYCLE_PREFIX.length)) - Number(second.slice(LEGACY_CYCLE_PREFIX.length)))
    .at(-1);
}

/** The coverline values a map shows: "default", else the newest legacy one, else {}. */
export function visibleCoverline(coverlines) {
  if (coverlines?.default) return coverlines.default;
  const legacyKey = latestLegacyCoverlineKey(coverlines);
  return legacyKey ? coverlines[legacyKey] : {};
}
