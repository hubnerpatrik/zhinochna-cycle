// garden/spring/palette.js — colours of the spring garden (ported 1:1 from the prototype).
// ─────────────────────────────────────────────
// Warm paper, ink, and loud paint blots (crimson, orange, mustard, lime, teal, sakura).
//   accent – the blot / brush-stroke colour of a month (fills behind ink text)
//   deep   – the same hue dark enough for text on paper (≥ 4.5:1)
//   tint   – pale wash for petals of recorded days
//   ink    – text colour to put ON the accent blot (snow on crimson, ink elsewhere)

export const INK = '#17131c';
export const INK_SOFT = '#4b4553';
export const PAPER = '#f6f2e9';
export const PAPER_DEEP = '#ebe3d3';
export const SNOW = '#fffdf8';
export const SKY = '#d8eaee';

export const TONE_COLORS = Object.freeze({
  crimson: { accent: '#da2149', deep: '#a8173a', tint: '#f9d6de', ink: SNOW },
  orange: { accent: '#ee7a24', deep: '#9a480c', tint: '#fbdfc8', ink: INK },
  mustard: { accent: '#d6b23a', deep: '#755e0e', tint: '#f4e8b8', ink: INK },
  lime: { accent: '#b5c92b', deep: '#56650d', tint: '#e8efbb', ink: INK },
  teal: { accent: '#1e9fa4', deep: '#0c6569', tint: '#cdeced', ink: INK },
  sakura: { accent: '#f2a7b8', deep: '#9d3656', tint: '#fbe3e9', ink: INK },
  ...monthTones(),
});

/**
 * One colour family per calendar month (Patrik's table, 2026-12-23): `accent` is the month's main
 * colour, `second` the one painted behind its flower. They dress only the parts of a flower that
 * carry no data (hub, the blot behind it, panel and labels); petals keep the data colours, so the
 * table's pure reds and greens were moved (June turquoise, December gold) and never reach a petal.
 * Keys are `month-1` … `month-12`, read through TONE_COLORS like the six blot tones.
 */
function monthTones() {
  const table = [
    ['#8fc1dc', '#556d80', '#e0ecf0', INK, '#b9c8d6'], // January: ice blue, silver
    ['#9a83cf', '#75649d', '#e3dbed', INK, '#f2a7c4'], // February: violet, pink
    ['#e6d266', '#766b3e', '#f8f1cf', INK, '#bcd98a'], // March: primrose, light green
    ['#b5c92b', '#697224', '#eaeebf', INK, '#f3df6b'], // April: spring green, yellow
    ['#f2a7b8', '#89606d', '#fbe5e6', INK, '#7fb2e5'], // May: pink, sky blue
    ['#1e9fa4', '#1c787e', '#c0e3e0', INK, '#f4c430'], // June: turquoise, bright yellow
    ['#f2b62c', '#896824', '#fbe9bf', INK, '#3fa7d6'], // July: golden yellow, azure
    ['#ee7a24', '#a55721', '#fad8bd', INK, '#f6c445'], // August: orange, warm yellow
    ['#34507f', '#34507f', '#c6cdd6', SNOW, '#c99a1e'], // September: navy, mustard
    ['#d06a2e', '#a7572a', '#f2d4bf', INK, '#8a5a3b'], // October: rust, brown
    ['#8e8599', '#716a7b', '#dfdbdd', INK, '#6e5a4c'], // November: grey violet, dark brown
    ['#c9a03a', '#82682e', '#f0e3c3', INK, '#3c4a63'], // December: gold, winter night (its pine green stays on the stem)
  ];
  return Object.fromEntries(table.map(([accent, deep, tint, ink, second], i) => [`month-${i + 1}`, { accent, deep, tint, ink, second }]));
}

/** Tone key of a calendar month (1–12). */
export const monthTone = month => `month-${month}`;

/** Order of blot colours for stacked menus (each item owns one). */
export const MENU_ACCENTS = Object.freeze([
  { fill: '#da2149', text: SNOW },
  { fill: '#ee7a24', text: INK },
  { fill: '#b5c92b', text: INK },
  { fill: '#1e9fa4', text: INK },
  { fill: '#d6b23a', text: INK },
]);

export const DATA_COLORS = Object.freeze({
  menstruation: '#d61f45',
  menstruationLight: '#ef5a78',
  spotting: '#d61f45',
  fertile: '#0f8a8f',
  temp: '#9c7a12',
  ring: INK,
  peak: INK,
  // The classic calendar's dots (styles/tokens.css --data-factor, --data-sex, --data-symptoms).
  factor: '#e19a1c',
  sex: '#0b7480',
  symptoms: '#6a62d6',
});
