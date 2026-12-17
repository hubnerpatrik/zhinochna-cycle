// garden/v3/textures.js — painted surfaces (brush strokes, parchment, washes), generated once as SVG images.
// ─────────────────────────────────────────────
// Pure string builders, no DOM. A brush stroke is one flat colour with ragged edges, bristle
// teeth at its frayed end(s) and a few spatter drops (no streaks). The parchment is a torn
// sheet with its shadow baked in, the meadow a few watercolour bands. All shapes are our own,
// drawn from noise and a seeded random, so the same options always give the same image.

const lerp = (a, b, t) => a + (b - a) * t;
const fixed = value => value.toFixed(1);

/** A seeded random in [0, 1): the same seed gives the same sequence. */
export function seededRandom(seed) {
  let state = (seed * 7919 + 13) % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/**
 * The outline of one brush stroke, lying along x in a `length` × `thickness` box.
 * `frayStart` / `frayEnd` are the share of the length that frays into teeth at each end
 * (0 = a cut end), `amp` how much the edges wobble, `inset` the margin above and below,
 * `spatter` how many drops fly off, `taper` how much it thins toward the end.
 */
export function brushPath(length, thickness, {
  seed = 1, amp = 0.05, inset = 0.1, frayStart = 0, frayEnd = 0.16, spatter = 6, taper = 0, steps = 0,
} = {}) {
  const random = seededRandom(seed);
  const count = steps || Math.max(18, Math.round(length / 18));
  const wobble = amp * thickness;
  const phaseTop = random() * 6;
  const phaseBottom = random() * 6;
  const x0 = length * (frayStart ? frayStart * 0.55 : 0.015);
  const x1 = length * (1 - (frayEnd || 0.015));
  const half = t => (thickness / 2 - thickness * inset) * (1 - taper * t ** 1.6);
  const top = [];
  const bottom = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const x = lerp(x0, x1, t);
    top.push([x, thickness / 2 - half(t) + Math.sin(t * 9 + phaseTop) * wobble * 0.6 + (random() - 0.5) * wobble]);
    bottom.push([x, thickness / 2 + half(t) + Math.sin(t * 7 + phaseBottom) * wobble * 0.6 + (random() - 0.5) * wobble]);
  }
  const teeth = (x, yA, yB, direction, reach) => {
    const many = 6 + Math.floor(random() * 5);
    let run = '';
    for (let j = 0; j < many; j += 1) {
      const y = lerp(yA, yB, (j + 0.5) / many);
      const next = lerp(yA, yB, (j + 1) / many);
      const tip = x + direction * reach * (0.3 + 0.7 * random());
      const valley = x - direction * reach * 0.12 * random();
      run += `L${fixed(tip)},${fixed(y + (random() - 0.5) * thickness * 0.02)}L${fixed(valley)},${fixed(next)}`;
    }
    return run;
  };
  let d = `M${fixed(top[0][0])},${fixed(top[0][1])}`;
  for (const [x, y] of top) d += `L${fixed(x)},${fixed(y)}`;
  const [endX, endTop] = top[count];
  const endBottom = bottom[count][1];
  d += frayEnd ? teeth(endX, endTop, endBottom, 1, length * frayEnd * 0.92)
    : `L${fixed(endX + thickness * 0.03)},${fixed((endTop + endBottom) / 2)}`;
  for (let i = count; i >= 0; i -= 1) d += `L${fixed(bottom[i][0])},${fixed(bottom[i][1])}`;
  const [startX, startBottom] = bottom[0];
  const startTop = top[0][1];
  d += frayStart ? teeth(startX, startBottom, startTop, -1, length * frayStart * 0.5)
    : `L${fixed(startX - thickness * 0.03)},${fixed((startTop + startBottom) / 2)}`;
  d += 'Z';
  for (let k = 0; k < spatter; k += 1) {
    const atEnd = random() < 0.7;
    const x = atEnd ? lerp(x1, length * 0.995, random()) : lerp(x0, x1, random());
    const y = atEnd ? thickness * (0.15 + 0.7 * random()) : (random() < 0.5 ? thickness * inset * 0.4 : thickness * (1 - inset * 0.4));
    const r = thickness * (0.012 + 0.035 * random() * random());
    d += `M${fixed(x - r)},${fixed(y)}a${fixed(r)},${fixed(r)} 0 1,0 ${fixed(2 * r)},0a${fixed(r)},${fixed(r)} 0 1,0 ${fixed(-2 * r)},0Z`;
  }
  return d;
}

/** A brush stroke as an SVG image `width` × `height`; `vertical` lays it along y. */
export function brushImage(width, height, color, { vertical = false, rough = 1, ...shape } = {}) {
  const length = vertical ? height : width;
  const thickness = vertical ? width : height;
  const d = brushPath(length, thickness, shape);
  const turn = vertical ? " transform='matrix(0 1 1 0 0 0)'" : '';
  const scale = fixed(Math.min(thickness, 60) * 0.06 * rough);
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}' preserveAspectRatio='none'>`
    + `<filter id='f' x='-2%' y='-8%' width='104%' height='116%'><feTurbulence type='fractalNoise' baseFrequency='.09' numOctaves='2' seed='${shape.seed ?? 1}' result='n'/>`
    + `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G'/></filter>`
    + `<path d='${d}' fill='${color}' filter='url(#f)'${turn}/></svg>`;
}

/** The parchment sheet: torn edges, faint fibres, its soft shadow drawn into the image. */
export function parchmentImage(width, height, seed = 3) {
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${width + 80}' height='${height + 100}' viewBox='-54 -54 ${width + 108} ${height + 128}' preserveAspectRatio='none'>`
    + `<filter id='s' x='-10%' y='-10%' width='120%' height='125%'><feGaussianBlur stdDeviation='14'/></filter>`
    + `<rect x='10' y='26' width='${width - 20}' height='${height - 12}' fill='rgba(60,50,40,.16)' filter='url(#s)'/>`
    + `<filter id='t' x='-3%' y='-3%' width='106%' height='106%'><feTurbulence type='fractalNoise' baseFrequency='.06' numOctaves='4' seed='${seed}' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='13' xChannelSelector='R' yChannelSelector='G'/></filter>`
    + `<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.012' numOctaves='3' seed='${seed + 2}'/><feColorMatrix values='0 0 0 0 .86  0 0 0 0 .8  0 0 0 0 .7  0 0 0 .18 0'/><feComposite in2='SourceGraphic' operator='in'/></filter>`
    + `<g filter='url(#t)'><rect x='4' y='4' width='${width - 8}' height='${height - 8}' fill='#fefcf8'/><rect x='4' y='4' width='${width - 8}' height='${height - 8}' fill='#fff' filter='url(#g)'/></g></svg>`;
}

/** A watercolour wash over the whole window: 'meadow' bands, the pink 'sky' or the day's green. */
export function washImage(width, height, kind) {
  const displace = Math.round(44 * Math.min(width / 1440, 1.4));
  const filters = `<filter id='w' x='-10%' y='-10%' width='120%' height='120%'><feTurbulence type='fractalNoise' baseFrequency='.011' numOctaves='3' seed='4' result='n'/>`
    + `<feDisplacementMap in='SourceGraphic' in2='n' scale='${displace}' xChannelSelector='R' yChannelSelector='G' result='d'/>`
    + `<feTurbulence type='fractalNoise' baseFrequency='.022' numOctaves='4' seed='9' result='p'/>`
    + `<feColorMatrix in='p' type='matrix' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.1 .3' result='pa'/><feComposite in='d' in2='pa' operator='in'/></filter>`
    + `<filter id='b' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='${Math.round(width * 0.045)}'/></filter>`;
  const band = (y0, amp, phase, color, opacity) => {
    let d = `M${-width * 0.05},${height * 1.05}L${-width * 0.05},${y0}`;
    for (let i = 0; i <= 14; i += 1) {
      const x = -width * 0.05 + (i * width * 1.1) / 14;
      const y = y0 + amp * Math.sin((i / 14) * Math.PI * 2.1 + phase) + amp * 0.45 * Math.sin((i / 14) * Math.PI * 5.3 + phase * 2.3);
      d += `L${x.toFixed(0)},${y.toFixed(0)}`;
    }
    return `<path d='${d}L${width * 1.05},${height * 1.05}Z' fill='${color}' opacity='${opacity}' filter='url(#w)'/>`;
  };
  const cloud = (cx, cy, rx, ry, color, opacity) => `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}' fill='${color}' opacity='${opacity}' filter='url(#b)'/>`;
  const body = {
    meadow: band(height * 0.64, height * 0.035, 0, '#d7e6c9', 0.85) + band(height * 0.75, height * 0.03, 1.7, '#c8dcb8', 0.8) + band(height * 0.87, height * 0.028, 3.1, '#b9d1a7', 0.7),
    sky: cloud(width * 0.3, height * 0.34, width * 0.3, height * 0.26, '#f6c3cc', 0.55) + cloud(width * 0.78, height * 0.2, width * 0.26, height * 0.2, '#f8d6dc', 0.6)
      + cloud(width * 0.62, height * 0.55, width * 0.12, height * 0.12, '#e4d5f4', 0.55),
    day: `<rect width='${width}' height='${height}' fill='#f1f4ec'/>` + cloud(width * 0.2, height * 0.3, width * 0.25, height * 0.22, '#f6d9dd', 0.5)
      + cloud(width * 0.25, height * 0.85, width * 0.35, height * 0.2, '#d4e4c6', 0.7) + cloud(width * 0.9, height * 0.8, width * 0.2, height * 0.2, '#dce8d2', 0.6),
  }[kind] ?? '';
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}' preserveAspectRatio='none'><defs>${filters}</defs>${body}</svg>`;
}

/** An SVG string as a CSS `url()` value. */
export const cssImage = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
