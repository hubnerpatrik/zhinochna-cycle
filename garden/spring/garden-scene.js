// garden/spring/garden-scene.js — the garden: one long diagonal strand of maps (ported from garden-scene.tsx).
// ─────────────────────────────────────────────
// A timeline hairline with diamond nodes, ticks and a weaving second strand runs from the
// bottom-left to the top-right. Every map stands on its node on a swaying stem, oldest first;
// a painted plus at the end of the line creates a new map. The focused map is the biggest,
// sits in the left third and owns a freshly painted brush stroke behind its giant name. A map's
// head draws one month of it (garden-model mapFlowers) and shares mapLayoutId(id) with the title
// logo and the month bloom (ctx.layout). Heads are fixed-size boxes positioned by translate +
// scale; only the hit target is sized from JS.
//
//   createGardenScene(ctx, props) → { el, update(props), leave() → Promise }
//   props: { maps, activeMapId, focusKey, pluckedKey, dimmed, onFocus, onOpen, onAdd, onEditMap, onDownloadMap, viewport }
//
// Where a new year starts on the line, a year stamp lies on the strand between its first map and
// the one before (an ink plate with the year), and the timeline names the year over that map;
// PageUp / PageDown step by year (stage).
//
// A map's own menu (Rename, Close, Delete) hangs on its flower as a small "Edit" bubble (Patrik,
// 2026-12-23): on desktop it shows while the pointer is on the flower or the flower has the
// keyboard, and stays a moment so the pointer can reach it; on a phone, which has no hover, it
// stays on the centred flower. Beside it hangs "Download" (when the app can save files): any map
// downloads straight from its flower, as from its card in classic My Maps, without opening it.
//
// On a phone (2026-12-30) the flower stays clear: the centred map's actions (New map, Download,
// Edit, Open map) sit in the ink tab bar on the bottom edge (phone-bar.js), as the chart's tools
// and the day page's Save do, and a row of diamonds above it shows which map of how many is in
// front (a tap brings that map forward; a swipe still walks them).

import { getLocale, t } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { formatMonthPeriod } from '../../month-period.js';
import { ADD_MAP_KEY, mapFlowerLabel, mapFlowers, mapLayoutId, mapName, recordedDaysLabel, yearMarks } from './garden-model.js';
import { DIM_SCALE, DIM_SHIFT, depthOpacity, f1, headOpacity, lineLayout, geomAt, headBox, helixPath, stalkShape, tornEnd } from './garden-line.js';
import {
  BACK_SPEED, EASE_OUT, EASE_WIPE, REDUCED, SPRING_DRIFT, SPRING_SNAP,
  animateTo, prefersReducedMotion, setTo, tween, settled,
} from './motion.js';
import { INK, SNOW, TONE_COLORS } from './palette.js';
import { createCounterPlate, createSkewTag } from './atl.js';
import { createUnderline } from './underline.js';
import { createGerbera } from './gerbera.js';
import { gardenIcon } from './icons.js';
import { createPhoneBar } from './phone-bar.js';
import { PHONE_BAR_HEIGHT } from './geometry.js';

/** Side of the fixed head box in px; must match `.gs-garden-headbox` in styles/spring/garden.css. */
const HEAD_BOX = 400;
/** px of the phone's row of map diamonds above the tab bar; matches `.gs-garden-pager`. */
const PAGER_HEIGHT = 40;
/** ms after the caption starts moving in until the map name has landed and its swathe paints in. */
const NAME_LANDS = 220;
/** motion's default tween ease for properties without an explicit one. */
const DEFAULT_EASE = 'cubic-bezier(.25,.1,.35,1)';
const NS = 'http://www.w3.org/2000/svg';
const D_SUPPORTED = (() => {
  try { return Boolean(globalThis.CSS?.supports?.('d', 'path("M0 0")')); } catch { return false; }
})();

// ── DOM helpers ───────────────────────────────────────────────────────────

function h(tag, className, children = []) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...children);
  return el;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function setAttrs(el, attrs) {
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null) el.removeAttribute(k);
    else el.setAttribute(k, v);
  });
}

/**
 * The plus that ends the line, in the Metaphor menu manner: a slanted ink plate with a hard
 * crimson offset shadow, an upright snow cross on it, and a thin dashed slanted frame around it.
 */
/** Tick marks of the plus's engraved ring, in the style of the backdrop compass rings. */
const PLUS_TICKS = Array.from({ length: 24 }, (_, i) => {
  const a = (i * 15 * Math.PI) / 180;
  const r1 = i % 6 === 0 ? 33.5 : 37;
  const p = r => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  return `M ${p(r1)} L ${p(40)}`;
}).join(' ');

/**
 * The plus at the end of the line: an ink disc with a hard crimson shadow and a snow cross,
 * set inside fine engraved rings borrowed from the backdrop compass (ticks, dashed circle, rules).
 */
function createPlus() {
  const svg = svgEl('svg', { class: 'gs-garden-plus', viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' });
  svg.innerHTML = '<g class="gs-garden-plusrings">'
    + '<circle class="gs-garden-plusring" cx="50" cy="50" r="40"/>'
    + `<path class="gs-garden-plusticks" d="${PLUS_TICKS}"/>`
    + '<circle class="gs-garden-plusdash" cx="50" cy="50" r="28"/>'
    + '<path class="gs-garden-plusrule" d="M 2 50 H 12 M 88 50 H 98 M 50 2 V 12 M 50 88 V 98"/>'
    + '</g>'
    + '<g class="gs-garden-plusdisc">'
    + '<circle class="gs-garden-plusshadow" cx="52" cy="52" r="16"/>'
    + '<circle class="gs-garden-plusbody" cx="50" cy="50" r="16"/>'
    + '<circle class="gs-garden-plusedge" cx="50" cy="50" r="12.8"/>'
    + '<path class="gs-garden-plusmark" d="M 50 41 V 59 M 41 50 H 59"/>'
    + '</g>';
  return svg;
}

const slots = new WeakMap();
/** True when `value` differs from the last one stored under `name` for `el` (and stores it). */
function changed(el, name, value) {
  let s = slots.get(el);
  if (!s) slots.set(el, (s = {}));
  if (s[name] === value) return false;
  s[name] = value;
  return true;
}

const kebab = name => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/** Independent WAAPI animation per (element, property set), so `d`, dash offset, opacity can differ. */
const channelsOf = new WeakMap();
function tweenProps(el, css, transition, delay = 0) {
  let chans = channelsOf.get(el);
  if (!chans) channelsOf.set(el, (chans = new Map()));
  const name = Object.keys(css).join(',');
  const apply = () => Object.entries(css).forEach(([k, v]) => el.style.setProperty(kebab(k), String(v)));
  const prev = chans.get(name);
  if (prev) {
    try { prev.commitStyles(); } catch { /* detached */ }
    prev.cancel();
    chans.delete(name);
  }
  if (!transition.duration || typeof el.animate !== 'function') { apply(); return null; }
  const animation = el.animate([css], { duration: transition.duration, easing: transition.easing, delay, fill: 'both' });
  chans.set(name, animation);
  animation.finished.then(() => {
    // The end pose is the keyframe itself: no commitStyles() (a whole-document style recalc).
    apply();
    animation.cancel();
    if (chans.get(name) === animation) chans.delete(name);
  }, () => {});
  return animation;
}

/** Sets a path's `d` (animated by the CSS `d` property where supported, snapped elsewhere). */
function morphD(path, d, transition, first) {
  if (first) {
    path.setAttribute('d', d);
    if (D_SUPPORTED) path.style.setProperty('d', `path("${d}")`);
    return;
  }
  if (D_SUPPORTED) tweenProps(path, { d: `path("${d}")` }, transition);
  else path.setAttribute('d', d);
}

const swayStyle = (el, seed) => {
  el.style.setProperty('--sway-dur', `${5.2 + (seed % 4) * 0.7}s`);
  el.style.animationDelay = `-${((seed * 7) % 10) * 0.55}s`;
};

const flowerName = flower => (flower.isAdd ? t('New map') : mapName(flower.info));
/** "2026 March – April": the months a map has records in (empty for a map without records). */
const periodOf = info => formatMonthPeriod(info.first, info.last, getLocale());
/** The plus at the end of the line (createPlus), hidden while a map is open, never plucked. */
const ADD_FLOWER = Object.freeze({ key: ADD_MAP_KEY, isAdd: true, seed: 5, petals: null, info: Object.freeze({ tone: 'teal', hubTone: 'teal', isActive: false }) });

/** Resolves once `el` is in the document (the stage appends it right after creation). */
function afterMount(el, fn, tries = 10) {
  queueMicrotask(() => {
    if (el.isConnected) fn();
    else if (tries > 0) requestAnimationFrame(() => afterMount(el, fn, tries - 1));
  });
}

// ── Scene ─────────────────────────────────────────────────────────────────

export function createGardenScene(ctx, initialProps) {
  let props = initialProps;
  let gone = false;
  let flowers = [];
  let items = [];
  const timers = new Set();
  const st = { entering: true, lastPlucked: props.pluckedKey, returning: null, hoverKey: null, firstRender: true };

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if (!gone) fn(); }, ms);
    timers.add(id);
  };

  // ── static skeleton ──
  const root = h('section', 'gs-garden');
  root.setAttribute('aria-label', t('Garden of maps'));

  const header = h('div', 'gs-garden-header');
  header.setAttribute('aria-hidden', 'true');
  const annotation = h('div', 'gs-garden-annotation');
  const annoDiamond = h('span', 'gs-garden-anno-diamond');
  const annoText = h('span');
  annotation.append(annoDiamond, annoText, h('span', 'gs-garden-anno-rule'));
  header.append(annotation);

  const decor = h('div', 'gs-garden-decor');
  decor.setAttribute('aria-hidden', 'true');
  const strandSvg = svgEl('svg', { class: 'gs-garden-strand', focusable: 'false' });
  const strandFrame = svgEl('g');
  const strandFade = svgEl('g', { class: 'gs-garden-strandfade' });
  const lineSecond = svgEl('line', { class: 'gs-garden-hair', 'stroke-width': 0.7, 'stroke-opacity': 0.4 });
  const scrollG = svgEl('g');
  const helix = svgEl('path', { class: 'gs-garden-hair', fill: 'none', 'stroke-width': 0.9, 'stroke-opacity': 0.55 });
  const tickMain = svgEl('line', { class: 'gs-garden-hair', 'stroke-opacity': 0.55, 'stroke-width': 6 });
  const tickSecond = svgEl('line', { class: 'gs-garden-hair', 'stroke-opacity': 0.5, 'stroke-width': 10 });
  const lineMain = svgEl('line', { class: 'gs-garden-hair', 'stroke-width': 1.3 });
  scrollG.append(helix, tickMain, tickSecond);
  strandFade.append(lineSecond, scrollG, lineMain);
  strandFrame.append(strandFade);
  strandSvg.append(strandFrame);
  decor.append(strandSvg);

  const headsHost = h('div', 'gs-garden-heads');
  const hoverHost = h('div', 'gs-garden-hosts');
  const captionHost = h('div', 'gs-garden-caption');
  captionHost.setAttribute('aria-hidden', 'true');
  const captionShift = h('div', 'gs-garden-captionshift');
  captionHost.append(captionShift);
  const live = h('span', 'gs-sr-only');
  live.setAttribute('aria-live', 'polite');
  root.append(header, decor, headsHost, hoverHost, captionHost, live);

  // ── per-flower parts ──
  const marks = new Map(); // key → { el }
  const stamps = new Map(); // year → { el, placed, pos }
  const stalks = new Map();
  const heads = new Map();
  let hoverCap = null; // { key, el }
  let menuBubble = null; // { key, el, button }
  let menuKey = null; // flower whose Edit bubble is shown (desktop)
  let menuHideTimer = 0;
  /** ms the bubble waits after the pointer leaves, so it can travel from the flower to the bubble. */
  const MENU_GRACE = 320;
  let caption = null; // { key, el, brush, span, ... }
  let rail = null;
  let plate = null;
  let phoneBar = null; // the phone's tab bar (createPhoneBar)
  let pager = null; // { el, buttons } the phone's map diamonds

  function holdMenu(key) {
    clearTimeout(menuHideTimer);
    if (menuKey === key) return;
    menuKey = key;
    render();
  }
  function releaseMenu(key) {
    clearTimeout(menuHideTimer);
    menuHideTimer = setTimeout(() => {
      if (gone || menuKey !== key) return;
      if (menuBubble?.el.matches(':hover, :focus-within')) return;
      menuKey = null;
      render();
    }, MENU_GRACE);
  }

  function preview(key, on) {
    const next = on ? key : st.hoverKey === key ? null : st.hoverKey;
    if (next === st.hoverKey) return;
    st.hoverKey = next;
    render();
  }
  // The plus acts at once; a map is centred by the first click and opened by the next.
  function handleClick(flower) {
    if (flower.isAdd) props.onAdd?.();
    else if (flower.key !== props.focusKey) props.onFocus?.(flower.key);
    else props.onOpen?.(flower.key);
  }

  // ── year stamps ──
  // A year stamp is a small plate laid on the strand itself, halfway between the last map of a
  // year and the first of the next: the line reads as an endless calendar. On the line it can
  // only meet the strand's map names (a name that would reach it is left out), never a flower,
  // stem or caption; near the caption, at the screen edges or where maps stand too close it is
  // left out too. Positions are pure geometry (geomAt), so nothing is measured in the DOM.
  let stampSpecs = new Map(); // tIdx of the year's first map → spec
  let lineAngle = 0;

  /** Where and how big the stamp of `mark` stands, or null when it has no room. */
  function stampSpec(mark, focusIndex, r) {
    const tIdx = mark.index - focusIndex;
    const a = geomAt(tIdx - 1, r.L, r.vp).node;
    const b = geomAt(tIdx, r.L, r.vp).node;
    const gap = Math.hypot(b.x - a.x, b.y - a.y);
    const near = tIdx === 0 || tIdx === 1;
    const fontSize = r.compact ? (near ? 13 : 11) : near ? 17 : 13;
    const w = 4 * fontSize * 0.74 + 20;
    const h = fontSize + 10;
    // The plate's box (it lies along the line, so its upright box is a little larger).
    const cos = Math.cos((r.L.angleDeg * Math.PI) / 180);
    const sin = Math.sin((r.L.angleDeg * Math.PI) / 180);
    const box = { w: w * cos + h * sin, h: w * sin + h * cos };
    const pad = 8;
    // Flower heads near the stretch (a big head can hang over the line beside it).
    const heads = [-2, -1, 0, 1].map(d => {
      const g = geomAt(tIdx + d, r.L, r.vp);
      return { x: g.node.x + g.lean, y: g.node.y - g.stemH, r: g.size * 0.5 };
    });
    const free = p => heads.every(c => {
      const dx = Math.max(Math.abs(p.x - c.x) - box.w / 2, 0);
      const dy = Math.max(Math.abs(p.y - c.y) - box.h / 2, 0);
      return dx * dx + dy * dy > c.r * c.r;
    });
    // Below the header (title, annotation) and inside the screen.
    const onScreen = p => p.x - box.w / 2 >= pad && p.x + box.w / 2 <= r.vp.width - pad
      && p.y - box.h / 2 >= (r.compact ? 150 : 230) && p.y + box.h / 2 <= r.vp.height - pad;
    // Halfway if it is free there, else the nearest free spot along the stretch.
    const spots = [0.5, 0.38, 0.62, 0.26, 0.74].map(k => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }));
    const fits = p => onScreen(p) && !hitsCaption(p, box, r) && free(p);
    const p = spots.find(fits) ?? spots[0];
    const roomy = w + 24 <= gap;
    const show = !props.dimmed && roomy && fits(p);
    return { mark, tIdx, p, box, gap, fontSize, w, h, show };
  }

  /** Whether a stamp's box at `p` reaches the focused map's caption (tags, name, recorded days). */
  function hitsCaption(p, box, r) {
    const cap = r.compact
      ? { left: 0, top: r.vp.height * 0.77 - 44 }
      : { left: r.vp.width * 0.316 - 24, top: r.vp.height * 0.74 - 56 };
    return p.y + box.h / 2 + 6 >= cap.top && p.x + box.w / 2 >= cap.left;
  }

  /** Whether the straight way from `a` to `b` takes a stamp over the caption. */
  function travelHitsCaption(a, b, box, r) {
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      if (hitsCaption({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, box, r)) return true;
    }
    return false;
  }

  /** One stamp: an ink plate with a crimson offset and the year, turned along the strand. */
  function updateStamp(stamp, spec, r) {
    const { p, fontSize, w, h, mark } = spec;
    const rot = `rotate(${f1(-r.L.angleDeg)})`;
    const skew = h * 0.35;
    const plate = (dx, dy) => `M ${f1(-w / 2 + skew + dx)} ${f1(-h / 2 + dy)} H ${f1(w / 2 + dx)} L ${f1(w / 2 - skew + dx)} ${f1(h / 2 + dy)} H ${f1(-w / 2 + dx)} Z`;
    const html = `<g transform="${rot}"><g class="gs-garden-stampbody">`
      + `<path class="gs-garden-stampshadow" d="${plate(2.5, 2.5)}"/>`
      + `<path class="gs-garden-stampplate" d="${plate(0, 0)}"/>`
      + `<text class="gs-garden-svgdisplay gs-garden-stampyear" x="0" y="0.5" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">${mark.year}</text>`
      + '</g></g>';
    if (changed(stamp.el, 'html', html)) stamp.el.innerHTML = html;
    const pos = `${f1(p.x)},${f1(p.y)}`;
    // A stamp whose way to its new place crosses the caption hides for the trip and comes back
    // once it has landed, so the line's motion never draws it over the caption either.
    let trip = false;
    if (!stamp.placed) {
      stamp.placed = true;
      setTo(stamp.el, { x: p.x, y: p.y });
    } else if (stamp.pos !== pos) {
      trip = !r.reduce && travelHitsCaption(stamp.at, p, spec.box, r);
      animateTo(stamp.el, { x: p.x, y: p.y }, SPRING_DRIFT);
    }
    stamp.pos = pos;
    stamp.at = p;
    const o = spec.show ? 1 : 0;
    if (trip) {
      changed(stamp.el, 'o', 0);
      tweenProps(stamp.el, { opacity: '0' }, { duration: 0 });
    }
    if (changed(stamp.el, 'o', o)) {
      const delay = o && (r.growIn || trip) ? 450 : 0;
      tweenProps(stamp.el, { opacity: String(o) }, r.reduce ? { duration: 0 } : { duration: o ? 300 : 120, easing: DEFAULT_EASE }, delay);
    }
  }

  /** Year marks of the line and their specs (before the names, which make room for them). */
  function planStamps(focusIndex, r) {
    lineAngle = r.L.angleDeg;
    const list = yearMarks(flowers.map(f => f.key), props.maps);
    stampSpecs = new Map(list.map(mark => {
      const spec = stampSpec(mark, focusIndex, r);
      return [spec.tIdx, spec];
    }));
    return list;
  }

  function updateStamps(r) {
    const specs = [...stampSpecs.values()];
    const years = new Set(specs.map(spec => spec.mark.year));
    stamps.forEach((v, y) => { if (!years.has(y)) { v.el.remove(); stamps.delete(y); } });
    specs.forEach(spec => {
      let stamp = stamps.get(spec.mark.year);
      if (!stamp) {
        stamp = { el: svgEl('g', { class: 'gs-garden-stamp', 'data-year': spec.mark.year }), placed: false };
        stamp.el.style.opacity = '0';
        changed(stamp.el, 'o', 0);
        stamps.set(spec.mark.year, stamp);
        strandSvg.append(stamp.el);
      }
      updateStamp(stamp, spec, r);
    });
  }

  // ── strand marks ──
  /** Rough drawn length of a strand label (display caps ≈ 0.95 em each). */
  function labelWidth(name, fontSize) {
    return name.length * fontSize * 0.95;
  }
  /** False when a label running along the strand from `node` would be cut by the viewport edge. */
  function labelFits(node, before, width, r) {
    const a = (r.L.angleDeg * Math.PI) / 180;
    const reach = (before ? 12 : 10) + width;
    const endX = node.x + (before ? -1 : 1) * reach * Math.cos(a);
    const endY = node.y + (before ? 1 : -1) * reach * Math.sin(a);
    const pad = 6;
    return endX >= pad && endX <= r.vp.width - pad && endY <= r.vp.height - pad && endY >= pad;
  }

  /** How a flower's name is drawn along the strand (or `show: false`). */
  function labelSpec(item, r) {
    const { flower, t: tIdx, g } = item;
    const near = Math.abs(tIdx) === 1;
    const fontSize = r.compact ? (near ? 15 : 12) : near ? 22 : Math.abs(tIdx) === 2 ? 16 : 12;
    const before = tIdx < 0;
    const width = labelWidth(flowerName(flower), fontSize);
    // names stay off the receded strand while the bloom / day page is in front
    // A year stamp on the stretch the name runs along must stay clear of it.
    // The name runs along the line from its node; its stretch across must miss every stamp.
    const reach = ((before ? 12 : 10) + width) * Math.cos((r.L.angleDeg * Math.PI) / 180);
    const from = before ? g.node.x - reach : g.node.x;
    const to = before ? g.node.x : g.node.x + reach;
    const clear = [...stampSpecs.values()].every(stamp => !stamp.show
      || stamp.p.x + stamp.box.w / 2 + 6 < from || stamp.p.x - stamp.box.w / 2 - 6 > to);
    const show = !props.dimmed && tIdx !== 0 && Math.abs(tIdx) <= (r.compact ? 1 : 5) && labelFits(g.node, before, width, r) && clear;
    return { show, fontSize, before, width };
  }

  function updateMark(mark, item, r) {
    const { flower, t: tIdx, g } = item;
    const { info, isAdd } = flower;
    const rad = tIdx === 0 ? 7 : 3 + 2.5 * g.k;
    const tone = TONE_COLORS[info.hubTone];
    const near = Math.abs(tIdx) === 1;
    const { show: showName, fontSize, before } = labelSpec(item, r);
    const hovered = st.hoverKey === flower.key;
    const rot = `rotate(${-r.L.angleDeg})`;
    let html = '';
    if (tIdx === 0) {
      html += '<circle class="gs-garden-markring" r="18" fill="none" stroke-width="0.8"/>';
      html += '<circle class="gs-garden-markring" r="26" fill="none" stroke-width="0.6" stroke-dasharray="1.5 4"/>';
    }
    // Ink and snow come from the theme tokens (classes), so the marks flip with the dark look.
    const nodeClass = isAdd ? 'gs-garden-node gs-garden-node--add' : tIdx === 0 ? 'gs-garden-node gs-garden-node--focus' : 'gs-garden-node';
    html += `<path class="${nodeClass}" d="M 0 ${-rad} L ${rad} 0 L 0 ${rad} L ${-rad} 0 Z"${tIdx === 0 && !isAdd ? ` fill="${tone.accent}"` : ''} stroke-width="${isAdd || tIdx === 0 ? 1.2 : 0}"${isAdd ? ' stroke-dasharray="2 2"' : ''}/>`;
    if (showName) {
      html += `<text transform="${rot}" x="${before ? -12 : 10}" y="${before ? -9 : fontSize + 8}" text-anchor="${before ? 'end' : 'start'}" font-size="${fontSize}" class="gs-garden-svgdisplay gs-garden-nodename${near || hovered ? ' is-near' : ''}">${escapeHtml(flowerName(flower))}</text>`;
    }
    if (changed(mark.el, 'html', html)) mark.el.innerHTML = html;

    const delay = r.growIn ? 200 + 50 * Math.abs(tIdx) : 0;
    if (!mark.placed) {
      mark.placed = true;
      setTo(mark.el, { x: g.node.x, y: g.node.y });
      mark.el.style.opacity = delay ? '0' : '1';
      if (delay) tweenProps(mark.el, { opacity: '1' }, r.reduce ? { duration: 0 } : { duration: 300, easing: DEFAULT_EASE }, delay);
      mark.pos = `${g.node.x},${g.node.y}`;
    } else if (mark.pos !== `${g.node.x},${g.node.y}`) {
      mark.pos = `${g.node.x},${g.node.y}`;
      animateTo(mark.el, { x: g.node.x, y: g.node.y }, SPRING_DRIFT);
    }
  }

  // ── stalks ──
  function createStalk() {
    const el = h('div', 'gs-garden-stalk');
    const sway = h('div', 'gs-garden-stalksway');
    const svg = svgEl('svg', { class: 'gs-garden-stalksvg', width: 1, height: 1, focusable: 'false' });
    const stem = svgEl('path', { class: 'gs-garden-stem', fill: 'none', 'stroke-linecap': 'round' });
    const leaves = [0, 1].map(() => svgEl('path', { class: 'gs-garden-leaf', 'stroke-width': 0.7, 'stroke-opacity': 0.55 }));
    svg.append(stem, ...leaves);
    sway.append(svg);
    el.append(sway);
    return { el, sway, svg, stem, leaves, torn: null, tornLeaving: null, first: true };
  }

  function updateStalk(sk, item, r) {
    const { flower, t: tIdx, g } = item;
    const first = sk.first;
    sk.first = false;
    const shape = stalkShape(g, flower.seed);
    const opacity = flower.isAdd && props.dimmed ? 0 : depthOpacity(tIdx); // no bare plus stem behind an open map
    const plucked = flower.key === props.pluckedKey;
    const delay = 80 + 60 * Math.abs(tIdx);
    const morph = r.reduce ? { duration: 0 } : SPRING_DRIFT;

    // root: node position + fade
    if (first) {
      setTo(sk.el, { x: g.node.x, y: g.node.y });
      sk.el.style.opacity = String(r.growIn ? opacity : 0);
    } else if (changed(sk.el, 'pos', `${g.node.x},${g.node.y}`)) {
      animateTo(sk.el, { x: g.node.x, y: g.node.y }, SPRING_DRIFT);
    }
    if (changed(sk.el, 'opacity', opacity) && (!first || !r.growIn)) {
      tweenProps(sk.el, { opacity: String(opacity) }, r.reduce ? REDUCED : tween(400, EASE_OUT));
    }
    sk.sway.classList.toggle('g-sway', !r.reduce);
    swayStyle(sk.sway, flower.seed);

    // stem: d morph + drawn length
    sk.stem.setAttribute('stroke-width', String(shape.width));
    if (changed(sk.stem, 'd', shape.d)) morphD(sk.stem, shape.d, morph, first);
    if (first) {
      sk.stem.setAttribute('pathLength', '1');
      sk.stem.style.strokeDasharray = '1 1';
      sk.stem.style.strokeDashoffset = r.growIn ? '1' : '0';
    }
    if (changed(sk.stem, 'len', plucked)) {
      if (first && !plucked && !r.growIn) { /* already full */ } else {
        const to = String(1 - (plucked ? shape.tearAt : 1));
        const tr = r.reduce ? { duration: 0 } : plucked ? { duration: 120, easing: DEFAULT_EASE } : tween(700, EASE_OUT);
        tweenProps(sk.stem, { strokeDashoffset: to }, tr, !plucked && r.growIn ? delay : 0);
      }
    }

    // leaves
    sk.leaves.forEach((leaf, i) => {
      const ld = shape.leaves[i];
      const lf = first;
      if (changed(leaf, 'd', ld)) morphD(leaf, ld, morph, lf);
      leaf.classList.toggle('gs-garden-leaf--lime', i === 0 && item.t === 0);
      if (lf) {
        const ld2 = r.growIn ? delay + 400 + i * 100 : 0;
        leaf.style.opacity = '0';
        leaf.style.scale = r.growIn ? '0' : '1';
        tweenProps(leaf, { opacity: '1' }, r.reduce ? REDUCED : { duration: 300, easing: DEFAULT_EASE }, ld2);
        if (r.growIn) tweenProps(leaf, { scale: '1' }, r.reduce ? REDUCED : SPRING_SNAP, ld2);
      }
    });

    // pluck stub
    if (plucked) {
      if (!sk.torn) {
        sk.tornLeaving = null;
        sk.torn = buildTorn(sk, r);
      }
      updateTorn(sk, shape);
    } else if (sk.torn) {
      const tornG = sk.torn;
      sk.torn = null;
      const a = tweenProps(tornG, { opacity: '0' }, r.reduce ? REDUCED : { duration: 150, easing: DEFAULT_EASE }, r.reduce ? 0 : 80);
      settled(a).then(() => { if (!sk.torn) tornG.remove(); else if (sk.torn !== tornG) tornG.remove(); });
    }
  }

  function buildTorn(sk, r) {
    const g = svgEl('g');
    g.style.opacity = '0';
    const stub = svgEl('path', { class: 'gs-garden-stub', 'stroke-width': 0.7 });
    g.append(stub);
    g.fibres = [-1, 1].map(dir => {
      const p = svgEl('path', { class: 'gs-garden-fibre', fill: 'none', 'stroke-opacity': 0.6, 'stroke-width': 0.8, 'stroke-linecap': 'round' });
      p.dir = dir;
      g.append(p);
      if (r.reduce) p.style.opacity = '0.6';
      else {
        setTo(p, { opacity: 0.9, x: 0, y: 0 });
        animateTo(p, { opacity: 0, x: dir * 18, y: -40 }, { duration: 1400, easing: 'ease-out' }, { delay: 200 + (dir > 0 ? 150 : 0) });
      }
      return p;
    });
    g.stub = stub;
    sk.svg.append(g);
    tweenProps(g, { opacity: '1' }, r.reduce ? REDUCED : { duration: 150, easing: DEFAULT_EASE }, r.reduce ? 0 : 80);
    return g;
  }

  function updateTorn(sk, shape) {
    const { tear, width } = shape;
    sk.torn.stub.setAttribute('d', tornEnd(tear, width * 1.1));
    sk.torn.fibres.forEach(p => {
      const dir = p.dir;
      p.setAttribute('d', `M ${f1(tear.x + dir * width * 0.4)} ${f1(tear.y - 3)} q ${f1(dir * 4)} -9 ${f1(dir * 2)} -16`);
    });
  }

  // ── heads ──
  function createHead(item, r, isReturning) {
    const { flower } = item;
    const m = flower.key;
    const wrapper = h('div', 'gs-garden-head');
    const box = h('div', 'gs-garden-headbox');
    const layer = h('div', 'gs-garden-headlayer');
    const depth = h('div', 'gs-garden-headdepth');
    const sway = h('div', 'gs-garden-headsway');
    const gerbera = flower.isAdd ? null : createGerbera({
      petals: flower.petals, tone: flower.info.hubTone, mode: isReturning ? 'half' : 'full',
      marks: Math.abs(item.t) <= 1, className: 'gs-garden-gerbera',
    });
    sway.append(gerbera ? gerbera.el : createPlus());
    depth.append(sway);
    layer.append(depth);
    box.append(layer);
    const button = h('button', 'g-focus gs-garden-hit');
    button.type = 'button';
    button.dataset.gardenKey = m;
    button.addEventListener('click', () => handleClick(head.flower));
    button.addEventListener('pointerenter', () => { preview(m, true); holdMenu(m); });
    button.addEventListener('pointerleave', () => { preview(m, false); releaseMenu(m); });
    button.addEventListener('focus', () => {
      preview(m, true);
      holdMenu(m);
      if (m !== props.focusKey && button.matches(':focus-visible')) props.onFocus?.(m);
    });
    button.addEventListener('blur', () => { preview(m, false); releaseMenu(m); });
    wrapper.append(box, button);
    headsHost.append(wrapper);
    const head = {
      m, flower, wrapper, box, layer, depth, sway, gerbera, button, folded: isReturning,
      first: true, gerberaSig: null, item, leaving: false,
    };
    if (isReturning) later(() => { head.folded = false; render(); }, 40);
    return head;
  }

  function initialHeadState(head, item, r, target, isReturning) {
    const { g } = item;
    const m = head.m;
    const scale = target.width / HEAD_BOX;
    const place = (x, y, s, opacity) => {
      setTo(head.box, { x, y, scale: s });
      head.wrapper.style.opacity = String(opacity);
    };
    if (isReturning || (st.entering && m === props.activeMapId)) place(target.left, target.top, scale, 1);
    else if (r.reduce) place(target.left, target.top, scale, 0);
    else if (st.entering) place(g.node.x, g.node.y, 0, 0);
    else place(target.left, target.top, scale, 0);
    head.fromTitle = isReturning || (st.entering && m === props.activeMapId);
    head.skipFade = head.fromTitle;
  }

  function updateHead(head, item, r) {
    const { flower, t: tIdx, g } = item;
    const { info, isAdd } = flower;
    const m = flower.key;
    head.flower = flower;
    head.item = item;
    const isReturning = m === st.returning;
    const isFocused = tIdx === 0;
    const isHover = st.hoverKey === m && !props.dimmed;
    const lift = isHover && !isFocused ? g.size * 0.05 : 0;
    const target = headBox(g, r.vp, props.dimmed, 1, lift);
    const scale = target.width / HEAD_BOX;
    const first = head.first;
    if (first) initialHeadState(head, item, r, target, isReturning);
    const moveDelay = r.growIn && !isReturning ? 320 + 60 * Math.abs(tIdx) : 0;

    head.wrapper.style.zIndex = String(isReturning ? 40 : 30 - Math.abs(tIdx) * 2);

    // box: translate + scale of the fixed-size square
    if (changed(head.box, 'pose', `${target.left},${target.top},${scale}`)) {
      animateTo(head.box, { x: target.left, y: target.top, scale }, SPRING_DRIFT, { delay: moveDelay });
    }
    // fade in (first appearance only: later the target stays 1)
    if (first && !head.skipFade) {
      animateTo(head.wrapper, { opacity: 1 }, r.reduce ? REDUCED : tween(350, EASE_OUT), { delay: moveDelay });
    }
    // depth (initial = false: no fade on first render)
    const depthTarget = headOpacity(tIdx, { dimmed: props.dimmed, isAdd });
    if (first) {
      head.depth.style.opacity = String(depthTarget);
      changed(head.depth, 'o', depthTarget);
    } else if (changed(head.depth, 'o', depthTarget)) {
      animateTo(head.depth, { opacity: depthTarget }, r.reduce ? REDUCED : tween(450, EASE_OUT));
    }

    // sway about the stem's node
    head.sway.classList.toggle('g-sway', !r.reduce);
    swayStyle(head.sway, flower.seed);
    head.sway.style.transformOrigin = `${f1(50 - (g.lean / g.size) * 100)}% ${f1(50 + (g.stemH / g.size) * 100)}%`;

    // flower drawing
    const mode = head.folded ? 'half' : 'full';
    const marksOn = Math.abs(tIdx) <= 1 && !props.dimmed;
    const sig = `${mode}|${marksOn}|${info.hubTone}`;
    if (head.gerbera && (head.petalsRef !== flower.petals || head.gerberaSig !== sig)) {
      if (!first) head.gerbera.update({ petals: flower.petals, tone: info.hubTone, mode, marks: marksOn });
      head.petalsRef = flower.petals;
      head.gerberaSig = sig;
    }

    // hit target (centre of the head, at least 44 px)
    const c = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
    const hit = Math.max(44, target.width * 0.84);
    head.button.style.width = `${hit}px`;
    head.button.style.height = `${hit}px`;
    if (first) setTo(head.button, { x: c.x - hit / 2, y: c.y - hit / 2 });
    else if (changed(head.button, 'pose', `${c.x},${c.y},${hit}`)) animateTo(head.button, { x: c.x - hit / 2, y: c.y - hit / 2 }, SPRING_DRIFT, { delay: moveDelay });
    head.button.setAttribute('aria-label', isAdd ? t('New map') : mapFlowerLabel(info));
    setAttrs(head.button, {
      'aria-current': info.isActive ? 'true' : null,
      tabindex: isFocused ? '0' : '-1',
    });

    if (first) {
      head.first = false;
      head.petalsRef = flower.petals;
      if (isAdd) return;
      const id = mapLayoutId(m);
      const arrives = head.fromTitle;
      afterMount(head.layer, () => {
        if (head.leaving || heads.get(m) !== head) return;
        if (arrives) ctx.layout.morph(id, head.layer);
        else ctx.layout.register(id, head.layer);
      });
    }
  }

  function disposeHead(head) {
    head.leaving = true;
    if (!head.flower.isAdd) ctx.layout.release(mapLayoutId(head.m), head.layer);
    head.wrapper.remove();
  }

  /** The AnimatePresence "gone" variant of one head; resolves when it has played. */
  function exitHead(head, toTitle, r) {
    const m = head.m;
    head.leaving = true;
    const w = head.wrapper;
    const jobs = [];
    if (r.reduce) jobs.push(settled(animateTo(w, { opacity: 0 }, REDUCED)));
    else if (props.pluckedKey === m) { disposeHead(head); return Promise.resolve(); }
    else if (toTitle) {
      if (m === props.activeMapId) jobs.push(settled(animateTo(w, { opacity: 0 }, tween(120, DEFAULT_EASE))));
      else {
        const tr = tween(300 * BACK_SPEED, EASE_WIPE);
        const delay = (4 - Math.min(Math.abs(head.item.t), 4)) * 25 * BACK_SPEED;
        const node = head.item.g.node;
        jobs.push(settled(animateTo(head.box, { x: node.x, y: node.y, scale: 0 }, tr, { delay })));
        jobs.push(settled(animateTo(w, { opacity: 0 }, tr, { delay })));
      }
    } else jobs.push(settled(animateTo(w, { opacity: 0 }, tween(250, DEFAULT_EASE))));
    return Promise.all(jobs).then(() => disposeHead(head));
  }

  // ── hover caption ──
  function updateHoverCaption(r, hoveredItem) {
    const key = hoveredItem ? hoveredItem.flower.key : null;
    if (hoverCap && hoverCap.key !== key) {
      const old = hoverCap;
      hoverCap = null;
      settled(animateTo(old.el, { opacity: 0 }, tween(100, DEFAULT_EASE))).then(() => old.el.remove());
    }
    if (!hoveredItem) return;
    const { flower, g } = hoveredItem;
    if (!hoverCap) {
      const tag = createSkewTag({
        text: flowerName(flower),
        tone: flower.isAdd ? 'paper' : 'ink',
        className: flower.isAdd ? 'gs-garden-dashed' : undefined,
      });
      const el = h('div', 'gs-garden-hovercap', [tag.el]);
      el.setAttribute('aria-hidden', 'true');
      hoverCap = { key, el };
      hoverHost.append(el);
      if (r.reduce) setTo(el, { opacity: 0, x: '-50%' });
      else setTo(el, { opacity: 0, x: '-50%', y: 8, skewX: -10 });
      animateTo(el, { opacity: 1, x: '-50%', y: 0, skewX: 0 }, SPRING_SNAP);
    }
    hoverCap.el.style.left = `${g.node.x + g.lean}px`;
    hoverCap.el.style.top = `${g.node.y - g.stemH - g.size * 0.62 - 34}px`;
  }

  // ── map menu bubble ──
  function updateMenuBubble(r, item) {
    const key = item ? item.flower.key : null;
    if (menuBubble && menuBubble.key !== key) {
      const old = menuBubble;
      menuBubble = null;
      old.button.disabled = true;
      if (old.download) old.download.disabled = true;
      settled(animateTo(old.el, { opacity: 0 }, r.reduce ? REDUCED : tween(120, DEFAULT_EASE))).then(() => old.el.remove());
    }
    if (!item) return;
    const { flower, g } = item;
    if (!menuBubble) {
      const button = h('button', 'g-focus gs-garden-menu', [createSkewTag({ text: t('Edit'), tone: 'ink' }).el]);
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => props.onEditMap?.(key));
      const row = h('div', 'gs-garden-menurow', [button]);
      let download = null;
      if (props.onDownloadMap) {
        const label = h('span', 'gs-garden-menulabel', [gardenIcon('download', 'gs-garden-menuicon'), t('Download')]);
        download = h('button', 'g-focus gs-garden-menu gs-garden-menu--download', [createSkewTag({ children: label, tone: 'ink' }).el]);
        download.type = 'button';
        download.setAttribute('aria-haspopup', 'dialog');
        download.addEventListener('click', () => props.onDownloadMap?.(key));
        row.prepend(download);
      }
      const el = h('div', 'gs-garden-menuwrap', [row]);
      el.addEventListener('pointerenter', () => holdMenu(key));
      el.addEventListener('pointerleave', () => releaseMenu(key));
      el.addEventListener('focusin', () => holdMenu(key));
      el.addEventListener('focusout', () => releaseMenu(key));
      const bubble = { key, el, button, download, half: 35, place: null };
      menuBubble = bubble;
      hoverHost.append(el);
      // Half the tags' width, measured once, keeps both tags inside the window's edges. Read from a
      // ResizeObserver (after layout, before paint): offsetWidth here forced a whole-page layout
      // in the middle of the garden's render, ~8 ms a scene change on a phone.
      const sizer = new ResizeObserver(([entry]) => {
        sizer.disconnect();
        bubble.half = Math.max(35, entry.contentRect.width / 2 + 8);
        bubble.place?.();
      });
      sizer.observe(row);
      if (r.reduce) setTo(el, { opacity: 0 });
      else setTo(el, { opacity: 0, y: 6, skewX: -10 });
      animateTo(el, { opacity: 1, y: 0, skewX: 0 }, r.reduce ? REDUCED : SPRING_SNAP);
    }
    menuBubble.button.setAttribute('aria-label', `${t('Edit map')}: ${flowerName(flower)}`);
    menuBubble.download?.setAttribute('aria-label', `${t('Download map')}: ${flowerName(flower)}`);
    // Upper right of the drawn flower, inside its hit area, so the pointer never crosses a gap.
    const target = headBox(g, r.vp, false, 1);
    const reach = g.size * (r.compact ? 0.3 : 0.27);
    const bubble = menuBubble;
    bubble.place = () => {
      const x = Math.max(bubble.half, Math.min(r.vp.width - bubble.half, target.left + target.width / 2 + reach));
      const y = Math.max(64, target.top + target.height / 2 - reach);
      bubble.el.style.left = `${f1(x)}px`;
      bubble.el.style.top = `${f1(y)}px`;
    };
    bubble.place();
  }

  // ── focus caption ──
  function buildCaption(flower, nameSize, r, delay, animate) {
    const { info } = flower;
    const el = h('div', 'gs-garden-cap');
    const tags = h('div', 'gs-garden-captags');
    const nameBox = h('div', 'gs-garden-capname');
    const brush = h('div', 'gs-garden-capbrush');
    const stroke = createUnderline({ kind: 'heading', color: TONE_COLORS[info.tone].accent, seed: flower.seed, state: animate ? 'off' : 'on', className: 'gs-garden-capstroke' });
    brush.append(stroke.el);
    const span = h('span', 'gs-garden-capword');
    nameBox.append(brush, span);
    const line = h('div', 'gs-garden-capline');
    const diamond = h('span', 'gs-garden-capdiamond');
    const days = h('span', 'gs-garden-capdays');
    line.append(diamond, days, h('span', 'gs-garden-caprule'));
    el.append(tags, nameBox, line);
    captionShift.append(el);
    if (animate) {
      if (r.reduce) {
        setTo(el, { opacity: 0 });
        animateTo(el, { opacity: 1 }, REDUCED);
        stroke.paintIn();
      } else {
        setTo(el, { opacity: 0, x: -56, skewX: -16 });
        animateTo(el, { opacity: 1, x: 0, skewX: 0 }, SPRING_SNAP, { delay });
        // The swathe draws itself in from the left (transform only) once the name has landed.
        stroke.paintIn(delay + NAME_LANDS);
        setTo(span, { scale: 1.12, rotate: -5 });
        animateTo(span, { scale: 1, rotate: 0 }, SPRING_SNAP, { delay: delay + 60 });
      }
    }
    return { key: flower.key, el, tags, tagsSig: null, brush, span, days, stroke, diamond, nameBox };
  }

  /** The caption's tags: the months the map has records in, Active map, Closed (none for the plus). */
  function fillTags(cap, flower) {
    const { info } = flower;
    const period = flower.isAdd ? '' : periodOf(info);
    const sig = `${period}|${info.isActive}|${info.isClosed}`;
    if (cap.tagsSig === sig) return;
    cap.tagsSig = sig;
    const tags = [];
    if (period) tags.push(createSkewTag({ text: period, tone: 'ink' }).el);
    if (info.isActive) tags.push(createSkewTag({ text: t('Active map'), tone: 'crimson' }).el);
    if (info.isClosed) tags.push(createSkewTag({ text: t('Closed'), tone: 'paper' }).el);
    cap.tags.replaceChildren(...tags);
  }

  function exitCaption(cap, r) {
    const jobs = [];
    if (r.reduce) {
      jobs.push(settled(animateTo(cap.el, { opacity: 0 }, REDUCED)));
    } else {
      jobs.push(settled(animateTo(cap.el, { opacity: 0, x: 70, skewX: -12 }, tween(200, EASE_WIPE))));
    }
    cap.stroke.update({ state: 'off' });
    Promise.all(jobs).then(() => cap.el.remove());
  }

  function updateCaption(r, focused, nameSize) {
    if (caption && (!focused || caption.key !== focused.key)) {
      exitCaption(caption, r);
      caption = null;
    }
    if (!focused) return;
    if (!caption) caption = buildCaption(focused, nameSize, r, r.growIn ? 450 : 0, !(st.firstRender && r.reduce));
    const { info } = focused;
    const tone = TONE_COLORS[info.tone];
    caption.nameBox.style.marginLeft = `${r.compact ? 4 : nameSize * 0.12}px`;
    // The tags sit on the slab's top edge, just clear of the cap line (scales with the name).
    caption.nameBox.style.marginTop = `${f1(10 - nameSize * 0.11)}px`;
    // On the name box, so the underline under the word is sized in em of the name too.
    caption.nameBox.style.fontSize = `${nameSize}px`;
    caption.span.style.color = tone.ink;
    caption.span.style.textShadow = `0.04em 0.045em 0 ${tone.ink === SNOW ? INK : SNOW}`;
    fillTags(caption, focused);
    caption.span.textContent = flowerName(focused);
    caption.days.textContent = focused.isAdd ? t('Create map') : recordedDaysLabel(info.recordedDays);
  }

  // ── map timeline (desktop) ──
  function buildRail() {
    const nav = h('nav', 'gs-garden-rail');
    nav.setAttribute('aria-label', t('Map timeline'));
    const hair = h('span', 'gs-garden-railhair');
    hair.setAttribute('aria-hidden', 'true');
    nav.append(hair);
    return { el: nav, buttons: new Map(), first: true };
  }

  function updateRail(r, years = []) {
    if (r.compact) {
      if (rail) { rail.el.remove(); rail = null; }
      return;
    }
    if (!rail) {
      rail = buildRail();
      root.insertBefore(rail.el, live);
      rail.el.style.opacity = '0';
    }
    const keys = flowers.map(f => f.key);
    rail.buttons.forEach((b, k) => { if (!keys.includes(k)) { b.el.remove(); rail.buttons.delete(k); } });
    flowers.forEach(flower => {
      const m = flower.key;
      const { info, isAdd } = flower;
      let b = rail.buttons.get(m);
      if (!b) {
        const el = h('button', 'g-focus gs-garden-railbtn');
        el.type = 'button';
        el.dataset.railKey = m;
        el.addEventListener('click', () => props.onFocus?.(m));
        el.addEventListener('pointerenter', () => preview(m, true));
        el.addEventListener('pointerleave', () => preview(m, false));
        const dWrap = h('span', 'gs-garden-raildiamondwrap');
        dWrap.setAttribute('aria-hidden', 'true');
        const diamond = h('span');
        dWrap.append(diamond);
        const letter = h('span');
        letter.setAttribute('aria-hidden', 'true');
        const year = h('span', 'gs-garden-railyear');
        year.setAttribute('aria-hidden', 'true');
        el.append(year, dWrap, letter);
        b = { el, diamond, letter, year, first: true };
        rail.buttons.set(m, b);
      }
      const on = m === props.focusKey;
      const accent = TONE_COLORS[info.hubTone];
      const startsYear = years.find(mark => mark.key === m);
      b.year.textContent = startsYear ? String(startsYear.year) : '';
      b.el.classList.toggle('starts-year', Boolean(startsYear));
      b.el.setAttribute('aria-label', startsYear ? `${flowerName(flower)}, ${t('Year')} ${startsYear.year}` : flowerName(flower));
      setAttrs(b.el, { 'aria-current': on ? 'true' : null, tabindex: on ? '0' : '-1' });
      b.diamond.className = `gs-garden-raildiamond ${isAdd ? 'is-future' : on ? 'is-on' : 'is-off'}`;
      b.diamond.style.background = on && !isAdd ? accent.accent : '';
      const size = on ? 11 : 6;
      if (b.first) { b.diamond.style.width = `${size}px`; b.diamond.style.height = `${size}px`; }
      else if (changed(b.diamond, 'size', size)) animateTo(b.diamond, { width: size, height: size }, r.reduce ? { duration: 0 } : SPRING_SNAP);
      changed(b.diamond, 'size', size);
      b.first = false;
      b.letter.className = `gs-garden-railletter ${on ? 'is-on' : info.isActive ? 'is-current' : 'is-off'}`;
      b.letter.textContent = isAdd ? '+' : Array.from(flowerName(flower).trim())[0]?.toUpperCase() ?? '';
      rail.el.append(b.el);
    });
    const target = props.dimmed ? 0 : 1;
    if (changed(rail.el, 'o', target)) {
      animateTo(rail.el, { opacity: target }, r.reduce ? REDUCED : tween(350, DEFAULT_EASE), { delay: st.entering ? 450 : 0 });
    }
  }

  // ── phone tab bar and map diamonds ──
  function updatePhoneBar(r, focused) {
    if (!r.compact || !focused) {
      if (phoneBar) { phoneBar.el.remove(); phoneBar = null; }
      return;
    }
    if (!phoneBar) {
      const items = [
        { key: 'add', icon: 'plus', text: t('New map'), popup: 'dialog', onClick: () => props.onAdd?.() },
        ...(props.onDownloadMap ? [{ key: 'download', icon: 'download', text: t('Download'), popup: 'dialog', onClick: () => props.onDownloadMap?.(props.focusKey) }] : []),
        { key: 'edit', icon: 'pencil', text: t('Edit'), popup: 'dialog', onClick: () => props.onEditMap?.(props.focusKey) },
        { key: 'open', icon: 'petal', text: t('Open map'), primary: true, className: 'gs-garden-baropen', onClick: () => openFocused() },
      ];
      phoneBar = createPhoneBar({ label: t('Map actions'), items });
      root.append(phoneBar.el);
    }
    const isAdd = Boolean(focused.isAdd);
    phoneBar.setDisabled('download', isAdd);
    phoneBar.setDisabled('edit', isAdd);
    phoneBar.setText('open', isAdd ? t('Create map') : t('Open map'));
    const name = flowerName(focused);
    phoneBar.buttons.get('download')?.setAttribute('aria-label', `${t('Download map')}: ${name}`);
    phoneBar.buttons.get('edit')?.setAttribute('aria-label', `${t('Edit map')}: ${name}`);
    phoneBar.buttons.get('open')?.setAttribute('aria-label', isAdd ? t('Create map') : `${t('Open map')}: ${name}`);
    phoneBar.setHidden(Boolean(props.dimmed));
  }

  /** The bar's Open: the centred map opens (the plus creates one), as a tap on its flower does. */
  function openFocused() {
    const flower = flowers.find(f => f.key === props.focusKey) ?? flowers.find(f => f.key === props.activeMapId);
    if (!flower) return;
    if (flower.isAdd) props.onAdd?.();
    else props.onOpen?.(flower.key);
  }

  function updatePager(r) {
    if (!r.compact || flowers.length < 2) {
      if (pager) { pager.el.remove(); pager = null; }
      return;
    }
    if (!pager) {
      const el = h('nav', 'gs-garden-pager');
      el.setAttribute('aria-label', t('Map timeline'));
      el.dataset.noSwipe = '';
      root.append(el);
      pager = { el, buttons: new Map() };
    }
    const keys = flowers.map(f => f.key);
    pager.buttons.forEach((b, k) => { if (!keys.includes(k)) { b.remove(); pager.buttons.delete(k); } });
    flowers.forEach(flower => {
      let b = pager.buttons.get(flower.key);
      if (!b) {
        b = h('button', 'g-focus gs-garden-pagerbtn', [h('span', 'gs-garden-pagerdiamond')]);
        b.type = 'button';
        b.addEventListener('click', () => props.onFocus?.(flower.key));
        pager.buttons.set(flower.key, b);
      }
      const on = flower.key === props.focusKey;
      b.classList.toggle('is-on', on);
      b.classList.toggle('is-add', Boolean(flower.isAdd));
      b.classList.toggle('is-active-map', Boolean(flower.info?.isActive));
      setAttrs(b, { 'aria-current': on ? 'true' : null, 'aria-label': flower.isAdd ? t('New map') : flowerName(flower) });
      b.firstChild.style.background = on && !flower.isAdd ? TONE_COLORS[flower.info.hubTone].accent : '';
      pager.el.append(b);
    });
    pager.el.classList.toggle('is-hidden', Boolean(props.dimmed));
  }

  // ── bottom-right plate ──
  function updatePlate(r, focused, focusIndex) {
    if (r.compact || !focused) {
      if (plate) { plate.el.remove(); plate = null; }
      return;
    }
    const count = flowers.length - 1;
    const value = focused.isAdd ? '+' : `${String(focusIndex + 1).padStart(2, '0')}/${count}`;
    if (!plate) {
      const counter = createCounterPlate({ label: t('Map'), value });
      const el = h('div', 'gs-garden-plate', [counter.el]);
      el.setAttribute('aria-hidden', 'true');
      root.insertBefore(el, live);
      plate = { el, counter, value };
      setTo(el, r.reduce ? { opacity: 0 } : { opacity: 0, x: 40 });
    } else if (plate.value !== value) {
      plate.value = value;
      plate.counter.update({ value });
    }
    const target = props.dimmed ? 0 : 1;
    if (changed(plate.el, 'o', target)) {
      animateTo(plate.el, { opacity: target, x: 0 }, r.reduce ? REDUCED : SPRING_SNAP, { delay: st.entering ? 500 : 0 });
    }
  }

  // ── strand + stems layer ──
  function updateStrand(r, focusIndex) {
    const { L, vp } = r;
    const W = vp.width;
    const H = vp.height;
    strandSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    strandFrame.setAttribute('transform', `translate(${f1(L.anchor.x)} ${f1(L.anchor.y)}) rotate(${-L.angleDeg})`);
    const period = L.base * 0.6;
    const reach = Math.hypot(W, H) * 1.4;
    const second = r.compact ? 22 : 30;
    const end = reach + flowers.length * period;
    setAttrs(lineSecond, { x1: -reach, x2: reach, y1: second, y2: second });
    setAttrs(lineMain, { x1: -reach, x2: reach, y1: 0, y2: 0 });
    setAttrs(tickMain, { x1: -reach, x2: end, y1: 0, y2: 0, 'stroke-dasharray': `1 ${f1(period / 8 - 1)}` });
    setAttrs(tickSecond, { x1: -reach, x2: end, y1: second, y2: second, 'stroke-dasharray': `1.2 ${f1(period / 2 - 1.2)}` });
    helix.setAttribute('d', helixPath(-reach, end, period, r.compact ? 9 : 13));
    const scroll = -focusIndex * period;
    if (!scrollG.dataset.placed) {
      scrollG.dataset.placed = '1';
      setTo(scrollG, { x: scroll });
      changed(scrollG, 'x', scroll);
      // entrance: the strand draws out from its middle
      setTo(strandFade, r.growIn ? { opacity: 0, scaleX: 0 } : { opacity: 0 });
      animateTo(strandFade, { opacity: 1, scaleX: 1 }, r.reduce ? REDUCED : tween(700, EASE_OUT));
    } else if (changed(scrollG, 'x', scroll)) {
      animateTo(scrollG, { x: scroll }, SPRING_DRIFT);
    }
    // recede while the bloom / day page is in front
    const recede = props.dimmed ? { scale: DIM_SCALE, x: DIM_SHIFT * W, opacity: 0.24 } : { scale: 1, x: 0, opacity: 1 };
    const target = r.reduce ? { opacity: recede.opacity } : recede;
    const key = JSON.stringify(target);
    if (!decor.dataset.placed) { decor.dataset.placed = '1'; setTo(decor, target); changed(decor, 'r', key); }
    else if (changed(decor, 'r', key)) animateTo(decor, target, r.reduce ? REDUCED : SPRING_DRIFT);
  }

  // ── header ──
  function updateHeader(r) {
    const compact = r.compact;
    header.classList.toggle('gs-garden-header--compact', compact);
    annotation.classList.toggle('gs-garden-annotation--compact', compact);
    annoText.textContent = `${t('My maps')} · ${flowers.length - 1}`;
    const target = { opacity: props.dimmed ? 0 : 1, y: props.dimmed && !r.reduce ? -24 : 0 };
    if (!header.dataset.placed) { header.dataset.placed = '1'; setTo(header, target); changed(header, 't', JSON.stringify(target)); }
    else if (changed(header, 't', JSON.stringify(target))) animateTo(header, target, r.reduce ? REDUCED : tween(400, EASE_OUT));
    if (!annotation.dataset.placed) {
      annotation.dataset.placed = '1';
      setTo(annotation, r.reduce ? { opacity: 0 } : { opacity: 0, x: -30 });
      animateTo(annotation, { opacity: 1, x: 0 }, SPRING_SNAP, { delay: 300 });
    }
  }

  // ── render ──
  function computeFlowers() {
    const prev = new Map(flowers.map(f => [f.key, f]));
    flowers = mapFlowers(props.maps, { activeMapId: props.activeMapId }).map(flower => {
      const old = prev.get(flower.key);
      // keep the old array when nothing changed, so the drawing is not updated for nothing
      const same = old && JSON.stringify(old.petals) === JSON.stringify(flower.petals);
      return same ? { ...flower, petals: old.petals } : flower;
    });
    flowers.push(ADD_FLOWER);
  }

  function render() {
    if (gone) return;
    const reduce = prefersReducedMotion();
    const vp = props.viewport;
    const { width: W, height: H, compact } = vp;
    const L = lineLayout(vp);
    const growIn = st.entering && !reduce;
    const r = { reduce, vp, L, compact, growIn };

    // a head put back from the bloom re-folds from a half fan
    if (props.pluckedKey !== st.lastPlucked) {
      const was = st.lastPlucked;
      st.lastPlucked = props.pluckedKey;
      st.returning = was && props.pluckedKey === null && ctx.nav.get().direction === -1 ? was : null;
      if (st.returning) {
        const key = st.returning;
        later(() => { if (st.returning === key) { st.returning = null; render(); } }, 900);
      }
    }

    const keyIndex = key => flowers.findIndex(f => f.key === key);
    const rawFocus = keyIndex(props.focusKey);
    const focusIndex = rawFocus >= 0 ? rawFocus : Math.max(0, keyIndex(props.activeMapId));
    const focused = flowers[focusIndex];
    items = flowers.map((flower, index) => {
      const tIdx = index - focusIndex;
      return { flower, t: tIdx, g: geomAt(tIdx, L, vp) };
    });
    root.inert = Boolean(props.dimmed);

    updateHeader(r);
    updateStrand(r, focusIndex);
    const years = planStamps(focusIndex, r);

    // marks and stalks (created in line order)
    const keys = new Set(items.map(i => i.flower.key));
    marks.forEach((v, k) => { if (!keys.has(k)) { v.el.remove(); marks.delete(k); } });
    stalks.forEach((v, k) => { if (!keys.has(k)) { v.el.remove(); stalks.delete(k); } });
    items.forEach(item => {
      const m = item.flower.key;
      let mark = marks.get(m);
      if (!mark) { mark = { el: svgEl('g'), placed: false }; marks.set(m, mark); strandSvg.append(mark.el); }
      updateMark(mark, item, { ...r, growIn });
    });
    items.forEach(item => {
      const m = item.flower.key;
      let sk = stalks.get(m);
      if (!sk) { sk = createStalk(); stalks.set(m, sk); decor.append(sk.el); }
      updateStalk(sk, item, r);
    });

    // heads (the plucked map shows its stub instead)
    heads.forEach((head, m) => {
      if (!keys.has(m) || m === props.pluckedKey) {
        heads.delete(m);
        if (m === props.pluckedKey) { disposeHead(head); return; }
        head.leaving = true;
        settled(animateTo(head.wrapper, { opacity: 0 }, r.reduce ? REDUCED : tween(250, DEFAULT_EASE))).then(() => disposeHead(head));
      }
    });
    items.forEach(item => {
      const m = item.flower.key;
      if (m === props.pluckedKey) return;
      let head = heads.get(m);
      if (!head) {
        head = createHead(item, r, m === st.returning);
        heads.set(m, head);
      }
      updateHead(head, item, r);
    });

    // captions
    const hoveredItem = st.hoverKey && st.hoverKey !== props.focusKey ? items.find(i => i.flower.key === st.hoverKey) : undefined;
    updateHoverCaption(r, hoveredItem && !props.dimmed ? hoveredItem : null);
    // The Edit bubble: the hovered or keyboard-held map on desktop, the centred map on a phone.
    const bubbleKey = props.dimmed || st.entering || compact ? null : menuKey;
    const bubbleItem = bubbleKey && bubbleKey !== ADD_MAP_KEY ? items.find(i => i.flower.key === bubbleKey) : undefined;
    updateMenuBubble(r, bubbleItem ?? null);

    const nameLen = focused ? Math.max(4, flowerName(focused).length) * 0.9 : 8;
    const nameSize = compact ? Math.min(50, (W * 0.76) / nameLen) : Math.min(106, (W * 0.56) / nameLen);
    if (compact) {
      // The caption stands on the map diamonds, which stand on the tab bar.
      const captionHeight = 30 + nameSize * 1.1 + 34;
      captionHost.style.left = '18px'; captionHost.style.right = '18px';
      captionHost.style.top = `${f1(Math.min(H * 0.77, H - PHONE_BAR_HEIGHT - PAGER_HEIGHT - captionHeight))}px`;
    }
    else { captionHost.style.left = `${W * 0.316}px`; captionHost.style.right = ''; captionHost.style.top = `${H * 0.74}px`; }
    const capTarget = { opacity: props.dimmed ? 0 : 1 };
    if (!captionHost.dataset.placed) { captionHost.dataset.placed = '1'; setTo(captionHost, capTarget); changed(captionHost, 'o', props.dimmed); }
    else if (changed(captionHost, 'o', props.dimmed)) animateTo(captionHost, capTarget, r.reduce ? REDUCED : tween(250, DEFAULT_EASE));
    const shiftTarget = { x: props.dimmed && !r.reduce ? -40 : 0 };
    if (!captionShift.dataset.placed) { captionShift.dataset.placed = '1'; setTo(captionShift, shiftTarget); changed(captionShift, 'x', shiftTarget.x); }
    else if (changed(captionShift, 'x', shiftTarget.x)) animateTo(captionShift, shiftTarget, r.reduce ? REDUCED : SPRING_DRIFT);
    updateCaption(r, focused, nameSize);

    updateStamps(r);
    updateRail(r, years);
    updatePlate(r, focused, focusIndex);
    updatePhoneBar(r, focused);
    updatePager(r);
    live.textContent = focused && !props.dimmed ? (focused.isAdd ? t('New map') : mapFlowerLabel(focused.info)) : '';
    st.firstRender = false;
  }

  // ── mount ──
  computeFlowers();
  setTo(root, { opacity: 0 });
  render();
  animateTo(root, { opacity: 1 }, tween(300, EASE_OUT));
  later(() => { st.entering = false; render(); }, 1100);

  return {
    el: root,

    /**
     * The line meets the wall between years (stage): it starts the step by `delta` along the
     * strand, is held back softly, and the year stamp at the wall swells.
     */
    bump(delta, year) {
      if (gone) return;
      // The stamp turns crimson for a moment (also the whole bump under reduced motion).
      // So does the year on the timeline, which is always in sight (a stamp may be hidden).
      const stamp = stamps.get(year)?.el;
      const railYear = [...root.querySelectorAll('.gs-garden-railyear')].find(el => el.textContent === String(year));
      [stamp, railYear].forEach(el => el?.classList.add('is-wall'));
      later(() => [stamp, railYear].forEach(el => el?.classList.remove('is-wall')), 700);
      if (prefersReducedMotion()) return;
      const a = (lineAngle * Math.PI) / 180;
      const dx = -Math.sign(delta) * 18 * Math.cos(a);
      const dy = Math.sign(delta) * 18 * Math.sin(a);
      const push = [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${f1(dx)}px, ${f1(dy)}px)`, offset: 0.3 },
        { transform: 'translate(0, 0)' },
      ];
      // The head hosts are display: contents, so each flower moves on its own.
      [decor, ...headsHost.children, ...hoverHost.children]
        .forEach(el => el.animate(push, { duration: 440, easing: 'ease-out', composite: 'add' }));
      railYear?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.6)', offset: 0.3 }, { transform: 'scale(1)' }],
        { duration: 480, easing: 'ease-out' },
      );
      stamp?.querySelector('.gs-garden-stampbody')?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.3 }, { transform: 'scale(1)' }],
        { duration: 480, easing: 'ease-out' },
      );
    },

    update(next) {
      if (gone) return;
      props = { ...props, ...next };
      computeFlowers();
      render();
    },

    /** The exit: heads shrink back into their nodes (or fade), then the section fades out. */
    leave() {
      if (gone) return Promise.resolve();
      const reduce = prefersReducedMotion();
      const toTitle = ctx.nav.get().scene === 'title';
      gone = true;
      timers.forEach(clearTimeout);
      timers.clear();
      const r = { reduce };
      const jobs = [];
      const fade = reduce ? REDUCED : { duration: 0.26 * BACK_SPEED * 1000, easing: DEFAULT_EASE };
      jobs.push(settled(animateTo(root, { opacity: 0 }, fade, { delay: reduce ? 0 : 0.24 * BACK_SPEED * 1000 })));
      heads.forEach(head => jobs.push(exitHead(head, toTitle, r)));
      if (hoverCap) hoverCap.el.remove();
      clearTimeout(menuHideTimer);
      if (menuBubble) menuBubble.el.remove();
      phoneBar?.setHidden(true);
      pager?.el.classList.add('is-hidden');
      return Promise.all(jobs).then(() => {});
    },
  };
}
