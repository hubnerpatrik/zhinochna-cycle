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
});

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
});
