// garden/meadow/handoff.js — the sign-in gerbera's hand-off to the garden. Pure.
// ─────────────────────────────────────────────
// The Variant D sign-in screen shows one lavender gerbera left of the form (prototype v4).
// When the form is sent, the screen arms the flight with the gerbera's window pose. The meadow
// stage takes it on its first garden entrance and flies its own copy of the flower from that
// pose to today's month, while that month's stem grows to meet it. Nothing here touches auth.

const lerp = (a, b, t) => a + (b - a) * t;
let armed = null;

/** The sign-in screen offers its gerbera (`pose` in window pixels); `onTake(fly)` hears the take. */
export function armFlight(pose, onTake = () => {}) {
  armed = { pose: { ...pose }, onTake };
}

/** Drops an offered flight (a failed or a different submit). */
export function disarmFlight() {
  armed = null;
}

export const isFlightArmed = () => armed !== null;

/** The stage takes the offered pose once; `fly` says whether it will fly it. Null when none. */
export function takeFlight({ fly = true } = {}) {
  const offer = armed;
  armed = null;
  if (!offer) return null;
  offer.onTake(fly);
  return offer.pose;
}

/** Where the sign-in gerbera stands in a `width` × `height` window (prototype v4). */
export const loginPose = (width, height) => ({ x: 0.27 * width, y: 0.5 * height, rot: -4, s: (0.36 * height) / 100 });

/**
 * One point of the flight at eased progress `e`: a quadratic arc lifted `lift` pixels above
 * both ends, the turn eased linearly and the size eased geometrically (it shrinks evenly).
 */
export function flightPoint(from, to, lift, e) {
  if (e <= 0) return { ...from };
  const control = { x: lerp(from.x, to.x, 0.5), y: Math.min(from.y, to.y) - lift };
  const u = 1 - e;
  return {
    x: u * u * from.x + 2 * u * e * control.x + e * e * to.x,
    y: u * u * from.y + 2 * u * e * control.y + e * e * to.y,
    rot: lerp(from.rot, to.rot, e),
    s: from.s * (to.s / from.s) ** e,
  };
}

/** Today's month as the sign-in gerbera draws it: one plain lavender petal per day, no data. */
export function loginMonth(todayKey) {
  const year = Number(todayKey.slice(0, 4));
  const month = Number(todayKey.slice(5, 7));
  const key = todayKey.slice(0, 7);
  const count = new Date(year, month, 0).getDate();
  return {
    key,
    days: Array.from({ length: count }, (_, i) => ({
      key: `${key}-${String(i + 1).padStart(2, '0')}`,
      day: i + 1,
      hasRecord: true,
      isFuture: false,
      bleeding: null,
      userMark: false,
      cycle: null,
      cycleDay: null,
      temp: null,
    })),
  };
}
