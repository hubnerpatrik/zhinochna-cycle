// garden/spring/spring-backdrop.js — "Jarní vánek": the bright spring world behind every scene.
// ─────────────────────────────────────────────
// Warm paper, a pale sky wash, huge torn paint blots at the edges that re-arrange per scene,
// Renaissance construction lines, sakura petals and wind streaks drifting left → right, and
// a swaying grass band. Purely decorative. Ambient loops are the shared .g-* CSS classes (the
// stage pauses them, reduced motion disables them); scene changes animate transforms/opacity only.
// Port of the prototype spring-backdrop.tsx.

import { t } from '../../i18n.js';
import { animateTo, setTo, tween, seeded, prefersReducedMotion, EASE_OUT, REDUCED } from './motion.js';
import { createCompassLines, createPaintBlot } from './atl.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
}

function svgEl(tag, attrs = {}, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  if (parent) parent.append(node);
  return node;
}

export function roman(n) {
  const table = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  let rest = n;
  for (const [value, symbol] of table) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

// ── paint blots ────────────────────────────────────────────────────────────
// Each slot owns one colour; scenes move, scale, rotate or hide the slots.
// size = box width as a fraction of max(viewport width, height); aspect = height / width.

const SLOTS = [
  { id: 'teal', color: 'var(--g-teal)', variant: 2, size: 0.6, aspect: 0.62 },
  { id: 'crimson', color: 'var(--g-crimson)', variant: 0, size: 0.66, aspect: 0.58 },
  { id: 'lime', color: 'var(--g-lime)', variant: 4, size: 0.5, aspect: 0.5 },
  { id: 'sakura', color: 'var(--g-sakura)', variant: 1, size: 0.42, aspect: 0.62 },
  { id: 'mustard', color: 'var(--g-mustard)', variant: 3, size: 0.2, aspect: 0.7 },
];

// Blot centre (fractions of the viewport), scale, rotation, opacity.
const HIDE = (cx, cy, r = 0) => ({ cx, cy, s: 0.55, r, o: 0 });

export const BLOT_POSES = {
  // A diagonal sweep from the bottom-left corner, like the painted main menu. The menu brings its
  // own splash, so crimson only peeks in from the left edge.
  title: {
    teal: { cx: 0.34, cy: 1.02, s: 1.05, r: -24, o: 1 },
    crimson: { cx: -0.2, cy: 0.86, s: 0.9, r: -32, o: 1 },
    lime: HIDE(0.5, 1.2),
    sakura: { cx: 1.0, cy: 0.04, s: 0.62, r: 18, o: 1 },
    mustard: { cx: 0.6, cy: 0.97, s: 0.8, r: -20, o: 1 },
  },
  // A meadow of colour along the bottom edge.
  garden: {
    teal: { cx: 0.1, cy: 1.06, s: 0.95, r: -8, o: 1 },
    crimson: HIDE(-0.2, 1.1, -40),
    lime: { cx: 0.52, cy: 1.06, s: 1.0, r: 4, o: 1 },
    sakura: { cx: 0.92, cy: 1.02, s: 1.0, r: -6, o: 1 },
    mustard: { cx: 0.99, cy: 0.1, s: 0.75, r: 26, o: 1 },
  },
  // Crimson behind the hub on the right edge; teal and sakura answer above and below the fan.
  month: {
    teal: { cx: 0.6, cy: -0.04, s: 0.55, r: 16, o: 1 },
    crimson: { cx: 1.06, cy: 0.58, s: 1.0, r: 74, o: 1 },
    lime: HIDE(0.3, 1.2),
    sakura: { cx: 0.56, cy: 1.04, s: 0.55, r: -12, o: 1 },
    mustard: { cx: 0.88, cy: 0.98, s: 0.7, r: -18, o: 1 },
  },
  // Calm: mostly paper, one soft blot peeking out from behind the page.
  day: {
    teal: HIDE(-0.1, 0.1, 22),
    crimson: HIDE(1.2, 0.6, 74),
    lime: HIDE(0.5, 1.2),
    sakura: { cx: 0.34, cy: 0.84, s: 0.95, r: -14, o: 0.85 },
    mustard: HIDE(0.9, 1.1, -18),
  },
};

// ── line work ──────────────────────────────────────────────────────────────

export const COMPASS_POSES = {
  title: [
    { cx: 0.74, cy: 0.42, size: 0.56, r: 0, o: 1 },
    { cx: 0.1, cy: 0.18, size: 0.24, r: 30, o: 1 },
  ],
  garden: [
    { cx: 0.86, cy: 0.26, size: 0.42, r: 40, o: 1 },
    { cx: 0.08, cy: 0.36, size: 0.3, r: -20, o: 1 },
  ],
  month: [
    { cx: 0.82, cy: 0.54, size: 0.6, r: 15, o: 1 },
    { cx: 0.16, cy: 0.86, size: 0.22, r: 60, o: 1 },
  ],
  day: [
    { cx: 0.5, cy: 0.5, size: 0.7, r: -10, o: 0.55 },
    { cx: 0.16, cy: 0.86, size: 0.22, r: 60, o: 0 },
  ],
};

const HAIRLINE_SHIFT = {
  title: { x: 0, o: 1 },
  garden: { x: -0.04, o: 1 },
  month: { x: 0.05, o: 0.9 },
  day: { x: 0, o: 0.55 },
};

const NOTES = {
  title: ['CYCLE GARDEN', 'SPRING · BREEZE', 'I'],
  garden: ['GARDEN · OF MAPS', 'SPRING · BREEZE', 'II'],
  month: ['UNUM PETALUM · UNUS DIES', 'LIGHT WIND', 'III'],
  day: ['THE PAGE', 'SPRING', 'IV'],
};

const GRASS_SHIFT = { title: 0, garden: 0, month: 0.25, day: 0.55 };

// ── breeze (seeded, so the layout is the same on every load) ────────────────

const PETALS = (() => {
  const rnd = seeded(20260321);
  return Array.from({ length: 14 }, (_, i) => {
    const dur = 13 + rnd() * 9;
    return {
      // Start in the left two thirds; the drift carries them across.
      left: -6 + rnd() * 72,
      top: -4 + ((i * 0.37 + rnd() * 0.5) % 1) * 78,
      size: 15 + Math.round(rnd() * 11),
      snow: i % 3 === 1,
      dx: 520 + rnd() * 420,
      dy: 110 + rnd() * 220,
      spin: (rnd() > 0.5 ? 1 : -1) * (220 + rnd() * 360),
      dur,
      delay: -rnd() * dur,
      tilt: Math.round(rnd() * 360),
    };
  });
})();

const STREAKS = (() => {
  const rnd = seeded(5150);
  return Array.from({ length: 7 }, (_, i) => {
    const dur = 6 + rnd() * 5;
    return {
      top: 8 + i * 12 + rnd() * 7,
      width: 16 + rnd() * 18,
      snow: i % 3 === 2,
      dur,
      delay: -rnd() * dur,
      o: i % 3 === 2 ? 0.95 : 0.3 + rnd() * 0.16,
    };
  });
})();

const BLADE_FILLS = ['var(--g-leaf)', 'var(--g-lime)', 'var(--g-leaf)', 'var(--g-teal-deep)'];

const TUFTS = (() => {
  const rnd = seeded(4242);
  return Array.from({ length: 10 }, (_, t) => {
    const n = 5 + Math.floor(rnd() * 4);
    const blades = Array.from({ length: n }, (_, i) => {
      const x = 12 + (i / (n - 1)) * 96 + (rnd() - 0.5) * 10;
      const h = 34 + rnd() * 58;
      const lean = (rnd() - 0.25) * 34; // mostly leaning right, with the wind
      const w = 2.2 + rnd() * 3.2;
      const tipX = x + lean;
      const tipY = 100 - h;
      const midX = x + lean * 0.35;
      const midY = 100 - h * 0.55;
      return {
        d: `M${(x - w).toFixed(1)} 100 Q${(midX - w * 0.6).toFixed(1)} ${midY.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${(midX + w * 0.5).toFixed(1)} ${midY.toFixed(1)} ${(x + w).toFixed(1)} 100 Z`,
        fill: BLADE_FILLS[Math.floor(rnd() * BLADE_FILLS.length)],
        ink: rnd() > 0.72,
      };
    });
    const dur = 4.6 + rnd() * 2.6;
    return {
      blades,
      bud: t % 3 === 1 ? { x: 60 + (rnd() - 0.5) * 30, y: 18 + rnd() * 14 } : null,
      dur,
      delay: -rnd() * dur,
    };
  });
})();

// ── pieces ─────────────────────────────────────────────────────────────────

function buildPetalShape(snow) {
  const svg = svgEl('svg', { viewBox: '-10 -10 20 20', class: 'gs-bd-petal-svg', 'aria-hidden': 'true', focusable: 'false' });
  svgEl('path', {
    d: 'M0 9 C -6.5 4, -6.5 -4.5, -2 -8.4 L 0 -6.4 L 2 -8.4 C 6.5 -4.5, 6.5 4, 0 9 Z',
    fill: snow ? 'var(--g-snow)' : 'var(--g-sakura)',
    stroke: 'var(--g-ink)',
    'stroke-width': '0.7',
    'stroke-linejoin': 'round',
  }, svg);
  svgEl('path', {
    d: 'M0 7 C -0.6 2, -0.4 -2, 0 -5',
    fill: 'none',
    stroke: 'var(--g-ink)',
    'stroke-opacity': '0.45',
    'stroke-width': '0.5',
  }, svg);
  return svg;
}

function blotTarget(slot, pose, vw, vh, vmax, compact) {
  const w = slot.size * vmax * (compact ? 0.82 : 1);
  const h = w * slot.aspect;
  return { w, h, target: { x: pose.cx * vw - w / 2, y: pose.cy * vh - h / 2, scale: pose.s, rotate: pose.r, opacity: pose.o } };
}

/** One set of the five blots; `place()` moves them to a scene (animated or at once). */
function createBlotField() {
  const root = el('div', 'gs-bd-field');
  const boxes = SLOTS.map(slot => {
    const box = el('div', 'gs-bd-blot', root);
    // The blots used to "breathe" (scale ±1.75 % over 12–19 s). Barely visible, but five blots
    // that size damaged the whole screen on every frame, so they now stay still.
    const paint = createPaintBlot({ color: slot.color, variant: slot.variant, className: 'gs-bd-fill gs-bd-paint' });
    box.append(paint.el);
    return box;
  });
  return {
    el: root,
    place(scene, vp, { animated, initial }) {
      const vmax = Math.max(vp.width, vp.height);
      SLOTS.forEach((slot, i) => {
        const { w, h, target } = blotTarget(slot, BLOT_POSES[scene][slot.id], vp.width, vp.height, vmax, vp.compact);
        const box = boxes[i];
        box.style.width = `${w}px`;
        box.style.height = `${h}px`;
        if (initial || !animated) setTo(box, target);
        else animateTo(box, target, tween(700, EASE_OUT), { delay: i * 35 });
      });
    },
  };
}

/** The two construction-circle boxes (fixed size per instance, so a scene change is a pure transform). */
function createCompassField(parent) {
  return [0, 1].map(i => {
    const box = el('div', i === 0 ? 'gs-bd-compass gs-bd-compass--a' : 'gs-bd-compass gs-bd-compass--b', parent);
    const lines = createCompassLines({ label: i === 0 ? t('CIRCLE OF SPRING') : undefined, className: 'gs-bd-compass-lines' });
    box.append(lines.el);
    return box;
  });
}

function fadeOutAndRemove(node, transition) {
  const animation = animateTo(node, { opacity: 0 }, transition);
  const done = animation ? animation.finished.catch(() => {}) : Promise.resolve();
  return done.then(() => node.remove());
}

function buildNotes(scene, year) {
  const notes = NOTES[scene];
  const layer = el('div', 'gs-bd-notes');
  const left = el('span', 'gs-bd-note gs-bd-note--left', layer);
  el('span', 'gs-bd-diamond', left);
  left.append(`${t(notes[0])} · ${year}`);
  el('span', 'gs-bd-note gs-bd-note--diag', layer).textContent = t(notes[1]);
  const right = el('span', 'gs-bd-note gs-bd-note--right', layer);
  right.append(`N° ${t(notes[2])}`);
  el('span', 'gs-bd-diamond gs-bd-diamond--hollow', right);
  return layer;
}

function buildStreaks(streaks, parent) {
  for (const s of streaks) {
    const streak = el('div', s.snow ? 'g-streak gs-bd-streak gs-bd-streak--snow' : 'g-streak gs-bd-streak gs-bd-streak--ink', parent);
    streak.style.top = `${s.top}%`;
    streak.style.width = `${s.width.toFixed(1)}vw`;
    streak.style.setProperty('--streak-dur', `${s.dur.toFixed(2)}s`);
    streak.style.setProperty('--streak-o', s.o.toFixed(2));
    streak.style.animationDelay = `${s.delay.toFixed(2)}s`;
  }
}

function buildPetals(petals, travel, parent) {
  for (const p of petals) {
    const drift = el('span', 'g-drift gs-bd-petal', parent);
    drift.style.left = `${p.left.toFixed(1)}%`;
    drift.style.top = `${p.top.toFixed(1)}%`;
    drift.style.width = `${p.size}px`;
    drift.style.height = `${p.size}px`;
    drift.style.setProperty('--dx', `${Math.round(p.dx * travel)}px`);
    drift.style.setProperty('--dy', `${Math.round(p.dy * travel)}px`);
    drift.style.setProperty('--spin', `${Math.round(p.spin)}deg`);
    drift.style.setProperty('--drift-dur', `${p.dur.toFixed(2)}s`);
    drift.style.animationDelay = `${p.delay.toFixed(2)}s`;
    const tilt = el('span', 'gs-bd-petal-tilt', drift);
    tilt.style.transform = `rotate(${p.tilt}deg) scaleX(0.82)`;
    tilt.append(buildPetalShape(p.snow));
  }
}

function buildTuft(tuft, parent) {
  const wrap = el('div', 'g-sway gs-bd-tuft', parent);
  wrap.style.setProperty('--sway-dur', `${tuft.dur.toFixed(2)}s`);
  wrap.style.animationDelay = `${tuft.delay.toFixed(2)}s`;
  const svg = svgEl('svg', {
    viewBox: '0 0 120 100',
    preserveAspectRatio: 'none',
    class: 'gs-bd-tuft-svg',
    'aria-hidden': 'true',
    focusable: 'false',
  }, wrap);
  for (const b of tuft.blades) {
    svgEl('path', {
      d: b.d,
      fill: b.ink ? 'var(--g-ink)' : b.fill,
      stroke: 'var(--g-ink)',
      'stroke-opacity': b.ink ? 1 : 0.55,
      'stroke-width': '0.8',
      'vector-effect': 'non-scaling-stroke',
    }, svg);
  }
  if (tuft.bud) {
    const { x, y } = tuft.bud;
    const g = svgEl('g', {}, svg);
    svgEl('path', {
      d: `M${x.toFixed(1)} 100 Q ${(x - 4).toFixed(1)} ${((100 + y) / 2).toFixed(1)} ${(x + 3).toFixed(1)} ${y.toFixed(1)}`,
      fill: 'none',
      stroke: 'var(--g-ink)',
      'stroke-width': '0.9',
      'vector-effect': 'non-scaling-stroke',
    }, g);
    svgEl('circle', {
      cx: x + 3,
      cy: y,
      r: '4.2',
      fill: 'var(--g-crimson)',
      stroke: 'var(--g-ink)',
      'stroke-width': '0.8',
      'vector-effect': 'non-scaling-stroke',
    }, g);
  }
}

function buildHairlines(parent) {
  const svg = svgEl('svg', {
    class: 'gs-bd-hairlines',
    viewBox: '0 0 100 100',
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  }, parent);
  const g = svgEl('g', { fill: 'none', stroke: 'currentColor' }, svg);
  const lines = [
    { d: 'M-10 86 L 110 6', o: '0.22', w: '0.8' },
    { d: 'M-10 100 L 92 -10', o: '0.12', w: '0.6' },
    { d: 'M18 110 L 110 30', o: '0.16', w: '0.6' },
    { d: 'M-10 22 L 110 64', o: '0.1', w: '0.6', dash: '2 6' },
    { d: 'M0 74 H 100', o: '0.08', w: '0.6' },
  ];
  for (const line of lines) {
    const attrs = { d: line.d, 'stroke-opacity': line.o, 'stroke-width': line.w, 'vector-effect': 'non-scaling-stroke' };
    if (line.dash) attrs['stroke-dasharray'] = line.dash;
    svgEl('path', attrs, g);
  }
  return svg;
}

// ── backdrop ───────────────────────────────────────────────────────────────

/**
 * createSpringBackdrop({ scene, viewport }) → { el, update({ scene, viewport }) }
 * viewport = { width, height, compact }.
 */
export function createSpringBackdrop(props) {
  const root = el('div', 'gs-bd');
  root.setAttribute('aria-hidden', 'true');
  root.dataset.backdrop = 'spring';
  const year = roman(new Date().getFullYear());

  const sky = el('div', 'gs-bd-sky', root);
  el('div', 'gs-bd-vignette', root);
  const hairlines = buildHairlines(root);
  const fieldHost = el('div', 'gs-bd-fieldhost', root);
  // Scuffed, painted-wall texture over the paint fields (one baked image, plain alpha).
  el('div', 'gs-bd-grunge', root);
  const compasses = createCompassField(root);
  const notesHost = el('div', 'gs-bd-noteshost', root);
  const streakHost = el('div', 'gs-bd-streaks', root);
  const petalHost = el('div', 'gs-bd-petals', root);
  const grass = el('div', 'gs-bd-grass', root);
  el('div', 'gs-bd-grass-line', grass);
  el('div', 'g-grain gs-bd-grain', root);

  let scene = null;
  let compact = null;
  let field = null;
  let notes = null;

  function rebuildAmbient(isCompact) {
    streakHost.replaceChildren();
    petalHost.replaceChildren();
    for (const node of [...grass.querySelectorAll('.gs-bd-tuft')]) node.remove();
    buildStreaks(isCompact ? STREAKS.filter((_, i) => i % 2 === 0) : STREAKS, streakHost);
    buildPetals(isCompact ? PETALS.slice(0, 8) : PETALS, isCompact ? 0.5 : 1, petalHost);
    for (const tuft of isCompact ? TUFTS.slice(0, 5) : TUFTS) buildTuft(tuft, grass);
  }

  function placeBlots(next, vp, reduce, initial) {
    const sceneChanged = next !== scene;
    if (!reduce || !field) {
      if (!field) {
        field = createBlotField();
        fieldHost.append(field.el);
      }
      field.place(next, vp, { animated: !reduce, initial });
      return;
    }
    if (!sceneChanged) {
      field.place(next, vp, { animated: false, initial: true });
      return;
    }
    // Reduced motion: cross-fade a fresh field, poses applied at once.
    const previous = field;
    field = createBlotField();
    field.el.style.opacity = '0';
    fieldHost.append(field.el);
    field.place(next, vp, { animated: false, initial: true });
    animateTo(field.el, { opacity: 1 }, REDUCED);
    fadeOutAndRemove(previous.el, REDUCED);
  }

  function placeCompasses(next, vp, reduce, initial) {
    const vmax = Math.max(vp.width, vp.height);
    COMPASS_POSES[next].forEach((p, i) => {
      const base = (i === 0 ? 0.6 : 0.3) * vmax;
      const box = compasses[i];
      box.style.width = `${base}px`;
      box.style.height = `${base}px`;
      const target = { x: p.cx * vp.width - base / 2, y: p.cy * vp.height - base / 2, scale: (p.size * vmax) / base, rotate: p.r, opacity: p.o };
      if (initial || reduce) setTo(box, target);
      else animateTo(box, target, tween(800, EASE_OUT), { delay: 50 });
    });
  }

  function placeNotes(next, isCompact, reduce, initial) {
    const keep = notes && notes.scene === next && !isCompact;
    if (keep) return;
    if (notes) {
      fadeOutAndRemove(notes.el, reduce ? REDUCED : tween(400, EASE_OUT));
      notes = null;
    }
    if (isCompact) return;
    const layer = buildNotes(next, year);
    notesHost.append(layer);
    notes = { scene: next, el: layer };
    if (initial) setTo(layer, { opacity: 1 });
    else {
      setTo(layer, { opacity: 0 });
      animateTo(layer, { opacity: 1 }, reduce ? REDUCED : tween(400, EASE_OUT));
    }
  }

  function update(next) {
    const vp = next.viewport;
    const nextScene = next.scene;
    const reduce = prefersReducedMotion();
    const initial = scene === null;
    const fade = reduce ? REDUCED : tween(700, EASE_OUT);

    if (compact !== vp.compact) {
      compact = vp.compact;
      root.classList.toggle('is-compact', compact);
      rebuildAmbient(compact);
    }
    root.dataset.scene = nextScene;

    const hair = HAIRLINE_SHIFT[nextScene];
    const skyTarget = { opacity: nextScene === 'day' ? 0.55 : 1 };
    const hairTarget = { x: reduce ? 0 : hair.x * vp.width, opacity: hair.o };
    const grassH = compact ? 64 : 96;
    const grassTarget = { y: GRASS_SHIFT[nextScene] * grassH };
    if (initial) {
      setTo(sky, skyTarget);
      setTo(hairlines, hairTarget);
      setTo(grass, grassTarget);
    } else {
      animateTo(sky, skyTarget, fade);
      animateTo(hairlines, hairTarget, fade);
      if (reduce) setTo(grass, grassTarget);
      else animateTo(grass, grassTarget, tween(700, EASE_OUT));
    }

    placeBlots(nextScene, vp, reduce, initial);
    placeCompasses(nextScene, vp, reduce, initial);
    placeNotes(nextScene, compact, reduce, initial);
    scene = nextScene;
  }

  update(props);
  return { el: root, update };
}
