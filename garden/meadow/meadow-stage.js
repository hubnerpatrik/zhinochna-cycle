// garden/meadow/meadow-stage.js — the garden, the month's flower and the day sheet as one canvas.
// ─────────────────────────────────────────────
// Port of the approved prototype v4 (Patrik, 2026-12-16). One full-window stage shows the
// meadow of months, opens a month into its half flower and peels a day petal onto a parchment
// sheet. The same flower element travels between the scenes, so every change of scene is one
// continuous move. The router stays in charge: `show(state, data)` is called with the scene of
// the URL and the stage animates from what it shows to that scene. Clicks inside the stage ask
// the router (through `actions`) and never change the scene by themselves.
//
// Motion rules (Patrik): transform and opacity only, transitions at tempo 0.5, a click during a
// transition speeds up the rest (motion-core.js), no keyboard hint bars.

import { t, getLocale } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { EASE, REDUCED_TEMPO, createMotionClock } from '../motion-core.js';
import { cssImage, brushImage, parchmentImage, washImage } from './textures.js';
import { PETAL_DEFS, PETAL_SPARKS, PETAL_PAINT } from './day-look.js';
import { petalPath, HEART } from './petal-shape.js';
import { buildGerbera, setPose, setSpin, turnLabelsUpright, drawStem, petalInWindow } from './gerbera.js';
import { unitOf, measureLine, headPlace, offsetAt, scaleAt, opacityAt } from './meadow-line.js';
import { takeFlight, flightPoint, loginMonth } from './handoff.js';
import { monthTitle, monthAfterDay, weekday, longDate, shortDate, cycleWords, monthFacts, dayFacts } from './meadow-words.js';

const NS = 'http://www.w3.org/2000/svg';
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const nearestTurn = (current, target) => target + 360 * Math.round((current - target) / 360);
const turnLerp = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;
const TILTS = [-6, 4, -5, 5, -4, 3, -3];
const SELECTED_TURN = 40; // the selected petal points up and to the right, toward the headline
const WHEEL_STEP = { garden: 70, flower: 55 };

const svg = (document, tag, attributes = {}, parent = null) => {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  parent?.append(element);
  return element;
};

const SKELETON = `
  <style class="dm-paint"></style><style class="dm-place"></style>
  <svg class="dm-bg" aria-hidden="true" preserveAspectRatio="none"><defs><linearGradient id="dm-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9ec"/><stop offset=".55" stop-color="#f8ece8"/><stop offset="1" stop-color="#f3eee6"/></linearGradient>
    <filter id="dm-clone-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#463228" flood-opacity="0"/></filter></defs>
    <rect class="dm-ground" width="100%" height="100%" fill="url(#dm-ground)"/><image class="dm-sky" preserveAspectRatio="none"/><image class="dm-meadow" preserveAspectRatio="none"/><image class="dm-daytint" preserveAspectRatio="none"/></svg>
  <div class="dm-band" aria-hidden="true"></div><div class="dm-grain" aria-hidden="true"></div>
  <svg class="dm-layer dm-garden-layer"><defs>${PETAL_DEFS}</defs><g class="dm-cam"><g class="dm-helix" aria-hidden="true"></g><path class="dm-line2" aria-hidden="true"/><path class="dm-line" aria-hidden="true"/><g class="dm-leaves" aria-hidden="true"></g><g class="dm-buds-stems" aria-hidden="true"></g><g class="dm-focus" aria-hidden="true"></g><g class="dm-flowers"></g><g class="dm-names" aria-hidden="true"></g></g></svg>
  <svg class="dm-layer dm-hero-layer"><g class="dm-hero"></g></svg>
  <svg class="dm-layer dm-fx-layer" aria-hidden="true"><g class="dm-fx"></g></svg>
  <div class="dm-ui dm-garden-ui">
    <div class="dm-year-ghost dm-stg" aria-hidden="true"></div>
    <div class="dm-info">
      <div class="dm-stg"><span class="dm-tag d-cap dm-ink dm-info-tag"></span></div>
      <h2 class="dm-info-month dm-num dm-stg"></h2>
      <div class="dm-info-year dm-stg"></div>
      <hr class="dm-stg">
      <p class="dm-stg"><span class="dm-w-recorded"></span>: <b class="dm-info-recorded"></b></p>
      <p class="dm-stg"><span class="dm-w-last"></span>: <b class="dm-info-last"></b></p>
      <div class="dm-stg"><button type="button" class="dm-link dm-hit" data-meadow="open-month"></button></div>
    </div>
    <div class="dm-focus-ui" aria-hidden="true">
      <div class="dm-focus-line"></div>
      <div class="dm-focus-num"><span class="dm-focus-year"></span><i></i><b class="dm-focus-month"></b></div>
      <div class="dm-focus-brush"></div>
      <div class="dm-focus-name"></div>
      <div class="dm-focus-tag"><span class="dm-tag d-cap dm-butter"></span></div>
    </div>
    <button type="button" class="dm-write dm-stg dm-hit" data-meadow="write-today"><b></b><span></span></button>
  </div>
  <div class="dm-ui dm-flower-ui">
    <div class="dm-flower-back">
      <button type="button" class="dm-back dm-hit dm-stg" data-meadow="garden"></button>
      <h2 class="dm-flower-month dm-stg"></h2>
    </div>
    <div class="dm-headline" aria-live="polite">
      <div class="dm-stg"><span class="dm-kick d-cap"></span></div>
      <div class="dm-date dm-stg"><span class="dm-num dm-date-num"></span><small class="dm-date-month d-cap"></small></div>
      <div class="dm-date-sub dm-stg"></div>
      <div class="dm-facts dm-stg"></div>
      <button type="button" class="dm-link dm-open-day dm-hit dm-stg" data-meadow="open-day"></button>
    </div>
    <div class="dm-legend dm-stg" aria-hidden="true"></div>
  </div>
  <div class="dm-ui dm-day-ui">
    <div class="dm-week-ghost dm-stg" aria-hidden="true"></div>
    <svg class="dm-day-rings" aria-hidden="true"></svg>
    <div class="dm-day-back"><button type="button" class="dm-back dm-hit dm-stg" data-meadow="flower"></button></div>
    <div class="dm-day-head"><h2 class="dm-day-title dm-stg" tabindex="-1"></h2><div class="dm-day-sub dm-stg"></div></div>
    <div class="dm-petal-num dm-stg" aria-hidden="true"><span class="dm-num"></span></div>
    <div class="dm-sheet dm-stg">
      <div class="dm-sheet-paper" aria-hidden="true"></div>
      <div class="dm-sheet-band"><b class="dm-band-day"></b><i aria-hidden="true"></i><b class="dm-band-month"></b><em class="dm-band-weekday"></em><span class="dm-saved" aria-hidden="true"></span></div>
      <div class="dm-rows"></div>
    </div>
    <button type="button" class="dm-link dm-day-done dm-hit dm-stg" data-meadow="flower"></button>
  </div>`;

/**
 * Mounts the meadow into `root`. `actions` asks the router: openMonth(key), openDay(key),
 * toGarden(), toFlower(monthKey), stepMonth(direction, which), selectDay(key), writeToday().
 * `mountEditor(slot, dayKey)` fills the sheet's rows with the day editor.
 */
export function createMeadowStage({ root, document = globalThis.document, actions = {}, mountEditor = () => {}, clock = createMotionClock() }) {
  const view = document.defaultView ?? globalThis;
  root.classList.add('dm-stage');
  root.innerHTML = SKELETON;
  const $ = selector => root.querySelector(selector);
  const ui = { garden: $('.dm-garden-ui'), flower: $('.dm-flower-ui'), day: $('.dm-day-ui') };
  const layers = { cam: $('.dm-cam'), flowers: $('.dm-flowers'), focus: $('.dm-focus'), names: $('.dm-names'), hero: $('.dm-hero'), fx: $('.dm-fx') };

  let W = view.innerWidth;
  let H = view.innerHeight;
  let K = unitOf(W, H);
  let line = measureLine(W, H);
  let data = null;
  let flowers = [];
  let buds = [];
  let helix = [];
  let leaves = [];
  let gardenKey = '';
  let shown = null; // the scene the stage shows: { scene, month, day }
  let wanted = null; // the scene the router asks for
  let running = false;
  let entered = false;
  let active = false;
  let wheelSum = 0;
  let clone = null;
  const S = { focus: 0, focusTarget: 0, hero: null, sel: 0, spinTarget: 0 };

  // ─── textures: painted once per window size, written to the stage's own style sheet ───
  const paintSheet = $('.dm-paint');
  const placeSheet = $('.dm-place');
  const STATIC_BRUSHES = [
    ['--dm-brush-ink', brushImage(260, 44, '#1f1a17', { seed: 2, amp: 0.04, inset: 0.08, frayStart: 0.04, frayEnd: 0.06, spatter: 0 })],
    ['--dm-brush-butter', brushImage(220, 40, '#ecc77f', { seed: 4, amp: 0.04, inset: 0.08, frayStart: 0.04, frayEnd: 0.06, spatter: 0 })],
    ['--dm-brush-coral', brushImage(320, 56, '#c84a32', { seed: 6, amp: 0.05, inset: 0.08, frayEnd: 0.2, spatter: 6 })],
    ['--dm-brush-button', brushImage(340, 110, '#1f1a17', { seed: 12, amp: 0.04, inset: 0.08, frayStart: 0.05, frayEnd: 0.1, spatter: 5 })],
  ].map(([name, image]) => `${name}:${cssImage(image)}`).join(';');
  const rasterUrls = new Map();
  function rasterise(svgText, width, height) {
    return new Promise(resolve => {
      const picture = new view.Image();
      picture.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return resolve(null);
        context.drawImage(picture, 0, 0, width, height);
        canvas.toBlob(blob => resolve(blob ? view.URL.createObjectURL(blob) : null));
      };
      picture.onerror = () => resolve(null);
      picture.src = `data:image/svg+xml,${encodeURIComponent(svgText)}`;
    });
  }
  function paintTextures() {
    const w = Math.round(W);
    const h = Math.round(H);
    const image = (selector, svgText, x, y, width, height) => {
      const element = $(selector);
      element.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(svgText)}`);
      // The washes are filtered SVG; re-rendering their noise on every frame of a glide is what
      // stutters. Rasterise each one once into a bitmap and paint that instead.
      rasterise(svgText, Math.round(width), Math.round(height)).then(url => {
        if (!url || !element.isConnected) return;
        const previous = rasterUrls.get(element);
        if (previous) view.URL.revokeObjectURL(previous);
        rasterUrls.set(element, url);
        element.setAttribute('href', url);
      });
      element.setAttribute('x', String(x));
      element.setAttribute('y', String(y));
      element.setAttribute('width', String(width));
      element.setAttribute('height', String(height));
    };
    $('.dm-bg').setAttribute('viewBox', `0 0 ${w} ${h}`);
    image('.dm-sky', washImage(w, h, 'sky'), 0, 0, w, h);
    image('.dm-meadow', washImage(w, h, 'meadow'), -0.06 * w, -0.02 * h, 1.12 * w, 1.04 * h);
    image('.dm-daytint', washImage(w, h, 'day'), 0, 0, w, h);
    const band = cssImage(brushImage(Math.round(w * 0.46), Math.round(h * 1.2), '#1f1a17', { seed: 7, amp: 0.012, inset: 0.03, frayEnd: 0, spatter: 0, rough: 2.2, vertical: true }));
    const paper = cssImage(parchmentImage(Math.round(w * 0.49), Math.round(h * 0.82)));
    const sheetBand = cssImage(brushImage(Math.round(w * 0.39), Math.round(h * 0.105), '#1f1a17', { seed: 3, amp: 0.05, inset: 0.08, frayEnd: 0.06, spatter: 4 }));
    const focusBrush = cssImage(brushImage(Math.round(w * 0.46), Math.round(h * 0.11), '#c84a32', { seed: 11, amp: 0.06, inset: 0.1, frayStart: 0.1, frayEnd: 0.08, spatter: 9 }));
    paintSheet.textContent = `.dm-stage{--dm-tempo:${clock.tempo};${STATIC_BRUSHES}}`
      + `.dm-stage .dm-band{background-image:${band}}.dm-stage .dm-sheet-paper{background-image:${paper}}`
      + `.dm-stage .dm-sheet-band{background-image:${sheetBand}}.dm-stage .dm-focus-brush{background-image:${focusBrush}}`;
  }
  // Positions of the HTML pieces that follow the drawing (written when they change, never per frame).
  const placed = { focus: '', petal: '' };
  const writePlaces = () => { placeSheet.textContent = placed.focus + placed.petal; };

  // ─── garden: build ───
  const gardenSignature = garden => garden.months.map(month => `${month.key}:${month.isBud ? 'b' : month.petals.join(',')}`).join('|');

  function buildGarden() {
    const garden = data.garden;
    const signature = gardenSignature(garden);
    if (signature === gardenKey) {
      for (const flower of flowers) flower.paint(data.monthOf(flower.month.key), data.entries);
      return;
    }
    gardenKey = signature;
    for (const flower of flowers) flower.group.remove();
    for (const bud of buds) { bud.group.remove(); bud.stem.remove(); bud.name.remove(); }
    layers.names.replaceChildren();
    flowers = [];
    buds = [];
    garden.months.forEach((month, index) => {
      if (month.isBud) {
        const stem = svg(document, 'path', { class: 'dm-bud-stem' }, $('.dm-buds-stems'));
        const group = svg(document, 'g', { class: 'dm-bud', 'aria-hidden': 'true' }, layers.flowers);
        const sway = svg(document, 'g', { class: 'dm-sway' }, group);
        const head = svg(document, 'g', {}, sway);
        svg(document, 'path', { d: 'M0,6 C-14,-6 -12,-34 0,-46 C12,-34 14,-6 0,6Z', fill: 'url(#dm-bud)', stroke: 'rgba(80,110,70,.6)', 'stroke-width': 1 }, head);
        svg(document, 'path', { d: 'M0,6 C-8,-4 -9,-22 -3,-34', fill: 'none', stroke: 'rgba(80,110,70,.45)', 'stroke-width': 1 }, head);
        svg(document, 'path', { d: 'M-9,4 C-14,-6 -6,-12 0,-4 C6,-12 14,-6 9,4Z', fill: '#a9c79a', stroke: 'rgba(80,110,70,.6)', 'stroke-width': 0.8 }, head);
        const name = svg(document, 'text', { class: 'dm-name' }, layers.names);
        name.textContent = `${monthTitle(month.key)}${month.key.slice(0, 4) !== data.todayKey.slice(0, 4) ? ` ${month.key.slice(0, 4)}` : ''}`;
        buds.push({ index, month, group, head, stem, name });
        return;
      }
      const flower = buildGerbera(document, layers.flowers, data.monthOf(month.key), data.entries);
      flower.index = index;
      flower.tilt = TILTS[index % TILTS.length];
      flower.name = svg(document, 'text', { class: 'dm-name' }, layers.names);
      flower.name.textContent = monthTitle(month.key);
      flower.hit.setAttribute('role', 'button');
      flower.hit.setAttribute('aria-label', `${monthTitle(month.key)} ${month.year}`);
      flower.hit.setAttribute('tabindex', '-1');
      flower.hit.dataset.month = month.key;
      flowers.push(flower);
    });
    const helixGroup = $('.dm-helix');
    helixGroup.replaceChildren();
    helix = [svg(document, 'path', { class: 'dm-strand' }, helixGroup), svg(document, 'path', { class: 'dm-strand' }, helixGroup)];
    const leavesGroup = $('.dm-leaves');
    leavesGroup.replaceChildren();
    leaves = Array.from({ length: Math.max(0, garden.months.length - 1) }, () => svg(document, 'path', { class: 'dm-leaf', d: petalPath(16, 7, 0.3) }, leavesGroup));
  }

  const flowerOf = monthKey => flowers.find(flower => flower.month.key === monthKey) ?? null;

  // ─── garden: place every head for the current (gliding) focus ───
  function placeGarden() {
    const focus = S.focus;
    for (const flower of flowers) {
      const place = headPlace(flower.index, focus, line, K);
      flower.anchor = place.anchor;
      flower.gardenPose = { x: place.x, y: place.y, rot: flower.tilt, s: place.radius / 100 };
      flower.gardenOpacity = place.opacity;
      const far = place.distance > 7;
      flower.group.classList.toggle('is-far', far);
      flower.name.classList.toggle('is-far', far);
      if (far) continue;
      flower.stem.setAttribute('stroke-width', ((3 * K) / flower.gardenPose.s).toFixed(2));
      if (flower !== S.hero) {
        setPose(flower, flower.gardenPose);
        drawStem(flower);
        if (!flower.hiding) flower.group.setAttribute('opacity', String(place.opacity));
      }
      flower.name.setAttribute('x', place.x.toFixed(1));
      flower.name.setAttribute('y', (place.y + place.radius * 1.24).toFixed(1));
      flower.name.setAttribute('font-size', (19 * K * place.scale).toFixed(1));
      if (!flower.hiding) flower.name.setAttribute('opacity', (clamp(place.distance * 1.6, 0, 1) * place.opacity).toFixed(2));
    }
    buds.forEach((bud, k) => {
      const place = headPlace(bud.index, focus, line, K);
      const scale = place.scale * K * 1.35;
      bud.group.setAttribute('transform', `translate(${place.x.toFixed(1)} ${place.y.toFixed(1)}) rotate(${k ? 8 : -6}) scale(${scale.toFixed(3)})`);
      const bx = place.x - place.normal[0] * 6 * scale;
      const by = place.y - place.normal[1] * 6 * scale;
      const [ax, ay] = place.anchor;
      bud.stem.setAttribute('d', `M${ax.toFixed(1)},${ay.toFixed(1)} Q${(ax + (bx - ax) * 0.3).toFixed(1)},${(ay + (by - ay) * 0.6).toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`);
      bud.stem.setAttribute('stroke-width', (2.4 * K).toFixed(2));
      bud.name.setAttribute('x', (place.x - 10 * K).toFixed(1));
      bud.name.setAttribute('y', (place.y - 62 * K * place.scale).toFixed(1));
      bud.name.setAttribute('font-size', (18 * K * place.scale).toFixed(1));
      if (!bud.hiding) {
        bud.group.setAttribute('opacity', String(place.opacity));
        bud.stem.setAttribute('opacity', String(place.opacity));
        bud.name.setAttribute('opacity', (place.opacity * 0.9).toFixed(2));
      }
    });
    // a double hairline strand winds round the stem line, crossing it at every month
    const amp = 9 * K;
    let one = '';
    let two = '';
    for (let i = 0; i <= 160; i += 1) {
      const s = (i / 160) * line.length;
      const { point, tangent } = line.at(s);
      const offset = offsetAt(s - line.bend, K);
      const fade = clamp(1 - Math.abs(offset) / 5, 0.25, 1);
      const v = amp * Math.sin(Math.PI * (offset + focus)) * fade;
      one += `${i ? 'L' : 'M'}${(point[0] + tangent[1] * v).toFixed(1)},${(point[1] - tangent[0] * v).toFixed(1)}`;
      two += `${i ? 'L' : 'M'}${(point[0] - tangent[1] * v).toFixed(1)},${(point[1] + tangent[0] * v).toFixed(1)}`;
    }
    helix[0]?.setAttribute('d', one);
    helix[1]?.setAttribute('d', two);
    leaves.forEach((leaf, k) => {
      const offset = k + 0.5 - focus;
      const { point, tangent } = line.at(line.bend + Math.sign(offset) * 205 * K * (1 - 0.86 ** Math.abs(offset)) / 0.14);
      const angle = (Math.atan2(tangent[1], tangent[0]) * 180) / Math.PI;
      leaf.setAttribute('transform', `translate(${point[0].toFixed(1)} ${point[1].toFixed(1)}) rotate(${(angle + (k % 2 ? -120 : -60)).toFixed(1)}) scale(${(K * scaleAt(Math.abs(offset))).toFixed(3)})`);
      leaf.setAttribute('opacity', String(opacityAt(Math.abs(offset))));
    });
  }

  // ─── garden: the words of the focused month ───
  let headShown = '';
  function setGardenHead(index) {
    const month = data.garden.months[index];
    if (!month || month.key === headShown) return;
    headShown = month.key;
    const model = data.monthOf(month.key);
    const facts = monthFacts(model);
    const name = monthTitle(month.key);
    swapText($('.dm-info-month'), name);
    $('.dm-info-year').textContent = String(month.year);
    $('.dm-year-ghost').textContent = String(month.year);
    $('.dm-info-tag').textContent = [data.mapName, facts.cycle != null ? `${t('cycle', 'status')} ${facts.cycle}` : ''].filter(Boolean).join(' · ');
    $('.dm-info-recorded').textContent = String(facts.recorded);
    $('.dm-info-last').textContent = facts.lastKey ? shortDate(facts.lastKey) : '—';
    $('.dm-focus-year').textContent = String(month.year);
    $('.dm-focus-month').textContent = String(month.month).padStart(2, '0');
    $('.dm-focus-name').textContent = name;
    $('.dm-focus-tag').hidden = !month.isCurrent;
  }

  function swapText(element, text) {
    if (element.textContent === text) return;
    element.textContent = text;
    element.classList.add('is-fresh');
    view.requestAnimationFrame(() => view.requestAnimationFrame(() => element.classList.remove('is-fresh')));
  }

  // compass rings round the focused head, a faint large circle and the month's day markers
  function buildFocus() {
    const focus = layers.focus;
    focus.replaceChildren();
    const flower = flowers.find(item => item.index === Math.round(S.focus));
    for (const item of flowers) item.hit.setAttribute('tabindex', item === flower ? '0' : '-1');
    if (!flower) { hideFocus(); return; }
    const place = headPlace(flower.index, flower.index, line, K);
    const { radius: R, x: cx, y: cy } = place;
    svg(document, 'circle', { class: 'dm-hair', cx, cy, r: R * 1.2 }, focus);
    svg(document, 'circle', { class: 'dm-hair', cx, cy, r: R * 1.34 }, focus);
    svg(document, 'circle', { class: 'dm-hair', cx, cy, r: 0.56 * H, opacity: 0.5 }, focus);
    for (let a = 0; a < 360; a += 6) {
      const r1 = R * 1.34;
      const r2 = r1 + (a % 30 ? 5 : 11) * K;
      const rad = (a * Math.PI) / 180;
      svg(document, 'line', { class: 'dm-tick', x1: cx + Math.cos(rad) * r1, y1: cy + Math.sin(rad) * r1, x2: cx + Math.cos(rad) * r2, y2: cy + Math.sin(rad) * r2 }, focus);
    }
    const top = 0.07 * H;
    const bottom = cy - R * 1.42;
    const days = flower.month.days;
    const stepY = (bottom - top) / Math.max(1, days.length - 1);
    svg(document, 'path', { class: 'dm-marker-stem', d: `M${cx},${bottom + 8 * K} L${cx},${top - 10 * K}` }, focus);
    const leaf = petalPath(13 * K, 5.2 * K, 0);
    days.forEach((day, i) => {
      const state = flower.petals[i]?.state ?? 'empty';
      const y = bottom - i * stepY;
      const side = i % 2 ? 1 : -1;
      const paint = PETAL_PAINT[state];
      svg(document, 'path', {
        d: leaf,
        transform: `translate(${cx} ${y}) rotate(${side * 58})`,
        fill: state === 'empty' || state === 'future' ? 'none' : paint.fill,
        stroke: state === 'empty' ? 'rgba(110,90,80,.5)' : paint.stroke,
        'stroke-width': 1,
        ...(state === 'future' ? { 'stroke-dasharray': '2 2' } : {}),
      }, focus);
      if (day.isToday) {
        svg(document, 'circle', { class: 'dm-today-ring', cx: cx + side * 7 * K, cy: y - 5 * K, r: 7.5 * K }, focus);
        svg(document, 'circle', { class: 'dm-today-ring', cx: cx + side * 7 * K, cy: y - 5 * K, r: 4.4 * K }, focus);
        svg(document, 'text', { class: 'dm-marker-label', x: cx - 22 * K, y: y - K, 'text-anchor': 'end' }, focus).textContent = `${day.day} · ${t('today')}`;
      }
    });
    svg(document, 'text', { class: 'dm-marker-label', x: cx + 16 * K, y: bottom + 4 * K }, focus).textContent = '1';
    svg(document, 'text', { class: 'dm-marker-label', x: cx + 16 * K, y: top + 4 * K }, focus).textContent = String(days.length);
    placed.focus = `.dm-stage .dm-focus-ui{transform:translate(${(cx + R * 1.62).toFixed(0)}px,${cy.toFixed(0)}px)}`;
    writePlaces();
    $('.dm-focus-ui').classList.remove('is-off');
    focus.classList.remove('is-off');
  }
  function hideFocus() {
    layers.focus.classList.add('is-off');
    $('.dm-focus-ui').classList.add('is-off');
  }

  function focusTo(index) {
    const target = clamp(index, 0, flowers.length - 1);
    if (target === S.focusTarget) return;
    S.focusTarget = target;
    hideFocus();
    setGardenHead(flowers[target]?.index ?? target);
  }

  // ─── layout ───
  function layout() {
    W = view.innerWidth;
    H = view.innerHeight;
    K = unitOf(W, H);
    line = measureLine(W, H);
    for (const layer of root.querySelectorAll('svg.dm-layer, svg.dm-day-rings')) layer.setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('.dm-line').setAttribute('d', line.path);
    $('.dm-line').setAttribute('stroke-width', (4.2 * K).toFixed(2));
    $('.dm-line2').setAttribute('d', line.path);
    $('.dm-line2').setAttribute('stroke-width', (1.4 * K).toFixed(2));
    $('.dm-line2').setAttribute('transform', `translate(${(1.6 * K).toFixed(1)} ${(1.8 * K).toFixed(1)})`);
    paintTextures();
    if (!data) return;
    placeGarden();
    if (shown?.scene === 'garden' && !clock.busy) buildFocus();
    if (S.hero && shown?.scene === 'flower') setPose(S.hero, flowerPose());
    if (S.hero && shown?.scene === 'day') setPose(S.hero, restPose());
    if (shown?.scene === 'day' && clone) { drawClone(dayPose()); placeDayPetal(); }
  }
  let resizeFrame = 0;
  view.addEventListener('resize', () => {
    view.cancelAnimationFrame(resizeFrame);
    resizeFrame = view.requestAnimationFrame(() => { if (active) layout(); });
  });

  // ─── poses ───
  const flowerPose = () => ({ x: 0.035 * W, y: 0.985 * H, rot: 0, s: (0.9 * H) / 100 });
  const restPose = () => ({ x: 1.02 * W, y: 0.5 * H, rot: -8, s: (0.42 * H) / 100 });
  const dayPose = () => ({ x: 0.105 * W, y: 0.66 * H, dir: -12, L: 0.33 * W, Wd: 0.33 * W * 0.15 });
  const setCamera = (ox, oy, k, opacity) => {
    layers.cam.setAttribute('transform', `translate(${ox} ${oy}) scale(${k}) translate(${-ox} ${-oy})`);
    layers.cam.setAttribute('opacity', String(opacity));
  };
  const slideBackground = x => {
    $('.dm-meadow').setAttribute('transform', `translate(${(x * 0.6).toFixed(1)} 0)`);
    $('.dm-sky').setAttribute('transform', `translate(${(x * 0.3).toFixed(1)} 0)`);
  };
  const setScene = name => { root.dataset.scene = name; };
  const setBand = on => {
    root.classList.toggle('has-band', on);
    root.closest('.app')?.classList.toggle('d-meadow-band', on);
  };
  const showUI = (name, on) => ui[name].classList.toggle('is-shown', on);

  // ─── small effects ───
  function burst(x, y, colors, count = 7, distance = 46, ringColor = '#e3a0ae') {
    const group = svg(document, 'g', {}, layers.fx);
    const sparks = Array.from({ length: count }, (_, i) => ({
      el: svg(document, 'ellipse', { rx: 3.2 * K, ry: 1.6 * K, fill: colors[i % colors.length] }, group),
      angle: (i / count) * Math.PI * 2 + Math.random() * 0.6,
      reach: distance * (0.6 + Math.random() * 0.6) * K,
      turn: Math.random() * 180,
    }));
    const ring = svg(document, 'circle', { cx: x, cy: y, r: 4, fill: 'none', stroke: ringColor, 'stroke-width': 1.6 }, group);
    clock.tween(900, (e, p) => {
      for (const spark of sparks) {
        spark.el.setAttribute('transform', `translate(${x + Math.cos(spark.angle) * spark.reach * e} ${y + Math.sin(spark.angle) * spark.reach * e + 10 * p * p * K}) rotate(${spark.turn + 120 * p})`);
        spark.el.setAttribute('opacity', String(1 - p));
      }
      ring.setAttribute('r', String(Math.max(0, 4 + 44 * K * e)));
      ring.setAttribute('opacity', String(0.9 * (1 - p)));
    }, EASE.out5).then(() => group.remove());
  }

  // ─── garden ⇄ flower ───
  function toHero(flower) {
    flower.home = flower.group.nextSibling;
    layers.hero.append(flower.group);
    flower.group.classList.add('is-hero');
    flower.spin.removeAttribute('aria-hidden');
    flower.group.setAttribute('opacity', '1');
    flower.stem.setAttribute('opacity', '0');
    S.hero = flower;
  }
  function backToGarden(flower) {
    flower.group.classList.remove('is-hero', 'is-labelled', 'is-ready');
    flower.spin.setAttribute('aria-hidden', 'true');
    flower.group.removeAttribute('opacity');
    flower.stem.removeAttribute('opacity');
    for (const petal of flower.petals) petal.group.classList.remove('is-selected', 'is-gone', 'is-far');
    if (flower.home?.parentNode === layers.flowers) layers.flowers.insertBefore(flower.group, flower.home);
    else layers.flowers.append(flower.group);
    setSpin(flower, 0);
    if (S.hero === flower) S.hero = null;
    placeGarden();
  }
  function showLabels(flower, selected) {
    for (const petal of flower.petals) {
      const d = Math.min(Math.abs(petal.index - selected), flower.count - Math.abs(petal.index - selected));
      petal.group.dataset.ring = String(Math.min(d, 10));
    }
    turnLabelsUpright(flower);
    flower.group.classList.add('is-labelled');
  }
  function markSelected(flower, index) {
    for (const petal of flower.petals) {
      petal.group.classList.toggle('is-selected', petal.index === index);
      let v = (((petal.index - index) % flower.count) + flower.count) % flower.count;
      if (v > flower.count / 2) v -= flower.count;
      petal.group.classList.toggle('is-far', v !== petal.index - index);
      petal.group.setAttribute('tabindex', petal.index === index ? '0' : '-1');
    }
    const group = flower.petals[index]?.group;
    group?.parentNode.append(group);
  }

  async function openFlower(flower, selected) {
    showUI('garden', false);
    hideFocus();
    toHero(flower);
    const start = { ...flower.gardenPose };
    let [ux, uy] = [start.x - flower.anchor[0], start.y - flower.anchor[1]];
    const length = Math.hypot(ux, uy) || 1;
    ux /= length;
    uy /= length;
    // 1 · bloom: the head swells and rises off the line, its stem melts back into the vine
    burst(start.x, start.y, [], 0, 0, '#c9b6ee');
    await clock.tween(560, e => {
      setPose(flower, { ...start, x: start.x + ux * 16 * K * e, y: start.y + uy * 16 * K * e, s: start.s * (1 + 0.1 * e), rot: start.rot * (1 - e * 0.5) });
      setCamera(start.x, start.y, 1, 1 - 0.25 * e);
    }, EASE.out);
    // 2 · zoom: the flower swings toward you and becomes the scene
    const from = { ...flower.pose };
    const to = flowerPose();
    const control = { x: lerp(from.x, to.x, 0.7), y: from.y + (to.y - from.y) * 0.1 };
    const turnFrom = flower.spinTurn;
    const turnTo = nearestTurn(turnFrom, SELECTED_TURN - selected * flower.step);
    S.sel = selected;
    S.spinTarget = turnTo;
    markSelected(flower, selected);
    setScene('flower');
    let labelled = false;
    await clock.tween(1750, (e, p) => {
      const u = 1 - e;
      const wobble = 3 * Math.exp(-4 * p) * Math.sin(p * 14);
      setSpin(flower, lerp(turnFrom, turnTo, EASE.inOut(Math.min(1, p * 1.05))));
      setPose(flower, {
        x: u * u * from.x + 2 * u * e * control.x + e * e * to.x,
        y: u * u * from.y + 2 * u * e * control.y + e * e * to.y,
        rot: lerp(from.rot, 0, e) + wobble,
        s: from.s * (to.s / from.s) ** e,
      });
      setCamera(from.x, from.y, 1 + 0.45 * e, 0.75 * (1 - EASE.out(Math.min(1, p * 1.5))));
      slideBackground(-160 * e * K);
      if (p > 0.6 && !labelled) { labelled = true; showLabels(flower, selected); }
    }, EASE.camera);
    flower.group.classList.add('is-ready');
    fillFlowerUI(selected);
    setBand(true);
    showUI('flower', true);
  }

  async function closeFlower() {
    const flower = S.hero;
    showUI('flower', false);
    flower.group.classList.remove('is-ready', 'is-labelled');
    setBand(false);
    setScene('garden');
    S.focus = S.focusTarget = flowers.indexOf(flower);
    placeGarden();
    await clock.wait(300);
    const from = { ...flower.pose };
    const to = flower.gardenPose;
    const control = { x: lerp(to.x, from.x, 0.78), y: to.y + (from.y - to.y) * 0.12 };
    const turnFrom = flower.spinTurn;
    const turnTo = nearestTurn(turnFrom, 0);
    for (const petal of flower.petals) petal.group.classList.remove('is-selected', 'is-far');
    await clock.tween(1600, (e, p) => {
      const u = 1 - e;
      flower.stem.setAttribute('opacity', String(clamp((p - 0.7) / 0.3, 0, 1)));
      setSpin(flower, lerp(turnFrom, turnTo, e));
      setPose(flower, {
        x: u * u * from.x + 2 * u * e * control.x + e * e * to.x,
        y: u * u * from.y + 2 * u * e * control.y + e * e * to.y,
        rot: lerp(0, to.rot, e),
        s: from.s * (to.s / from.s) ** e,
      });
      drawStem(flower);
      setCamera(to.x, to.y, 1 + 0.45 * (1 - e), EASE.sine(clamp(p * 1.3 - 0.15, 0, 1)));
      slideBackground(-160 * (1 - e) * K);
    }, EASE.camera);
    flower.stem.removeAttribute('opacity');
    // settle: back on its stem, a small dip like a branch taking weight
    await clock.tween(700, (e, p) => setPose(flower, { ...to, y: to.y + Math.sin(p * Math.PI) * 5 * K * (1 - p * 0.5) }), EASE.linear);
    backToGarden(flower);
    setCamera(0, 0, 1, 1);
    headShown = '';
    setGardenHead(flower.index);
    buildFocus();
    showUI('garden', true);
  }

  async function swapMonth(next, direction, selected) {
    const flower = S.hero;
    showUI('flower', false);
    flower.group.classList.remove('is-ready');
    const pose = flowerPose();
    toHero(next);
    const turnTo = SELECTED_TURN - selected * next.step;
    setSpin(next, turnTo + 70 * direction);
    setPose(next, { ...pose });
    next.group.setAttribute('opacity', '0');
    markSelected(next, selected);
    showLabels(next, selected);
    const turnFrom = flower.spinTurn;
    await clock.tween(1300, (e, p) => {
      setSpin(flower, turnFrom - 80 * direction * e);
      flower.group.setAttribute('opacity', String(1 - EASE.out(Math.min(1, p * 1.3))));
      setPose(flower, { ...pose, x: pose.x - 40 * K * e, y: pose.y + 40 * K * e });
      setSpin(next, turnTo + 70 * direction * (1 - e));
      next.group.setAttribute('opacity', String(EASE.sine(clamp(p * 1.25 - 0.1, 0, 1))));
    }, EASE.inOut);
    S.hero = next;
    backToGarden(flower);
    S.hero = next;
    S.focus = S.focusTarget = flowers.indexOf(next);
    next.group.removeAttribute('opacity');
    S.sel = selected;
    S.spinTarget = turnTo;
    next.group.classList.add('is-ready');
    fillFlowerUI(selected);
    showUI('flower', true);
  }

  // ─── flower scene: headline and selection ───
  function fillFlowerUI(index) {
    const flower = S.hero;
    if (!flower) return;
    const day = flower.month.days[index];
    if (!day) return;
    const entry = data.entries[day.key];
    $('.dm-flower-month').textContent = `${monthTitle(flower.month.monthKey)} ${flower.month.year}`;
    const kick = $('.dm-kick');
    kick.textContent = day.isToday ? t('today') : weekday(day.key);
    kick.classList.toggle('is-today', day.isToday);
    swapText($('.dm-date-num'), `${day.day}.`);
    $('.dm-date-month').textContent = monthAfterDay(day.key);
    const cycle = cycleWords(day);
    $('.dm-date-sub').textContent = [capitalise(weekday(day.key)), cycle].filter(Boolean).join(' · ');
    $('.dm-facts').innerHTML = dayFacts(day, entry).map(fact => `<span class="dm-fact${fact.kind ? ` is-${fact.kind}` : ''}">${escapeHtml(fact.text)}</span>`).join('');
    $('.dm-open-day').textContent = `${t(day.isFuture || day.hasRecord ? 'Open the petal' : 'Write the day')} ›`;
  }
  const capitalise = text => (text ? text[0].toLocaleUpperCase() + text.slice(1) : text);

  function select(index, { notify = true } = {}) {
    const flower = S.hero;
    if (!flower) return;
    S.sel = index;
    S.spinTarget = nearestTurn(flower.spinTurn, SELECTED_TURN - index * flower.step);
    markSelected(flower, index);
    fillFlowerUI(index);
    if (notify) actions.selectDay?.(flower.month.days[index].key);
  }

  function step(direction) {
    const flower = S.hero;
    const next = S.sel + direction;
    if (next < 0 || next >= flower.count) { actions.stepMonth?.(direction, direction > 0 ? 'first' : 'last'); return; }
    select(next);
  }

  // ─── the petal: peel off, fly, land on the sheet ───
  function makeClone(state) {
    const group = svg(document, 'g', { class: 'dm-clone', filter: 'url(#dm-clone-shadow)' }, layers.fx);
    const shape = svg(document, 'path', { fill: PETAL_PAINT[state].fill, stroke: 'rgba(42,32,36,.85)', 'stroke-width': 1.3 }, group);
    const hatch = svg(document, 'path', { fill: 'url(#dm-hatch)', opacity: state === 'mark' ? 1 : 0 }, group);
    const sheen = svg(document, 'path', { fill: 'url(#dm-sheen)', opacity: 0.5 }, group);
    clone = { group, shape, hatch, sheen, at: null };
  }
  function paintClone(state) {
    clone.shape.setAttribute('fill', PETAL_PAINT[state].fill);
    clone.hatch.setAttribute('opacity', state === 'mark' ? '1' : '0');
  }
  function drawClone(at) {
    clone.at = at;
    clone.group.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${(at.dir + 90).toFixed(2)})`);
    const bend = at.bend || 0;
    const d = petalPath(at.L, at.Wd, bend);
    clone.shape.setAttribute('d', d);
    clone.hatch.setAttribute('d', d);
    clone.sheen.setAttribute('d', petalPath(at.L * 0.7, at.Wd * 0.2, bend * 0.7));
    clone.sheen.setAttribute('transform', `translate(0 ${(-at.L * 0.08).toFixed(1)})`);
    const shadow = at.shadow || 0;
    const drop = $('#dm-clone-shadow feDropShadow');
    drop.setAttribute('dy', (6 + 16 * shadow).toFixed(1));
    drop.setAttribute('stdDeviation', ((10 + 22 * shadow) / 2).toFixed(1));
    drop.setAttribute('flood-opacity', shadow > 0.01 ? (0.08 + 0.18 * shadow).toFixed(3) : '0');
  }
  const arc = (a, b, lift, e) => {
    const c = { x: lerp(a.x, b.x, 0.5), y: Math.min(a.y, b.y) - lift };
    const u = 1 - e;
    return { x: u * u * a.x + 2 * u * e * c.x + e * e * b.x, y: u * u * a.y + 2 * u * e * c.y + e * e * b.y };
  };

  async function openDay(index) {
    const flower = S.hero;
    const petal = flower.petals[index];
    showUI('flower', false);
    flower.group.classList.remove('is-ready');
    setBand(false);
    const pose = { ...flower.pose };
    const start = petalInWindow(flower, index, pose);
    makeClone(petal.state);
    petal.group.classList.add('is-gone');
    drawClone({ ...start });
    const ca = Math.cos((start.dir * Math.PI) / 180);
    const sa = Math.sin((start.dir * Math.PI) / 180);
    // 1 · lift: the petal loosens at its base, a tiny tug
    await clock.tween(420, (e, p) => {
      const lift = 9 * K * e;
      drawClone({ ...start, x: start.x + ca * lift, y: start.y + sa * lift, dir: start.dir + 1.4 * Math.sin(p * Math.PI * 5) * (1 - p), L: start.L * (1 + 0.03 * e), Wd: start.Wd * (1 + 0.03 * e), shadow: 0.4 * e });
    }, EASE.sine);
    // 2 · peel: it curls away from the head
    await clock.tween(600, e => {
      const lift = 9 * K + 18 * K * e;
      drawClone({ ...start, x: start.x + ca * lift, y: start.y + sa * lift, dir: start.dir - 12 * e, L: start.L * 1.03, Wd: start.Wd * 1.03, bend: 0.6 * e, shadow: 0.4 + 0.3 * e });
    }, EASE.inOut);
    // 3 · pop: released
    const released = { ...clone.at };
    burst(released.x, released.y, PETAL_SPARKS[petal.state] ?? PETAL_SPARKS.default, 7, 40);
    setScene('day');
    const rest = restPose();
    clock.tween(1500, e => {
      setPose(flower, { x: lerp(pose.x, rest.x, e), y: lerp(pose.y, rest.y, e), rot: lerp(pose.rot, rest.rot, e), s: pose.s * (rest.s / pose.s) ** e });
      flower.group.setAttribute('opacity', String(1 - 0.78 * e));
    }, EASE.inOut);
    // 4 · flight: it drifts toward you, unfurls and lands on the left like a page marker
    const land = dayPose();
    const r0 = released.Wd / released.L;
    const r1 = land.Wd / land.L;
    await clock.tween(1350, (e, p) => {
      const at = arc(released, land, 0.12 * H, e);
      const pop = p < 0.25 ? 1 + 0.07 * Math.sin((Math.PI * p) / 0.25) : 1;
      const L = released.L * (land.L / released.L) ** e * pop;
      drawClone({ x: at.x, y: at.y, dir: turnLerp(released.dir, land.dir, e), L, Wd: L * lerp(r0, r1, EASE.inOut(p)), bend: 0.6 * (1 - EASE.back(p)), shadow: 0.7 - 0.4 * e });
    }, EASE.inOut);
    fillDayUI(flower.month.days[index]);
    placeDayPetal();
    showUI('day', true);
  }

  async function closeDay() {
    const flower = S.hero;
    const index = S.sel;
    const petal = flower.petals[index];
    showUI('day', false);
    setBand(true);
    setScene('flower');
    await clock.wait(260);
    paintClone(petal.state);
    const pose = flowerPose();
    const target = petalInWindow(flower, index, pose);
    const start = { ...clone.at };
    const rest = { ...flower.pose };
    clock.tween(1250, e => {
      setPose(flower, { x: lerp(rest.x, pose.x, e), y: lerp(rest.y, pose.y, e), rot: lerp(rest.rot, 0, e), s: rest.s * (pose.s / rest.s) ** e });
      flower.group.setAttribute('opacity', String(0.22 + 0.78 * e));
    }, EASE.inOut);
    const r0 = start.Wd / start.L;
    const r1 = target.Wd / target.L;
    await clock.tween(1250, (e, p) => {
      const at = arc(start, target, 0.1 * H, e);
      const L = start.L * (target.L / start.L) ** e;
      drawClone({ x: at.x, y: at.y, dir: turnLerp(start.dir, target.dir, e), L, Wd: L * lerp(r0, r1, e), bend: 0.45 * Math.sin(Math.PI * p), shadow: 0.35 * (1 - e) });
    }, EASE.inOut);
    clone.group.remove();
    clone = null;
    flower.group.removeAttribute('opacity');
    petal.group.classList.add('is-seating');
    petal.group.classList.remove('is-gone');
    view.requestAnimationFrame(() => view.requestAnimationFrame(() => petal.group.classList.remove('is-seating')));
    burst(target.x, target.y, [], 0, 0);
    flower.group.classList.add('is-ready');
    select(index, { notify: false });
    showUI('flower', true);
  }

  // ─── the day sheet ───
  function placeDayPetal() {
    const land = dayPose();
    const a = (land.dir * Math.PI) / 180;
        placed.petal = `.dm-stage .dm-petal-num{left:${(land.x + Math.cos(a) * land.L * 0.42).toFixed(1)}px;top:${(land.y + Math.sin(a) * land.L * 0.42).toFixed(1)}px}`
      + `.dm-stage .dm-petal-num .dm-num{--dm-turn:${land.dir}deg}`;
    writePlaces();
    const rings = $('.dm-day-rings');
    rings.replaceChildren();
    const cx = land.x + Math.cos(a) * land.L * 0.5;
    const cy = land.y + Math.sin(a) * land.L * 0.5;
    const R = land.L * 0.6;
    svg(document, 'circle', { cx, cy, r: R, class: 'dm-hair' }, rings);
    svg(document, 'circle', { cx, cy, r: R * 1.07, class: 'dm-hair', opacity: 0.14 }, rings);
    for (let deg = 0; deg < 360; deg += 10) {
      const rad = (deg * Math.PI) / 180;
      const r2 = R + (deg % 30 ? 5 : 10);
      svg(document, 'line', { class: 'dm-tick', x1: cx + Math.cos(rad) * R, y1: cy + Math.sin(rad) * R, x2: cx + Math.cos(rad) * r2, y2: cy + Math.sin(rad) * r2 }, rings);
    }
    svg(document, 'circle', { cx: land.x, cy: land.y, r: 9 * K, class: 'dm-base-ring' }, rings);
    svg(document, 'circle', { cx: land.x, cy: land.y, r: 4 * K, class: 'dm-base-dot' }, rings);
    svg(document, 'line', { class: 'dm-hair', x1: land.x - Math.cos(a) * land.L * 0.5, y1: land.y - Math.sin(a) * land.L * 0.5, x2: land.x + Math.cos(a) * land.L * 1.85, y2: land.y + Math.sin(a) * land.L * 1.85 }, rings);
  }

  let sheetDay = '';
  function fillDayUI(day) {
    $('.dm-week-ghost').textContent = weekday(day.key).toLocaleUpperCase(getLocale());
    $('.dm-day-title').textContent = longDate(day.key);
    $('.dm-day-sub').textContent = cycleWords(day);
    $('.dm-petal-num .dm-num').textContent = String(day.day);
    $('.dm-band-day').textContent = String(day.day);
    $('.dm-band-month').textContent = day.key.slice(5, 7);
    $('.dm-band-weekday').textContent = weekday(day.key);
    $('.dm-day-back').firstElementChild.textContent = `← ${monthTitle(day.key.slice(0, 7))}`;
    if (sheetDay !== day.key) {
      sheetDay = day.key;
      mountEditor($('.dm-rows'), day.key);
    }
  }

  // ─── the scene machine: walk from what is shown to what the router wants ───
  const dayIndex = key => Number(key.slice(8, 10)) - 1;
  const monthIndex = key => flowers.findIndex(flower => flower.month.key === key);

  function placeDirectly(target) {
    // A fresh load or a jump: no flight, the scene simply appears.
    if (clone) { clone.group.remove(); clone = null; }
    if (S.hero) backToGarden(S.hero);
    for (const name of Object.keys(ui)) showUI(name, false);
    setCamera(0, 0, 1, 1);
    slideBackground(0);
    setBand(false);
    if (target.scene === 'garden') {
      const index = monthIndex(target.month ?? data.todayKey.slice(0, 7));
      S.focus = S.focusTarget = Math.max(0, index >= 0 ? index : data.garden.focusIndex);
      placeGarden();
      headShown = '';
      setGardenHead(flowers[S.focus]?.index ?? 0);
      buildFocus();
      setScene('garden');
      showUI('garden', true);
      return;
    }
    const flower = flowerOf(target.month);
    if (!flower) return;
    S.focus = S.focusTarget = flowers.indexOf(flower);
    placeGarden();
    toHero(flower);
    const selected = target.scene === 'day' ? dayIndex(target.day) : clamp(target.selected ?? 0, 0, flower.count - 1);
    S.sel = selected;
    setSpin(flower, SELECTED_TURN - selected * flower.step);
    S.spinTarget = flower.spinTurn;
    markSelected(flower, selected);
    setCamera(0, 0, 1.45, 0);
    slideBackground(-160 * K);
    if (target.scene === 'flower') {
      setPose(flower, flowerPose());
      showLabels(flower, selected);
      flower.group.classList.add('is-ready');
      fillFlowerUI(selected);
      setBand(true);
      setScene('flower');
      showUI('flower', true);
      return;
    }
    setPose(flower, restPose());
    showLabels(flower, selected);
    flower.group.setAttribute('opacity', '0.22');
    flower.petals[selected].group.classList.add('is-gone');
    makeClone(flower.petals[selected].state);
    drawClone(dayPose());
    fillDayUI(flower.month.days[selected]);
    placeDayPetal();
    setScene('day');
    showUI('day', true);
  }

  async function stepToward(target) {
    const from = shown;
    if (!from) { placeDirectly(target); return target; }
    if (from.scene === 'garden') {
      if (target.scene === 'garden') return target;
      const index = monthIndex(target.month);
      if (index < 0) { placeDirectly(target); return target; }
      if (S.focusTarget !== index) { focusTo(index); await clock.wait(Math.abs(S.focus - index) > 0.05 ? 1100 : 0); }
      S.focus = S.focusTarget = index;
      placeGarden();
      const selected = target.scene === 'day' ? dayIndex(target.day) : clamp(target.selected ?? 0, 0, flowers[index].count - 1);
      await openFlower(flowers[index], selected);
      return { scene: 'flower', month: target.month };
    }
    if (from.scene === 'flower') {
      if (target.scene === 'garden') { await closeFlower(); return { scene: 'garden', month: from.month }; }
      if (target.month !== from.month) {
        const index = monthIndex(target.month);
        const direction = Math.sign(index - monthIndex(from.month));
        if (index < 0) { placeDirectly(target); return target; }
        if (Math.abs(index - monthIndex(from.month)) === 1) {
          const selected = target.scene === 'day' ? dayIndex(target.day) : clamp(target.selected ?? 0, 0, flowers[index].count - 1);
          await swapMonth(flowers[index], direction, selected);
          return { scene: 'flower', month: target.month };
        }
        await closeFlower();
        return { scene: 'garden', month: from.month };
      }
      if (target.scene === 'flower') {
        if (target.selected != null && target.selected !== S.sel) select(target.selected, { notify: false });
        return target;
      }
      if (dayIndex(target.day) !== S.sel) select(dayIndex(target.day), { notify: false });
      await openDay(dayIndex(target.day));
      return target;
    }
    // from the day
    if (target.scene === 'day' && target.month === from.month) {
      if (target.day !== from.day) switchDay(target.day);
      return target;
    }
    await closeDay();
    return { scene: 'flower', month: from.month };
  }

  // Next or previous day while the sheet stays open: the landed petal repaints, the sheet refills.
  function switchDay(key) {
    const flower = S.hero;
    const index = dayIndex(key);
    flower.petals[S.sel]?.group.classList.remove('is-gone');
    S.sel = index;
    setSpin(flower, SELECTED_TURN - index * flower.step);
    S.spinTarget = flower.spinTurn;
    markSelected(flower, index);
    flower.petals[index].group.classList.add('is-gone');
    paintClone(flower.petals[index].state);
    fillDayUI(flower.month.days[index]);
  }

  const sameScene = (a, b) => a && b && a.scene === b.scene && a.month === b.month && (a.scene !== 'day' || a.day === b.day);

  async function run() {
    if (running) { clock.boost(); return; }
    running = true;
    try {
      while (wanted && !sameScene(shown, wanted)) {
        const target = wanted;
        clock.begin();
        shown = await stepToward(target);
        clock.end();
      }
      if (shown?.scene === 'garden' && wanted?.scene === 'garden' && wanted.month && monthIndex(wanted.month) >= 0) focusTo(monthIndex(wanted.month));
    } finally {
      clock.end();
      running = false;
    }
    if (shown?.scene === 'day') $('.dm-day-title')?.focus({ preventScroll: true });
  }

  // ─── garden entrance after sign-in: the line draws itself, heads bloom one by one ───
  // With `from` (the sign-in gerbera's window pose, handoff.js) a copy of that gerbera flies to
  // today's month while the month's stem grows up to meet it; the copy then fades over the head.
  async function enterGarden(from = null) {
    clock.begin();
    const focus = flowers[S.focusTarget];
    const target = from ? flowerOf(data.todayKey.slice(0, 7)) ?? focus : null;
    const strokes = [$('.dm-line'), $('.dm-line2')];
    for (const stroke of strokes) {
      stroke.setAttribute('pathLength', '1');
      stroke.setAttribute('stroke-dasharray', '1');
      stroke.setAttribute('stroke-dashoffset', '-1');
    }
    const extras = [...helix, ...leaves];
    for (const extra of extras) extra.setAttribute('opacity', '0');
    for (const flower of flowers) { flower.hiding = true; flower.group.setAttribute('opacity', '0'); flower.name.setAttribute('opacity', '0'); }
    for (const bud of buds) { bud.hiding = true; bud.group.setAttribute('opacity', '0'); bud.stem.setAttribute('opacity', '0'); bud.name.setAttribute('opacity', '0'); }
    showUI('garden', false);
    hideFocus();
    const growing = [clock.tween(2300, e => {
      for (const stroke of strokes) stroke.setAttribute('stroke-dashoffset', String(-(1 - e)));
      for (const extra of extras) extra.setAttribute('opacity', String(clamp(e * 1.4 - 0.3, 0, 1)));
    }, EASE.sine)];
    if (target) growing.push(flyIn(from, target));
    const order = [...flowers].filter(flower => flower !== target).sort((a, b) => Math.abs(a.index - focus.index) - Math.abs(b.index - focus.index));
    order.forEach((flower, rank) => {
      growing.push(clock.wait(380 + rank * 170).then(() => clock.tween(1100, (e, p) => {
        flower.grow.setAttribute('transform', `scale(${(0.15 + 0.85 * EASE.back(p)).toFixed(3)})`);
        flower.group.setAttribute('opacity', String(clamp(p * 3, 0, 1) * flower.gardenOpacity));
        flower.name.setAttribute('opacity', String(clamp(p * 1.5 - 0.4, 0, 1)));
      }, EASE.linear)).then(() => { flower.hiding = false; flower.grow.removeAttribute('transform'); }));
    });
    buds.forEach((bud, k) => growing.push(clock.wait(1500 + k * 200).then(() => clock.tween(900, e => {
      bud.group.setAttribute('opacity', String(e));
      bud.stem.setAttribute('opacity', String(e));
    }, EASE.sine)).then(() => { bud.hiding = false; })));
    await Promise.all(growing);
    for (const stroke of strokes) ['pathLength', 'stroke-dasharray', 'stroke-dashoffset'].forEach(name => stroke.removeAttribute(name));
    placeGarden();
    buildFocus();
    showUI('garden', true);
    clock.end();
  }

  async function flyIn(from, flower) {
    const copy = buildGerbera(document, layers.hero, loginMonth(data.todayKey));
    copy.stem.remove();
    copy.group.setAttribute('aria-hidden', 'true');
    setPose(copy, from);
    // the month's head waits hidden at its place; only its stem shows, growing out of the line
    const { stem, sway } = flower;
    flower.group.setAttribute('opacity', String(flower.gardenOpacity));
    sway.setAttribute('opacity', '0');
    stem.setAttribute('pathLength', '1');
    stem.setAttribute('stroke-dasharray', '1 1');
    stem.setAttribute('stroke-dashoffset', '-1');
    const to = flower.gardenPose;
    await clock.wait(380);
    await clock.tween(2100, (e, p) => {
      stem.setAttribute('stroke-dashoffset', String(-clamp(1 - (p - 0.62) / 0.38, 0, 1)));
      flower.name.setAttribute('opacity', String(clamp((p - 0.6) / 0.4, 0, 1) * flower.gardenOpacity));
      setPose(copy, flightPoint(from, to, 0.08 * H, e));
    }, EASE.camera);
    ['pathLength', 'stroke-dasharray', 'stroke-dashoffset'].forEach(name => stem.removeAttribute(name));
    sway.removeAttribute('opacity');
    flower.hiding = false;
    await clock.tween(800, e => copy.group.setAttribute('opacity', String(1 - e)), EASE.sine);
    copy.group.remove();
  }

  // A short, finite breeze through the meadow whenever the garden comes to rest.
  // (Endless motion is not allowed: it never lets the eye settle.)
  function breeze() {
    for (const flower of flowers) {
      if (flower.group.classList.contains('is-hero') || flower.group.classList.contains('is-breeze')) continue;
      flower.group.classList.add('is-breeze');
    }
  }
  root.addEventListener('animationend', event => {
    if (event.animationName === 'dm-sway') event.target.closest?.('.dm-flower')?.classList.remove('is-breeze');
  });

  // ─── the ambient loop: the garden glides to its focus, the flower spins to its selection ───
  let frame = 0;
  let last = 0;
  function loop(now) {
    frame = view.requestAnimationFrame(loop);
    const dt = Math.min(64, now - (last || now));
    last = now;
    if (!data) return;
    if (Math.abs(S.focus - S.focusTarget) > 0.0005) {
      const k = 1 - Math.exp(-dt / (260 * clock.tempo * 2));
      S.focus += (S.focusTarget - S.focus) * k;
      if (Math.abs(S.focus - S.focusTarget) < 0.0005) {
        S.focus = S.focusTarget;
        if (shown?.scene === 'garden' && !clock.busy) { buildFocus(); breeze(); }
      }
      placeGarden();
    }
    const hero = S.hero;
    if (hero && shown?.scene === 'flower' && !clock.busy && Math.abs(hero.spinTurn - S.spinTarget) > 0.01) {
      const k = 1 - Math.exp(-dt / (180 * clock.tempo * 2));
      setSpin(hero, hero.spinTurn + (S.spinTarget - hero.spinTurn) * k);
    }
  }

  // ─── input ───
  root.addEventListener('click', event => {
    const control = event.target.closest?.('[data-meadow], .dm-hit, .dm-petal, .dm-bud');
    if (!control || !shown) return;
    const action = control.dataset.meadow;
    if (action === 'open-month' && shown.scene === 'garden') actions.openMonth?.(flowers[S.focusTarget].month.key);
    else if (action === 'write-today') actions.writeToday?.();
    else if (action === 'garden') actions.toGarden?.();
    else if (action === 'flower') actions.toFlower?.(shown.month);
    else if (action === 'open-day' && S.hero) actions.openDay?.(S.hero.month.days[S.sel].key);
    else if (control.dataset.month && shown.scene === 'garden' && !clock.busy) {
      const index = monthIndex(control.dataset.month);
      if (index === S.focusTarget && Math.abs(S.focus - index) < 0.03) actions.openMonth?.(control.dataset.month);
      else focusTo(index);
    } else if (control.classList.contains('dm-petal') && shown.scene === 'flower' && !clock.busy) {
      actions.openDay?.(control.dataset.day);
    } else if (control.classList.contains('dm-bud') && !clock.busy) {
      const head = control.querySelector('g g');
      clock.tween(1400, (e, p) => head?.setAttribute('transform', `rotate(${(7 * Math.exp(-3.5 * p) * Math.sin(p * 16)).toFixed(2)})`), EASE.linear);
    }
  });
  root.addEventListener('pointerover', event => {
    const flower = event.target.closest?.('.dm-flower');
    if (flower && shown?.scene === 'garden' && !clock.busy && !flower.classList.contains('is-hero')) flower.classList.add('is-hover');
    const petal = event.target.closest?.('.dm-petal');
    if (petal && shown?.scene === 'flower' && !clock.busy) fillFlowerUI(Number(petal.dataset.index));
  });
  root.addEventListener('pointerout', event => {
    const flower = event.target.closest?.('.dm-flower');
    if (flower && !flower.contains(event.relatedTarget)) flower.classList.remove('is-hover');
    if (shown?.scene === 'flower' && !clock.busy && !event.relatedTarget?.closest?.('.dm-petal')) fillFlowerUI(S.sel);
  });
  root.addEventListener('wheel', event => {
    if (!shown || event.target.closest?.('.dm-rows')) return;
    if (clock.busy) { event.preventDefault(); return; }
    const scene = shown.scene;
    if (scene !== 'garden' && scene !== 'flower') return;
    event.preventDefault();
    wheelSum += event.deltaY;
    if (Math.abs(wheelSum) < WHEEL_STEP[scene]) return;
    const direction = Math.sign(wheelSum);
    wheelSum = 0;
    if (scene === 'flower') step(direction);
    else focusTo(S.focusTarget - direction);
  }, { passive: false });
  root.addEventListener('pointerdown', () => clock.boost(), true);
  document.addEventListener('keydown', event => {
    if (!active || shown?.scene !== 'garden' || clock.busy || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName)) return;
    const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (move) { event.preventDefault(); focusTo(S.focusTarget + move); return; }
    if (event.key === 'Enter' && (event.target === document.body || root.contains(event.target)) && !event.target.closest?.('button')) {
      event.preventDefault();
      actions.openMonth?.(flowers[S.focusTarget].month.key);
    }
  });

  // ─── public ───
  return {
    /** Shows `state` ({ scene, month, day, selected }) with `data` (see scenes.js). */
    show(state, next) {
      const firstData = !data;
      data = next;
      if (!active) {
        active = true;
        root.hidden = false;
        last = 0;
        frame = view.requestAnimationFrame(loop);
        layout();
      }
      buildGarden();
      if (firstData) layout();
      $('.dm-write span').textContent = data.todayLine;
      if (S.hero && shown?.scene === 'flower' && !clock.busy) fillFlowerUI(S.sel);
      if (shown?.scene === 'garden' && !clock.busy) { headShown = ''; setGardenHead(flowers[S.focusTarget]?.index ?? 0); buildFocus(); }
      wanted = { ...state };
      const entrance = !shown && !entered && state.scene === 'garden' && clock.tempo !== REDUCED_TEMPO;
      // the sign-in gerbera (if one was just sent) is taken by the first scene, flown or not
      const from = !shown && !entered ? takeFlight({ fly: entrance }) : null;
      if (entrance) {
        entered = true;
        placeDirectly(state);
        shown = { scene: 'garden', month: state.month };
        enterGarden(from);
        return;
      }
      entered = true;
      run();
    },
    /** Hides the stage (the chart and other screens). */
    hide() {
      if (!active) return;
      active = false;
      root.hidden = true;
      setBand(false);
      view.cancelAnimationFrame(frame);
      shown = null;
      sheetDay = '';
    },
    /** After a save: repaint the petals, the landed petal and the headline. */
    saved(next) {
      data = next;
      buildGarden();
      const flower = S.hero;
      if (flower) {
        flower.paint(data.monthOf(flower.month.key), data.entries);
        if (clone) paintClone(flower.petals[S.sel].state);
      }
      const label = $('.dm-saved');
      label.textContent = `${t('Saved')} ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date())}`;
      label.classList.add('is-on');
      view.clearTimeout(label.timer);
      label.timer = view.setTimeout(() => label.classList.remove('is-on'), 2600 * clock.tempo);
      if (clone?.at) {
        const a = (clone.at.dir * Math.PI) / 180;
        burst(clone.at.x + Math.cos(a) * clone.at.L * 0.5, clone.at.y + Math.sin(a) * clone.at.L * 0.5, [], 0, 0, '#ecc77f');
      }
    },
    /** Keyboard actions of the flower scene (shell/keymap.js). */
    handle(action) {
      if (!shown || clock.busy) { clock.boost(); return; }
      if (shown.scene === 'flower' && S.hero) {
        if (action.action === 'open') actions.openDay?.(S.hero.month.days[S.sel].key);
        else if (action.action === 'month') actions.stepMonth?.(action.delta, 'same');
        else if (action.action === 'day') {
          if (action.edge) select(action.edge === 'first' ? 0 : S.hero.count - 1);
          else step(action.delta);
        }
      }
    },
    /** The selected day of the open flower, if any. */
    get selectedKey() { return S.hero ? S.hero.month.days[S.sel]?.key ?? null : null; },
    get busy() { return clock.busy; },
    get scene() { return shown?.scene ?? null; },
    /** Static labels in the reader's language (called on start and on a language change). */
    label() {
      $('.dm-w-recorded').textContent = t('Days recorded');
      $('.dm-w-last').textContent = t('Last record');
      $('[data-meadow="open-month"]').textContent = `${t('Open the flower')} ›`;
      $('.dm-focus-tag span').textContent = t('This month');
      $('.dm-write b').textContent = t('Write today');
      $('.dm-write span').textContent = data?.todayLine ?? '';
      $('.dm-flower-back .dm-back').textContent = `← ${t('Garden')}`;
      $('.dm-day-done').textContent = `‹ ${t('Back to the flower')}`;
      $('.dm-legend').innerHTML = [
        ['rec', t('recorded', 'legend')], ['bleed', t('bleeding', 'legend')], ['mark', t('your mark')], ['future', t('still to come')],
      ].map(([kind, words]) => `<span><i class="is-${kind}"></i>${escapeHtml(words)}</span>`).join('');
    },
  };
}
