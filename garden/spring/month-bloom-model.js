// garden/spring/month-bloom-model.js — pure maths and data shaping for the plucked month scene.
// ─────────────────────────────────────────────
// Header word metrics, the paper panel box, the torn paper edge, the Bézier used by the stem,
// and the day facts listed in the panel. No DOM, so it runs under node --test. Every user-facing
// word is passed through an optional `tr` function (the scene hands in t()).

/** A loud second blot behind the hub, chosen to sit apart from the month's own petals. */
export const COUNTER_BLOT = Object.freeze({
  crimson: 'var(--g-teal)',
  orange: 'var(--g-teal)',
  mustard: 'var(--g-crimson)',
  lime: 'var(--g-crimson)',
  teal: 'var(--g-orange)',
  sakura: 'var(--g-teal)',
});

/** Radius of the construction circles around the hub, in petal lengths. */
export const compassReach = compact => (compact ? 1.0 : 1.32);

/** Size of the month header band above the day panel's content, and where it ends. */
export function headerMetrics(width, compact) {
  const size = compact ? 92 : Math.min(300, Math.max(96, width * 0.17));
  const top = compact ? 34 : 0;
  // line box 0.8em, pulled up by 24 % of itself.
  return { size, top, bottom: top + size * 0.8 * 0.76 };
}

/** The white day panel: { left, top, width, height, contentTop }. */
export function panelBox(width, height, compact, layout) {
  const head = headerMetrics(width, compact);
  if (compact) {
    const h = Math.max(260, Math.round(layout.hy - layout.R * 1.06 - 6));
    return { left: 0, top: 0, width, height: h, contentTop: Math.round(head.bottom + 10) };
  }
  const w = Math.round(Math.min(560, Math.max(360, width * 0.38), layout.hx - layout.R * 1.08 - 56));
  return { left: 0, top: 0, width: w, height, contentTop: Math.round(head.bottom + 16) };
}

function noise(seed) {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Smoothly interpolated value noise: a slow wander between seeded knots. */
function wander(seed, x) {
  const i = Math.floor(x);
  const f = x - i;
  const ease = f * f * (3 - 2 * f);
  return noise(seed + i) * (1 - ease) + noise(seed + i + 1) * ease;
}

/**
 * Torn right (desktop) or bottom (phone) edge of a paper sheet, as a clip-path polygon.
 * Paper tears in a slow wander with fine fibre jitter and the odd shallow notch, so the
 * edge reads as torn paper rather than saw teeth. Insets stay within 2 … 2 + 1.4 × depth.
 */
export function raggedEdge(seed, side, depth) {
  const steps = 96;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 100;
    const slow = wander(seed * 3.1, i / 9);
    const fibre = noise(seed + i * 1.7);
    const notch = noise(seed * 7.3 + i * 0.9) > 0.9 ? 0.3 : 0;
    const inset = (2 + depth * (0.75 * slow + 0.3 * fibre + notch)).toFixed(1);
    pts.push(side === 'right' ? `calc(100% - ${inset}px) ${t}%` : `${t}% calc(100% - ${inset}px)`);
  }
  return side === 'right' ? `polygon(0 0, ${pts.join(', ')}, 0 100%)` : `polygon(0 0, 100% 0, ${pts.reverse().join(', ')})`;
}

/** Point and tangent angle (deg) of a cubic Bézier at t. */
export function bezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const p = {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  return { p, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const CONSISTENCY = { creamy: 'creamy', slightlyStretchy: 'slightly stretchy', stretchy: 'stretchy' };
const same = value => value;

/** The rows of the "Record" list for one day: [{ glyph, label, text }]. */
export function factsOf(entry, tr = same) {
  if (!entry) return [];
  const out = [];
  if (entry.bleeding === 'menstruation') {
    const intensity = entry.bleedingIntensity ? { heavy: 'heavy', medium: 'medium', light: 'light', spotting: 'spotting' }[entry.bleedingIntensity] : '';
    out.push({ glyph: 'menstruation', label: tr('Bleeding'), text: intensity ? `${tr('period')} · ${tr(intensity)}` : tr('period') });
  } else if (entry.bleeding === 'spotting') {
    out.push({ glyph: 'spotting', label: tr('Bleeding'), text: tr('spotting') });
  }
  if (entry.temp != null) {
    const value = `${entry.temp.toFixed(2)} °C`;
    out.push({ glyph: 'temp', label: tr('Temperature'), text: entry.measurementTime ? `${value} · ${entry.measurementTime}` : value });
  }
  const mucus = [
    entry.sensation ? { dry: 'dry', moist: 'moist', wet: 'wet' }[entry.sensation] : '',
    entry.consistency ? CONSISTENCY[entry.consistency] : '',
  ].filter(Boolean);
  if (mucus.length > 0) out.push({ glyph: 'mucus', label: tr('Mucus'), text: mucus.map(tr).join(', ') });
  else if (entry.stretch || entry.visible || entry.color || entry.sediment) out.push({ glyph: 'mucus', label: tr('Mucus'), text: tr('noted') });
  const cervix = [
    entry.cervixFirmness ? { hard: 'hard', soft: 'soft' }[entry.cervixFirmness] : '',
    entry.cervixHeight ? { low: 'low', medium: 'medium', high: 'high' }[entry.cervixHeight] : '',
    entry.cervixOpenness ? { closed: 'closed', medium: 'medium', open: 'open' }[entry.cervixOpenness] : '',
  ].filter(Boolean);
  if (cervix.length > 0) out.push({ glyph: 'cervix', label: tr('Cervix'), text: cervix.map(tr).join(', ') });
  if (entry.isFertile) out.push({ glyph: 'fertile', label: tr('Fertile day'), text: tr('marked by hand') });
  if (entry.isPeak) out.push({ glyph: 'peak', label: tr('Peak day'), text: tr('marked by hand') });
  if (entry.sex) out.push({ glyph: 'sex', label: tr('Intercourse'), text: tr('yes') });
  return out;
}

/** The day's free note, whitespace-collapsed and cut to `max` characters, or null. */
export function noteOf(entry, max) {
  const note = entry?.other?.trim().replace(/\s+/g, ' ');
  if (!note) return null;
  return note.length > max ? `${note.slice(0, max - 1).trimEnd()}…` : note;
}
