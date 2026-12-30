// garden/spring/geometry.js — flower geometry shared by the drawing and the petal twins.
// ─────────────────────────────────────────────
// All values are in flower units: the hub is at (0, 0) and the longest petal reaches 100.
// The SVG viewBox is -110 -110 220 220.
// Angles are degrees in SVG rotation: 0 points up, -90 points left, -180 points down.
// Day 1 always sits at the top; days continue counter-clockwise, so a full flower
// folds into the left half-fan (hub on the right) without any petal crossing another.

export const FLOWER_VIEWBOX = '-110 -110 220 220';
export const HUB_RADIUS = 21;
export const PETAL_LENGTH = 100;

/** @param {'full'|'half'|'bud'} mode */
export function petalAngle(index, count, mode) {
  if (mode === 'full') return (-index * 360) / count;
  if (mode === 'half') return count <= 1 ? -90 : -4 - (index * 172) / (count - 1);
  // A closed bud: petals stand almost upright, slightly fanned.
  return (index - (count - 1) / 2) * 1.6;
}

export function petalHalfWidth(count, mode) {
  const spacing = mode === 'full' ? 360 / count : mode === 'half' ? 172 / Math.max(1, count - 1) : 6;
  // Width at ~75% of the length, kept a hair narrower than the arc between neighbours.
  const arc = (spacing * Math.PI) / 180 * 72;
  return Math.max(2.6, Math.min(9, arc * 0.5));
}

export function petalLength(mode) {
  return mode === 'bud' ? 58 : PETAL_LENGTH;
}

/** Tip of a petal in flower units (for anchoring captions and twins). */
export function petalTip(angleDeg, length = PETAL_LENGTH) {
  const r = (angleDeg * Math.PI) / 180;
  return { x: Math.sin(r) * length, y: -Math.cos(r) * length };
}

/** A gerbera ray petal pointing up from the hub, with a small notched tip. */
export function petalPath(halfWidth, length, r0 = HUB_RADIUS - 3) {
  const w = halfWidth;
  const L = length;
  const mid = -r0 - (L - r0) * 0.3;
  return [
    `M 0 ${-r0}`,
    `C ${w * 0.95} ${mid}, ${w * 1.05} ${-L * 0.8}, ${w * 0.72} ${-L * 0.965}`,
    `L ${w * 0.26} ${-L}`,
    `L 0 ${-L * 0.972}`,
    `L ${-w * 0.26} ${-L}`,
    `L ${-w * 0.72} ${-L * 0.965}`,
    `C ${-w * 1.05} ${-L * 0.8}, ${-w * 0.95} ${mid}, 0 ${-r0}`,
    'Z',
  ].join(' ');
}

/** Seeds of the disc on a golden-angle spiral. */
export function discSeeds(count = 54, radius = HUB_RADIUS - 6) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const d = Math.sqrt(t) * radius;
    return { x: Math.cos(i * golden) * d, y: Math.sin(i * golden) * d, r: 0.7 + t * 0.9 };
  });
}

/**
 * px the phone's month panel needs above the fan: date, record rows and note. Open petal and the
 * day steps live in the tab bar on the bottom edge (phone-bar.js) since 2026-12-30.
 */
const COMPACT_PANEL_MIN = 410;
/** px the phone tab bar takes above the bottom edge (styles/spring/phone-bar.css), safe area aside. */
export const PHONE_BAR_HEIGHT = 68;

/**
 * Where the open (plucked) flower sits on screen. Shared by the bloom scene and the flight.
 * Returns { hx, hy, R (petal length px), S (square side), k (px per unit), turn }.
 */
export function bloomLayout(width, height, compact) {
  if (compact) {
    // Fan opens upward from a hub just above the tab bar; the day panel takes the top.
    let R = Math.max(80, Math.min(width * 0.43, height * 0.26));
    let drop = Math.max(R * 0.4, PHONE_BAR_HEIGHT + HUB_RADIUS * (R / 100) + 10);
    // Short phones (under ~700 px high): the hub tucks half behind the bar and the fan shrinks
    // so the panel above it keeps its records on screen.
    if (height - drop - R * 1.06 - 6 < COMPACT_PANEL_MIN) {
      drop = PHONE_BAR_HEIGHT + 12;
      R = Math.max(80, Math.min(R, (height - drop - 6 - COMPACT_PANEL_MIN) / 1.06));
    }
    const S = 2.2 * R;
    return { hx: width * 0.5, hy: height - drop, R, S, k: S / 220, turn: 90 };
  }
  // Hub close to the right edge, the fan spanning almost the full height; the day panel owns the left third.
  const R = Math.min(height * 0.435, width * 0.3);
  const S = 2.2 * R;
  return { hx: width * 0.855, hy: height * 0.5 + 18, R, S, k: S / 220, turn: 0 };
}

/** Screen point at `length` flower units along a petal; `angle` already includes the layout turn. */
export function bloomPoint(layout, angle, length) {
  const t = petalTip(angle, length);
  return { x: layout.hx + t.x * layout.k, y: layout.hy + t.y * layout.k };
}
