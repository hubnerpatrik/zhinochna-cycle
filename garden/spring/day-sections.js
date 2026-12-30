// garden/spring/day-sections.js — the day page's five sections as data (no DOM).
// ─────────────────────────────────────────────
// The form (day-form.js) builds its section bars from DAY_SECTIONS; on phones the page shows
// them again as a sticky rail of numerals (day-parchment.js) that jumps to a section, marks the
// one being read (currentSection) and dots the ones that hold an observation (filledSections).

export const DAY_SECTIONS = Object.freeze([
  { numeral: 'I', title: 'Temperature', fields: ['temp', 'measurementTime', 'tempFactors', 'tempFactorsOther'] },
  { numeral: 'II', title: 'Period', fields: ['bleedingIntensity', 'sediment'] },
  { numeral: 'III', title: 'Mucus', fields: ['sensation', 'stretch', 'visible', 'consistency', 'color', 'colorOther'] },
  { numeral: 'IV', title: 'Cervix', fields: ['cervixFirmness', 'cervixOpenness', 'cervixHeight'] },
  { numeral: 'V', title: 'Other', fields: ['sex', 'other'] },
].map(section => Object.freeze({ ...section, fields: Object.freeze(section.fields) })));

const holds = value => (typeof value === 'string' ? value.trim() !== '' : value === true);

/** One boolean per section: does the draft hold anything in it? */
export function filledSections(draft) {
  return DAY_SECTIONS.map(section => section.fields.some(field => holds(draft?.[field])));
}

/**
 * Index of the section being read: the last one whose top (relative to the scroll content) has
 * passed the rail, or the last section once the page is scrolled to its end.
 */
export function currentSection({ tops, scrollTop, viewHeight, scrollHeight }) {
  if (!tops.length) return 0;
  if (scrollTop + viewHeight >= scrollHeight - 2) return tops.length - 1;
  let index = 0;
  tops.forEach((top, i) => { if (top <= scrollTop + 0.5) index = i; });
  return index;
}
