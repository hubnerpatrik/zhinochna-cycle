// The wall between years on the garden line (Patrik, 2026-12-28). A step that would leave the
// year bumps (garden-scene bump: the line gives a short soft push back and the year stamp on the
// strand swells, so it reads "a new year is ahead", not "error"). The next step crosses: Metaphor's slash stamp
// (an ink veil dims the scene, a white slash cuts across it) and its date stamp (the new year
// lands big with a crimson offset, the old one is knocked away like the day counter's flip).
// The line steps underneath while the year is shown. Only transform and opacity are animated.
import { t } from '../../i18n.js';
import { EASE_OUT, EASE_OVERSHOOT, prefersReducedMotion } from './motion.js';

/** ms the whole crossing takes (the line's own step runs inside it). */
export const CROSS_MS = 1300;

/** The crossing between years, drawn in `host` (the bump itself is the garden scene's). */
export function createYearCross(host) {
  const el = document.createElement('div');
  el.className = 'gs-yearcross';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="gs-yearcross-veil"></div>'
    + '<div class="gs-yearcross-slash"></div>'
    + '<div class="gs-yearcross-old"></div>'
    + '<div class="gs-yearcross-stamp"><span class="gs-yearcross-label"></span>'
    + '<span class="gs-yearcross-year" data-shadow=""></span></div>';
  host.append(el);
  const part = name => el.querySelector(`.gs-yearcross-${name}`);
  const veil = part('veil');
  const slash = part('slash');
  const old = part('old');
  const stamp = part('stamp');
  const year = part('year');
  let running = [];

  const run = (node, keyframes, options) => {
    const animation = node.animate(keyframes, { fill: 'both', ...options });
    running.push(animation);
    return animation;
  };

  function stopAll() {
    running.forEach(animation => animation.cancel());
    running = [];
  }

  /** The crossing into `toYear` from `fromYear`; `delta` > 0 goes forward in time. */
  function cross(toYear, fromYear, delta) {
    stopAll();
    const dir = Math.sign(delta) || 1;
    year.textContent = String(toYear);
    year.dataset.shadow = String(toYear);
    part('label').textContent = t('Year');
    old.textContent = String(fromYear);
    el.classList.add('is-on');
    el.classList.toggle('is-back', dir < 0);
    const done = () => el.classList.remove('is-on');
    if (prefersReducedMotion()) {
      // Only a fade, but the stamp still sits centred like the full crossing's (its left/top are the centre).
      const centred = 'translate(-50%, -50%) skewX(-8deg)';
      run(veil, [{ opacity: 0 }, { opacity: 0.55, offset: 0.2 }, { opacity: 0.55, offset: 0.7 }, { opacity: 0 }], { duration: 900 });
      run(stamp, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }].map(frame => ({ ...frame, transform: centred })), { duration: 900 })
        .finished.then(done, () => {});
      run(slash, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
      run(old, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
      return;
    }
    // Ink veil: in fast, a hold, out with the year.
    run(veil, [{ opacity: 0 }, { opacity: 0.62, offset: 0.14 }, { opacity: 0.62, offset: 0.72 }, { opacity: 0 }], { duration: CROSS_MS });
    // A thin white slash cuts across the screen in the step's direction, holds, and thins away.
    run(slash, [
      { transform: 'translate(-50%, -50%) rotate(-9deg) scaleX(0) scaleY(1)', opacity: 1, easing: 'cubic-bezier(.7,0,.2,1)' },
      { transform: 'translate(-50%, -50%) rotate(-9deg) scaleX(1) scaleY(1)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%, -50%) rotate(-9deg) scaleX(1) scaleY(1)', opacity: 1, offset: 0.66, easing: EASE_OUT },
      { transform: 'translate(-50%, -50%) rotate(-9deg) scaleX(1) scaleY(0)', opacity: 0 },
    ], { duration: CROSS_MS });
    // The old year is knocked away against the direction of travel.
    run(old, [
      { transform: 'translate(-50%, -50%) skewX(-8deg)', opacity: 0.9 },
      { transform: `translate(calc(-50% - ${dir * 38}vw), -50%) skewX(-8deg) rotate(${-dir * 8}deg)`, opacity: 0 },
    ], { duration: 520, easing: 'cubic-bezier(.5,0,.75,0)', delay: 90 });
    // The new year lands big, holds, and leaves forward.
    run(stamp, [
      { transform: `translate(calc(-50% + ${dir * 14}vw), -50%) skewX(-8deg) scale(1.4)`, opacity: 0, easing: EASE_OVERSHOOT },
      { transform: 'translate(-50%, -50%) skewX(-8deg) scale(1)', opacity: 1, offset: 0.24 },
      { transform: 'translate(-50%, -50%) skewX(-8deg) scale(1)', opacity: 1, offset: 0.72, easing: EASE_OUT },
      { transform: `translate(calc(-50% - ${dir * 6}vw), -50%) skewX(-8deg) scale(0.96)`, opacity: 0 },
    ], { duration: CROSS_MS, delay: 120 }).finished.then(done, () => {});
  }

  return {
    cross,
    destroy() { stopAll(); el.remove(); },
  };
}
