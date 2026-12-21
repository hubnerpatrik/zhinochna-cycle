// ui/wheel-step.js — one mouse-wheel notch moves a value picker by exactly one value.
// A notch of a mouse wheel reports one large delta (about 100 px, or 1–3 lines); a trackpad
// reports many small ones. Both are folded into single steps: a large delta is one step, small
// deltas add up until they reach the threshold. Direction follows the wheel: down = next value.
//
//   createWheelStepper({ threshold }) → (deltaY, deltaMode) => -1 | 0 | 1

const DOM_DELTA_PIXEL = 0;

export function createWheelStepper({ threshold = 50 } = {}) {
  let pending = 0;
  return (deltaY, deltaMode = DOM_DELTA_PIXEL) => {
    if (!deltaY) return 0;
    // Line or page deltas come from a notched wheel: each event is one notch.
    if (deltaMode !== DOM_DELTA_PIXEL) { pending = 0; return Math.sign(deltaY); }
    // A turn in the other direction starts counting afresh.
    if (Math.sign(pending) !== Math.sign(deltaY)) pending = 0;
    pending += deltaY;
    if (Math.abs(pending) < threshold) return 0;
    pending = 0;
    return Math.sign(deltaY);
  };
}
