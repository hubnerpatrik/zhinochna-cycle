// garden/v3/stage.js — the v3 garden, the month's flower and the day's parchment on one stage.
// ─────────────────────────────────────────────
// A faithful port of the frozen prototype v3 (garden-redesign/v3/prototype-v3.html): the
// months twine round one diagonal rod; a click tears a month off its stem and swings it
// toward you as a half gerbera whose petals are the days; the wheel turns the petals; a
// click peels a petal off, and it flies to the day's parchment sheet. Back reverses each step.
//
// The router stays in charge: `show(state, data)` gets the scene of the URL and the stage
// animates from what it shows to that scene; clicks only ask the router (`actions`).
//
// Motion (Patrik): the v3 timings at tempo 0.5, a click during a transition speeds up the
// rest 3.5×. Heads, the camera, bands and labels move as compositor animations of transform
// and opacity (motion.js); a stretching stem, the curling petal and bursts are canvas
// drawings (fx.js). Places are written into the stage's own style sheets, never inline.

import { t, getLocale } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { monthLabel, titleLine } from '../garden-model.js';
import { EASE, REDUCED_TEMPO, createMotionClock } from '../motion-core.js';
import {
  unitOf, rodPoint, rodNormal, rodPath, coilSegments, slotOf, gardenPose, anchorOf, petalPath,
  clampPan, panShift, panLimit, flowerPose, dayPose, arcPoint, nearestTurn, turnLerp,
  selectedTurn, wrappedDistance, petalInWindow, toLocal, stemPath, COIL_LENGTH, SLOT_STEP,
} from './geometry.js';
import { createMotion, poseTransform } from './motion.js';
import { buildGerbera, buildBud, paintGerbera, gradientDefs, groundMarkup, petalTurnRules, spinRules, labelTransform, LABEL_RADIUS } from './gerbera.js';
import { createCanvasLayer, readPaint, drawStem, drawPetal, drawBurst, makeBurst } from './fx.js';
import { cssImage, brushImage, parchmentImage, seededRandom } from './textures.js';
import { takeFlight, loginMonth } from './handoff.js';
import { monthTitle, monthAfterDay, weekday, longDate, cycleWords, dayFacts } from './words.js';
import { PETAL_STATES } from './petal-look.js';
import { dialMarkup, createMonthGate } from './focus-dial.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const WHEEL_STEP = 55;
const DRAG_START = 6;
const BUD_SCALE = 1.3; // the next month's bud, a little larger than drawn
const PAINTS = [
  ...PETAL_STATES.flatMap(state => [`${state}-0`, `${state}-1`, `${state}-2`, `${state}-edge`]),
  'stem', 'ring', 'speck-bleed', 'speck-bleed-2', 'speck-mark', 'speck-mark-2', 'speck-rec', 'speck-rec-2', 'speck-stem', 'speck-leaf', 'pollen',
];
const LEGEND = [['bleed', 'bleeding|legend'], ['spot', 'spotting|legend'], ['mark', 'your mark'], ['rec', 'recorded|legend'], ['future', 'still to come']];

const SKELETON = `
  <style class="v3-paint"></style><style class="v3-turns"></style><style class="v3-place"></style>
  <svg class="v3-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${gradientDefs()}</defs></svg>
  <span class="v3-swatches" aria-hidden="true">${PAINTS.map(name => `<i data-paint="${name}"></i>`).join('')}</span>
  ${groundMarkup({ inkBand: true })}
  <div class="v3-garden">
    <div class="v3-track">
      <div class="v3-reveal" aria-hidden="true"><div class="v3-reveal-in"><svg class="v3-line" focusable="false"><g class="v3-coil-back"></g><path class="v3-rodlight"/><path class="v3-rod"/><g class="v3-coil-front"></g><g class="v3-leaves"></g><g class="v3-stubs"></g></svg></div></div>
      <svg class="v3-dial-svg" aria-hidden="true" focusable="false"></svg>
      <div class="v3-flowers" role="group"></div>
      <div class="v3-names" aria-hidden="true"></div>
    </div>
  </div>
  <canvas class="v3-stems" aria-hidden="true"></canvas>
  <div class="v3-heroes"></div>
  <canvas class="v3-fx" aria-hidden="true"></canvas>
  <div class="v3-ui v3-garden-ui">
    <div class="v3-title"><div class="v3-stg v3-d0"><span class="d-cap v3-kick v3-w-garden"></span></div><h2 class="v3-big v3-stg v3-d1 v3-map-name"></h2><div class="v3-sub v3-stg v3-d2"></div></div>
    <div class="v3-head" aria-live="polite">
      <div class="v3-big v3-stg v3-d3"><span class="v3-slab"><span class="v3-num v3-head-month"></span><small class="v3-head-year"></small></span></div>
      <div class="v3-stg v3-d4"><span class="v3-inkline v3-head-stats"></span></div>
      <div class="v3-stg v3-d5"><button type="button" class="v3-link v3-hit-ui" data-v3="open-month"></button></div>
    </div>
    <button type="button" class="v3-write v3-stg v3-d7 v3-hit-ui" data-v3="write-today"><b></b><span></span></button>
  </div>
  <div class="v3-ui v3-flower-ui">
    <div class="v3-fback"><button type="button" class="v3-back v3-hit-ui v3-stg v3-d0 v3-from-left" data-v3="garden"></button><h2 class="v3-big v3-stg v3-d1 v3-from-left v3-fmonth"></h2></div>
    <div class="v3-fhead" aria-live="polite">
      <div class="v3-stg v3-d2"><span class="v3-kick-ink d-cap"></span></div>
      <div class="v3-big v3-fdate v3-stg v3-d3"><span class="v3-num v3-fnum"></span><small class="v3-fmon d-cap"></small></div>
      <div class="v3-fsub v3-stg v3-d4"></div>
      <div class="v3-facts v3-stg v3-d5"></div>
      <button type="button" class="v3-link v3-hit-ui v3-stg v3-d6 v3-fopen" data-v3="open-day"></button>
    </div>
    <div class="v3-legend v3-stg v3-d7 v3-from-below" aria-hidden="true"></div>
  </div>
  <div class="v3-ui v3-day-ui">
    <div class="v3-dback"><button type="button" class="v3-back v3-hit-ui v3-stg v3-from-left" data-v3="flower"></button></div>
    <div class="v3-pcontent" aria-hidden="true"><div class="v3-stg v3-d1 v3-from-below"><div class="v3-pk d-cap"></div><div class="v3-pnum v3-num"></div><div class="v3-pwd"></div><div class="v3-pcd"></div></div></div>
    <section class="v3-sheet v3-stg v3-d1">
      <div class="v3-sheet-paper" aria-hidden="true"></div>
      <div class="v3-sheet-band"><b class="v3-band-day"></b><i aria-hidden="true"></i><b class="v3-band-month"></b><em class="v3-band-weekday"></em><span class="v3-saved" aria-hidden="true"></span></div>
      <h2 class="v3-day-title" tabindex="-1"></h2>
      <div class="v3-day-sub"></div>
      <div class="v3-rows"></div>
      <button type="button" class="v3-link v3-hit-ui v3-ddone" data-v3="flower"></button>
    </section>
  </div>`;

/**
 * Mounts the v3 stage into `root`. `actions` asks the router: openMonth(key), openDay(key),
 * toGarden(), toFlower(), stepMonth(direction, which), selectDay(key), writeToday().
 * `mountEditor(slot, dayKey)` fills the parchment's rows with the day editor.
 */
export function createV3Stage({ root, document = globalThis.document, actions = {}, mountEditor = () => {}, clock = createMotionClock() }) {
  const view = document.defaultView ?? globalThis;
  const app = document.getElementById('trackerApp');
  root.classList.add('v3-stage');
  root.innerHTML = SKELETON;
  const $ = selector => root.querySelector(selector);
  const motion = createMotion(clock);
  const ui = { garden: $('.v3-garden-ui'), flower: $('.v3-flower-ui'), day: $('.v3-day-ui') };
  const layers = { garden: $('.v3-garden'), track: $('.v3-track'), flowers: $('.v3-flowers'), names: $('.v3-names'), heroes: $('.v3-heroes'), reveal: $('.v3-reveal'), revealIn: $('.v3-reveal-in') };
  const bands = { band: $('.v3-band'), band2: $('.v3-band2') };
  const stems = createCanvasLayer($('.v3-stems'), view);
  const fx = createCanvasLayer($('.v3-fx'), view);
  const sheets = { paint: $('.v3-paint'), turns: $('.v3-turns'), place: $('.v3-place') };

  let W = view.innerWidth;
  let H = view.innerHeight;
  let K = unitOf(W, H);
  let paint = null;
  let data = null;
  let months = [];
  let current = 0;
  let flowers = new Map(); // month key → flower
  let bud = null;
  let gardenKey = '';
  let shown = null; // { scene, month, day }
  let wanted = null;
  let heading = null; // the scene the running transition goes to
  let running = false;
  let entered = false;
  let active = false;
  let pan = 0;
  let wheelSum = 0;
  const gardenWheel = createMonthGate({ step: WHEEL_STEP });
  let dialShown = '';
  let headShown = '';
  let clone = null; // { at, state }
  const bursts = new Set();
  const S = { hero: null, sel: 0, spin: { from: 0, to: 0, start: 0, ms: 0 }, heroPose: null, receded: false };
  const random = seededRandom(11);

  // ─── painted surfaces, once per window size ───
  function paintSurfaces() {
    const w = Math.round(W);
    const h = Math.round(H);
    const tokens = view.getComputedStyle(root);
    const ink = tokens.getPropertyValue('--d-ink').trim() || 'black';
    const wine = tokens.getPropertyValue('--d-wine').trim() || 'black';
    const paper = cssImage(parchmentImage(Math.round(w * 0.44), Math.round(h * 0.8), 5));
    const band = cssImage(brushImage(Math.round(w * 0.38), Math.round(h * 0.1), ink, { seed: 3, amp: 0.05, inset: 0.08, frayEnd: 0.06, spatter: 4 }));
    const coral = cssImage(brushImage(320, 56, wine, { seed: 6, amp: 0.05, inset: 0.08, frayEnd: 0.2, spatter: 6 }));
    sheets.paint.textContent = `.v3-stage{--v3-tempo:${clock.tempo};--v3-k:${K.toFixed(4)}}`
      + `.v3-stage .v3-sheet-paper{background-image:${paper}}.v3-stage .v3-sheet-band{background-image:${band}}`
      + `.v3-stage .v3-rows .d-erow .d-erow-brush,.v3-stage .v3-rows .d-erow.is-open .d-erow-brush{background:${coral} 0 0 / 100% 100% no-repeat}`;
  }

  // ─── garden: build ───
  const signature = garden => garden.months.map(month => `${month.key}:${month.isBud ? 'b' : month.petals.join(',')}`).join('|');
  const slotFor = index => slotOf(current - index);

  function buildGarden() {
    const garden = data.garden;
    const next = signature(garden);
    if (next === gardenKey) {
      for (const flower of flowers.values()) paintGerbera(flower, data.monthOf(flower.month.key), data.entries);
      drawDial();
      return;
    }
    gardenKey = next;
    const heroKey = S.hero?.month.key;
    for (const flower of flowers.values()) if (flower !== S.hero) flower.root.remove();
    layers.names.textContent = '';
    bud?.root.remove();
    months = garden.months;
    current = Math.max(0, months.findIndex(month => month.isCurrent));
    const kept = S.hero;
    flowers = new Map();
    const counts = new Set();
    months.forEach((month, index) => {
      if (month.isBud) {
        bud = buildBud(document, layers.flowers, month);
      } else if (kept && month.key === heroKey) {
        flowers.set(month.key, kept);
        paintGerbera(kept, data.monthOf(month.key), data.entries);
      } else {
        const flower = buildGerbera(document, layers.flowers, data.monthOf(month.key), { entries: data.entries, index });
        flower.index = index;
        flowers.set(month.key, flower);
        counts.add(flower.count);
      }
      const name = document.createElement('span');
      name.className = month.isBud ? 'v3-name is-bud' : 'v3-name';
      name.dataset.month = month.key;
      const monthName = new Intl.DateTimeFormat(getLocale(), month.year === Number(data.todayKey.slice(0, 4)) ? { month: 'long' } : { month: 'long', year: 'numeric' })
        .format(new Date(month.year, month.month - 1, 1));
      name.innerHTML = `<span class="v3-name-n">${String(month.month).padStart(2, '0')}</span> <span class="v3-name-m">${escapeHtml(monthName)}</span>`;
      layers.names.append(name);
    });
    for (const flower of flowers.values()) flower.index = months.findIndex(month => month.key === flower.month.key);
    sheets.turns.textContent = [28, 29, 30, 31].map(petalTurnRules).join('');
    const focus = focusIndex();
    rovingMonth(months[focus]?.key);
    pan = clampPan(pan, current + 1);
  }

  // ─── garden: layout (once per window size or data change) ───
  const shift = () => panShift(pan, W, H);
  const gardenPoseOf = flower => gardenPose(slotFor(flower.index), W, H);
  /** A garden head's window pose, the pan included. */
  function shownGardenPose(flower) {
    const pose = gardenPoseOf(flower);
    const { x, y } = shift();
    return { ...pose, x: pose.x + x, y: pose.y + y, anchor: [pose.anchor[0] + x, pose.anchor[1] + y] };
  }

  let laidOut = '';
  function layout() {
    W = view.innerWidth;
    H = view.innerHeight;
    K = unitOf(W, H);
    const key = `${W}x${H}|${gardenKey}`;
    if (key === laidOut) return;
    laidOut = key;
    stems.resize(W, H);
    fx.resize(W, H);
    if (clone) redrawFx();
    if (!months.length) return;
    const svg = $('.v3-line');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const oldest = slotOf(current).t;
    const from = Math.min(-0.05, oldest - COIL_LENGTH - (panLimit(current + 1) + 1) * SLOT_STEP);
    const rod = rodPath(from, W, H);
    $('.v3-rod').setAttribute('d', rod);
    $('.v3-rod').setAttribute('stroke-width', String(9 * K));
    const light = $('.v3-rodlight');
    light.setAttribute('d', rod);
    light.setAttribute('stroke-width', String(3 * K));
    const back = [];
    const front = [];
    const leaves = [];
    const stubs = [];
    const coilAt = (t, i, len, key) => {
      const coil = coilSegments(t - len, t, 3, 10 * K, W, H);
      for (const segment of coil.segments) {
        const d = `M${segment.points.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L')}`;
        (segment.front ? front : back).push(`<path class="v3-coil${segment.front ? '' : ' is-back'}" stroke-width="${((segment.front ? 4.2 : 3.6) * K).toFixed(2)}" d="${d}"/>`);
      }
      const N = rodNormal(t, W, H);
      const P = coil.end;
      [[-30, 1], [200, 0.8]].forEach(([a, scale], j) => {
        if ((i + j) % 2) {
          const turn = a + (Math.atan2(N[1], N[0]) * 180) / Math.PI + 90;
          leaves.push(`<path class="v3-leaf" d="${petalPath(16 * K * scale, 7 * K * scale, 0.3)}" transform="translate(${(P[0] + N[0] * 2).toFixed(1)} ${(P[1] + N[1] * 2).toFixed(1)}) rotate(${turn.toFixed(1)})"/>`);
        }
      });
      if (key) {
        stubs.push(`<path class="v3-stub" data-month="${key}" stroke-width="${(3.4 * K).toFixed(2)}" d="M${P[0]},${P[1]} q${2 * K},${-6 * K} ${-1 * K},${-12 * K} m${K},0 l${-3 * K},${-3 * K} m${3 * K},${3 * K} l${3 * K},${-3 * K}"/>`);
      }
      return coil.end;
    };
    months.forEach((month, index) => {
      const slot = slotFor(index);
      coilAt(slot.t, index, month.isBud ? 0.035 : COIL_LENGTH, month.isBud ? null : month.key);
    });
    $('.v3-coil-back').innerHTML = back.join('');
    $('.v3-coil-front').innerHTML = front.join('');
    $('.v3-leaves').innerHTML = leaves.join('');
    $('.v3-stubs').innerHTML = stubs.join('');
    for (const flower of flowers.values()) {
      const pose = gardenPoseOf(flower);
      flower.stem.setAttribute('d', stemPath(toLocal(pose, pose.anchor[0], pose.anchor[1])));
      flower.stem.setAttribute('stroke-width', ((3.4 * K) / pose.s).toFixed(2));
    }
    if (bud) {
      const slot = slotFor(months.length - 1);
      const anchor = anchorOf(slot, W, H);
      const pos = { x: anchor[0] + 8 * K, y: anchor[1] - 84 * K };
      bud.pos = pos;
      bud.stem.setAttribute('d', `M0,0 C0,${30 * K} ${anchor[0] - pos.x},${anchor[1] - pos.y - 34 * K} ${anchor[0] - pos.x},${anchor[1] - pos.y}`);
      bud.stem.setAttribute('stroke-width', String(3 * K));
    }
    paintSurfaces();
    place();
    drawDial();
    if (S.hero && shown?.scene === 'day' && clone) { clone.at = dayPose(W, H); drawClone(); }
  }

  /** Writes every place into the stage's style sheet (not per frame: on layout and scene ends). */
  function place() {
    const rules = [];
    const { x, y } = shift();
    rules.push(`.v3-track{transform:translate(${x.toFixed(2)}px,${y.toFixed(2)}px)}`);
    rules.push(`.v3-rodlight{transform:translate(${(-3 * K).toFixed(2)}px,${(5 * K).toFixed(2)}px)}.v3-bud-head{transform:scale(${(BUD_SCALE * K).toFixed(4)})}`);
    months.forEach((month, index) => {
      const slot = slotFor(index);
      if (month.isBud) {
        if (bud?.pos) {
          rules.push(`.v3-bud{transform:translate(${bud.pos.x.toFixed(2)}px,${bud.pos.y.toFixed(2)}px)}`);
          // the bud's name keeps inside the window, whatever its width (it may hold a year)
          const width = layers.names.querySelector(`[data-month="${month.key}"]`)?.offsetWidth ?? 0;
          const x = Math.min(bud.pos.x - 28 * K, W - shift().x - width - 16 * K);
          rules.push(`.v3-name[data-month="${month.key}"]{transform:translate(${x.toFixed(1)}px,${(bud.pos.y - 54 * K).toFixed(1)}px)}`);
        }
        return;
      }
      const pose = gardenPose(slot, W, H);
      const r = slot.rad * K;
      rules.push(`.v3-flowers .v3-flower[data-month="${month.key}"]{transform:${poseTransform(pose)}}`);
      rules.push(`.v3-name[data-month="${month.key}"]{transform:translate(${(pose.x - r * 0.9).toFixed(1)}px,${(pose.y - r - 26 * K).toFixed(1)}px)}`);
    });
    const hero = S.hero;
    if (hero && S.heroPose) {
      rules.push(`.v3-heroes .v3-flower[data-month="${hero.month.key}"]{transform:${poseTransform(S.heroPose)}${S.receded ? ';opacity:.2' : ''}}`);
      rules.push(spinRules(hero.month.key, hero.count, S.spin.to, S.heroPose.rot));
    }
    const band = -160 * K;
    rules.push(`.v3-stage.is-open .v3-band{transform:translateX(${band.toFixed(1)}px) skewX(-17deg)}.v3-stage.is-open .v3-band2{transform:translateX(${(band * 1.4).toFixed(1)}px) skewX(-17deg)}`);
    const dp = dayPose(W, H);
    const a = (dp.dir * Math.PI) / 180;
    rules.push(`.v3-pcontent{transform:translate(${(dp.x + Math.cos(a) * dp.L * 0.44).toFixed(1)}px,${(dp.y + Math.sin(a) * dp.L * 0.44 - 90).toFixed(1)}px) rotate(${(dp.dir + 90).toFixed(2)}deg)}`);
    sheets.place.textContent = rules.join('');
  }

  // ─── garden: head, hover, focus ───
  const focusIndex = () => clamp(current - Math.round(pan), 0, months.length - 1);

  function swapText(element, text) {
    if (element.textContent === text) return;
    element.textContent = text;
    element.classList.add('is-fresh');
    view.requestAnimationFrame(() => element.classList.remove('is-fresh'));
  }

  function setGardenHead(index) {
    const month = months[index];
    if (!month || month.key === headShown) return;
    headShown = month.key;
    const label = monthLabel(month);
    swapText($('.v3-head-month'), label.name[0].toLocaleUpperCase(getLocale()) + label.name.slice(1));
    $('.v3-head-year').textContent = label.year;
    $('.v3-head-stats').textContent = [label.cycles, label.summary].filter(Boolean).join(' · ');
    $('[data-v3="open-month"]').hidden = month.isBud;
    for (const name of layers.names.children) name.classList.toggle('is-on', name.dataset.month === month.key);
    drawDial();
  }

  /** The halo dial behind the head the garden is showing (redrawn on focus, size or data change). */
  function drawDial() {
    const index = months.findIndex(month => month.key === headShown);
    const month = months[index];
    const markup = month && !month.isBud ? dialMarkup(gardenPose(slotFor(index), W, H), K) : '';
    if (markup === dialShown) return;
    dialShown = markup;
    const svg = $('.v3-dial-svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = markup;
  }

  function rovingMonth(key) {
    for (const flower of flowers.values()) flower.hit?.setAttribute('tabindex', flower.month.key === key ? '0' : '-1');
    bud?.hit.setAttribute('tabindex', bud.month.key === key ? '0' : '-1');
  }

  function setPan(value, { glide = true } = {}) {
    const next = clampPan(value, current + 1);
    if (next === pan) return;
    pan = next;
    layers.track.classList.toggle('is-gliding', glide);
    place();
    if (!pointer) setGardenHead(focusIndex());
  }

  // ─── canvas drawing ───
  function drawClone() {
    fx.draw(context => {
      if (clone) drawPetal(context, clone.at, clone.state, paint);
    });
  }

  function burst(x, y, colors, count, distance, ring) {
    const item = makeBurst(x, y, colors, count, distance, ring ? paint.ring : null, K, random);
    bursts.add(item);
    item.progress = { e: 0, p: 0 };
    clock.tween(900, (e, p) => {
      item.progress = { e, p };
      redrawFx();
    }, EASE.out5).then(() => { bursts.delete(item); redrawFx(); });
  }

  function redrawFx() {
    fx.draw(context => {
      if (clone) drawPetal(context, clone.at, clone.state, paint);
      for (const item of bursts) drawBurst(context, item, item.progress.e, item.progress.p, K);
    });
  }

  // ─── ui ───
  function showUI(name, on) {
    ui[name].classList.toggle('is-shown', on);
  }

  function setBand(state) {
    root.dataset.band = state;
    app?.classList.toggle('d-v3-band', state === 'flower');
  }

  function fillFlowerUI(index) {
    const flower = S.hero;
    if (!flower) return;
    const day = flower.month.days[index];
    if (!day) return;
    const entry = data.entries[day.key];
    $('.v3-fmonth').textContent = `${monthTitle(flower.month.key)} ${flower.month.key.slice(0, 4)}`;
    const kick = $('.v3-kick-ink');
    const capital = text => (text ? text[0].toLocaleUpperCase(getLocale()) + text.slice(1) : '');
    kick.textContent = day.isToday ? capital(t('today')) : day.isFuture ? capital(t('still to come')) : capital(weekday(day.key));
    kick.classList.toggle('is-off', !day.isToday);
    swapText($('.v3-fnum'), `${day.day}.`);
    $('.v3-fmon').textContent = monthAfterDay(day.key);
    $('.v3-fsub').textContent = [capital(weekday(day.key)), cycleWords(day)].filter(Boolean).join(' · ');
    $('.v3-facts').innerHTML = dayFacts(day, entry).map(fact => `<span class="v3-fact${fact.kind ? ` is-${fact.kind}` : ''}">${escapeHtml(fact.text)}</span>`).join('');
    $('.v3-fopen').textContent = `${t('Open the petal')} ›`;
  }

  function fillDayUI(day) {
    const capital = text => (text ? text[0].toLocaleUpperCase(getLocale()) + text.slice(1) : '');
    $('.v3-band-day').textContent = String(day.day);
    $('.v3-band-month').textContent = day.key.slice(5, 7);
    $('.v3-band-weekday').textContent = weekday(day.key);
    $('.v3-day-title').textContent = longDate(day.key);
    $('.v3-day-sub').textContent = cycleWords(day);
    $('.v3-pk').textContent = day.isToday ? capital(t('today')) : day.isFuture ? capital(t('still to come')) : '';
    swapText($('.v3-pnum'), String(day.day));
    $('.v3-pwd').textContent = weekday(day.key);
    $('.v3-pcd').textContent = cycleWords(day);
    $('.v3-pcontent').classList.toggle('is-dark', S.hero?.petals[S.sel]?.state === 'bleed');
    mountEditor($('.v3-rows'), day.key);
  }

  // ─── the flower: selection and turning ───
  function currentSpin() {
    const { from, to, start, ms } = S.spin;
    if (!ms) return to;
    const p = clamp((view.performance.now() - start) / ms, 0, 1);
    return lerp(from, to, 1 - Math.exp(-5 * p) * (1 - p));
  }

  function labelsOf(flower) {
    return flower.petals.map(petal => petal.label);
  }

  /** Turns the open flower to `target` the v3 way: a soft exponential approach. */
  function spinTo(target) {
    const flower = S.hero;
    const from = currentSpin();
    S.spin = { from, to: target, start: view.performance.now(), ms: clock.duration(760) };
    motion.release(flower.spin, ...labelsOf(flower));
    const ease = p => 1 - Math.exp(-5 * p) * (1 - p);
    const rot = S.heroPose?.rot ?? 0;
    const spin = value => lerp(from, target, value);
    motion.move(flower.spin, 760, e => ({ transform: `rotate(${spin(e).toFixed(3)}deg)` }), ease);
    flower.petals.forEach((petal, i) => motion.move(petal.label, 760, e => ({ transform: labelTransform(i, flower.count, spin(e), rot) }), ease));
    const token = S.spin;
    view.setTimeout(() => {
      if (S.spin !== token || S.hero !== flower) return;
      S.spin = { from: target, to: target, start: 0, ms: 0 };
      place();
      motion.release(flower.spin, ...labelsOf(flower));
    }, token.ms + 40);
  }

  /** A lighter brush under the petal the pointer rests on (null: none). */
  function hoverBrush(index) {
    S.hero?.petals.forEach(petal => petal.brush?.classList.toggle('is-hov', petal.index === index));
  }

  function markSelected(flower, index) {
    flower.petals.forEach(petal => {
      petal.element.classList.toggle('is-sel', petal.index === index);
      petal.brush?.classList.toggle('is-sel', petal.index === index);
      let v = (((petal.index - index) % flower.count) + flower.count) % flower.count;
      if (v > flower.count / 2) v -= flower.count;
      petal.element.classList.toggle('is-far', v !== petal.index - index);
      petal.element.setAttribute('tabindex', petal.index === index ? '0' : '-1');
    });
  }

  function select(index, { notify = true } = {}) {
    const flower = S.hero;
    if (!flower) return;
    S.sel = clamp(index, 0, flower.count - 1);
    markSelected(flower, S.sel);
    fillFlowerUI(S.sel);
    spinTo(selectedTurn(S.sel, flower.count, S.spin.to));
    if (notify) actions.selectDay?.(flower.month.days[S.sel].key);
  }

  function step(direction) {
    const flower = S.hero;
    const next = S.sel + direction;
    if (next < 0 || next >= flower.count) { actions.stepMonth?.(direction, direction > 0 ? 'first' : 'last'); return; }
    select(next);
  }

  function showLabels(flower, selected) {
    flower.petals.forEach(petal => petal.element.dataset.near = String(Math.min(10, wrappedDistance(petal.index, selected, flower.count))));
    flower.root.classList.add('has-labels');
  }

  // ─── moving heads between the garden and the hero layer ───
  function toHero(flower, pose) {
    S.hero = flower;
    S.heroPose = pose;
    S.receded = false;
    flower.root.classList.add('is-hero');
    flower.root.classList.remove('is-hover');
    flower.days.removeAttribute('aria-hidden');
    flower.hit?.setAttribute('tabindex', '-1');
    place();
    layers.heroes.append(flower.root);
  }

  function backToGarden(flower) {
    motion.release(flower.root, flower.spin, flower.grow, ...labelsOf(flower));
    flower.root.classList.remove('is-hero', 'has-labels', 'is-ready', 'is-receded');
    flower.days.setAttribute('aria-hidden', 'true');
    flower.petals.forEach(petal => {
      petal.element.classList.remove('is-sel', 'is-far', 'is-gone');
      petal.brush?.classList.remove('is-sel', 'is-hov');
      petal.element.setAttribute('tabindex', '-1');
    });
    const before = months.slice(flower.index + 1).map(month => layers.flowers.querySelector(`[data-month="${month.key}"]`)).find(Boolean);
    layers.flowers.insertBefore(flower.root, before ?? null);
    root.querySelector(`.v3-stub[data-month="${flower.month.key}"]`)?.classList.remove('is-on');
    S.hero = null;
    S.heroPose = null;
    S.spin = { from: 0, to: 0, start: 0, ms: 0 };
    place();
  }

  /** Runs one stretch of a transition: compositor tracks plus a canvas frame per tick. */
  function stretch(ms, ease, tracks, onFrame = null) {
    const runs = tracks.map(([element, frame]) => motion.move(element, ms, frame, ease));
    runs.push(clock.tween(ms, (e, p) => onFrame?.(e, p), ease));
    return Promise.all(runs);
  }

  const spinTracks = (flower, spinAt, rotAt) => [
    [flower.spin, (e, p) => ({ transform: `rotate(${spinAt(e, p).toFixed(3)}deg)` })],
    ...flower.petals.map((petal, i) => [petal.label, (e, p) => ({ transform: labelTransform(i, flower.count, spinAt(e, p), rotAt(e, p)) })]),
  ];
  const camera = (ox, oy, k) => `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) scale(${k.toFixed(4)}) translate(${(-ox).toFixed(1)}px, ${(-oy).toFixed(1)}px)`;
  const bandAt = (x, factor = 1) => `translateX(${(x * factor).toFixed(1)}px) skewX(-17deg)`;

  function stemFrame(flower, pose, local) {
    stems.draw(context => drawStem(context, pose, local, { color: paint.stem, width: 3.4 * K }));
  }

  // ─── garden → flower ───
  async function openFlower(flower, selected) {
    showUI('garden', false);
    const gp = shownGardenPose(flower);
    const [ax, ay] = gp.anchor;
    toHero(flower, gp);
    flower.root.classList.add('is-moving');
    let ux = gp.x - ax;
    let uy = gp.y - ay;
    const ul = Math.hypot(ux, uy);
    ux /= ul;
    uy /= ul;
    const anchorLocal = pose => toLocal(pose, ax, ay);
    // 1 · grip: the flower is pulled down toward the line (anticipation)
    const grip = e => ({ ...gp, x: gp.x - ux * 12 * K * e, y: gp.y - uy * 12 * K * e, s: gp.s * (1 - 0.035 * e), rot: gp.rot - 2 * e });
    await stretch(460, EASE.sine, [[flower.root, e => ({ transform: poseTransform(grip(e)) })]], e => stemFrame(flower, grip(e), anchorLocal(grip(e))));
    // 2 · jerk: a fast yank against the stem's tension
    const p0 = grip(1);
    const jerk = e => ({ ...p0, x: p0.x + ux * 52 * K * e, y: p0.y + uy * 52 * K * e, s: lerp(p0.s, gp.s * 1.05, e), rot: lerp(p0.rot, gp.rot + 3, e) });
    await stretch(230, EASE.out, [[flower.root, e => ({ transform: poseTransform(jerk(e)) })]], e => stemFrame(flower, jerk(e), anchorLocal(jerk(e))));
    // 3 · snap: the stem tears at the coil
    const p1 = jerk(1);
    const v0 = anchorLocal(p1);
    root.querySelector(`.v3-stub[data-month="${flower.month.key}"]`)?.classList.add('is-on');
    burst(ax, ay, [paint['speck-stem'], paint['speck-leaf'], paint.pollen], 8, 40, false);
    const fp = flowerPose(W, H);
    const ctrl = { x: lerp(p1.x, fp.x, 0.78), y: p1.y + (fp.y - p1.y) * 0.12 };
    const r0 = 0;
    const rt = selectedTurn(selected, flower.count, r0);
    S.sel = selected;
    markSelected(flower, selected);
    const camO = [p1.x, p1.y];
    // 4 · zoom: the torn flower swings toward you and becomes the scene
    const zoom = (e, p) => {
      const u = 1 - e;
      const wobble = 7 * Math.exp(-4.5 * p) * Math.sin(p * 24);
      return {
        x: u * u * p1.x + 2 * u * e * ctrl.x + e * e * fp.x,
        y: u * u * p1.y + 2 * u * e * ctrl.y + e * e * fp.y,
        s: p1.s * (fp.s / p1.s) ** e,
        rot: lerp(p1.rot, 0, e) + wobble,
      };
    };
    const spinAt = (e, p) => lerp(r0, rt, EASE.inOut(Math.min(1, p * 1.05)));
    const free = [v0[0] * 0.12, 178];
    let labelled = false;
    await stretch(1750, EASE.camera, [
      [flower.root, (e, p) => ({ transform: poseTransform(zoom(e, p)) })],
      ...spinTracks(flower, spinAt, (e, p) => zoom(e, p).rot),
      [layers.garden, (e, p) => ({ transform: camera(camO[0], camO[1], 1 + 0.45 * e), opacity: 1 - EASE.out(Math.min(1, p * 1.5)) })],
      [bands.band, e => ({ transform: bandAt(-160 * e * K) })],
      [bands.band2, e => ({ transform: bandAt(-160 * e * K, 1.4) })],
    ], (e, p) => {
      const k = EASE.out(Math.min(1, p * 1.8));
      stemFrame(flower, zoom(e, p), [lerp(v0[0], free[0], k), lerp(v0[1], free[1], k)]);
      if (p > 0.6 && !labelled) { labelled = true; showLabels(flower, selected); }
    });
    stems.clear();
    S.heroPose = fp;
    S.spin = { from: rt, to: rt, start: 0, ms: 0 };
    root.classList.add('is-open');
    flower.root.classList.add('is-ready');
    flower.root.classList.remove('is-moving');
    place();
    motion.release(flower.root, flower.spin, ...labelsOf(flower), layers.garden, bands.band, bands.band2);
    fillFlowerUI(selected);
    setBand('flower');
    showUI('flower', true);
  }

  // ─── flower → garden ───
  async function closeFlower() {
    const flower = S.hero;
    showUI('flower', false);
    flower.root.classList.remove('is-ready', 'has-labels');
    flower.root.classList.add('is-moving');
    setBand('off');
    await clock.wait(300);
    const fp = S.heroPose;
    const gp = shownGardenPose(flower);
    const ctrl = { x: lerp(gp.x, fp.x, 0.78), y: gp.y + (fp.y - gp.y) * 0.12 };
    const r0 = currentSpin();
    const rt = nearestTurn(r0, 0);
    flower.petals.forEach(petal => { petal.element.classList.remove('is-sel', 'is-far'); petal.brush?.classList.remove('is-sel', 'is-hov'); });
    const back = e => {
      const u = 1 - e;
      return { x: u * u * fp.x + 2 * u * e * ctrl.x + e * e * gp.x, y: u * u * fp.y + 2 * u * e * ctrl.y + e * e * gp.y, s: fp.s * (gp.s / fp.s) ** e, rot: lerp(0, gp.rot, e) };
    };
    const free = [0, 178];
    root.classList.remove('is-open');
    await stretch(1600, EASE.camera, [
      [flower.root, e => ({ transform: poseTransform(back(e)) })],
      ...spinTracks(flower, e => lerp(r0, rt, e), e => back(e).rot),
      [layers.garden, (e, p) => ({ transform: camera(gp.x, gp.y, 1 + 0.45 * (1 - e)), opacity: EASE.sine(clamp(p * 1.3 - 0.15, 0, 1)) })],
      [bands.band, e => ({ transform: bandAt(-160 * (1 - e) * K) })],
      [bands.band2, e => ({ transform: bandAt(-160 * (1 - e) * K, 1.4) })],
    ], (e, p) => {
      const pose = back(e);
      const k = 1 - clamp((p - 0.55) / 0.45, 0, 1);
      const joined = toLocal(pose, gp.anchor[0], gp.anchor[1]);
      stemFrame(flower, pose, [lerp(joined[0], free[0], k), lerp(joined[1], free[1], k)]);
    });
    // settle: re-seated on its stem, a small dip like a branch taking weight
    const dip = p => ({ ...gp, y: gp.y + Math.sin(p * Math.PI) * 5 * K * (1 - p * 0.5) });
    await stretch(700, EASE.linear, [[flower.root, (e, p) => ({ transform: poseTransform(dip(p)) })]], (e, p) => stemFrame(flower, dip(p), toLocal(dip(p), gp.anchor[0], gp.anchor[1])));
    stems.clear();
    flower.root.classList.remove('is-moving');
    backToGarden(flower);
    motion.release(layers.garden, bands.band, bands.band2);
    headShown = '';
    setGardenHead(focusIndex());
    rovingMonth(flower.month.key);
    showUI('garden', true);
  }

  // ─── one month to the next, inside the flower scene ───
  async function swapMonth(next, direction, selected) {
    const flower = S.hero;
    showUI('flower', false);
    flower.root.classList.remove('is-ready');
    const fp = flowerPose(W, H);
    const target = selectedTurn(selected, next.count, 0);
    const r0 = currentSpin();
    // the next month's head waits in place, turned a little further, and fades in as this one leaves
    S.hero = null;
    motion.release(flower.spin, ...labelsOf(flower));
    next.root.classList.add('is-hero');
    next.days.removeAttribute('aria-hidden');
    markSelected(next, selected);
    showLabels(next, selected);
    const pose = { ...fp };
    const nextRules = `.v3-heroes .v3-flower[data-month="${next.month.key}"]{transform:${poseTransform(pose)}}`;
    sheets.place.textContent += nextRules;
    layers.heroes.append(next.root);
    await stretch(1300, EASE.inOut, [
      [flower.spin, e => ({ transform: `rotate(${(r0 - 80 * direction * e).toFixed(3)}deg)` })],
      [flower.root, (e, p) => ({ transform: poseTransform({ ...fp, x: fp.x - 40 * K * e, y: fp.y + 40 * K * e }), opacity: 1 - EASE.out(Math.min(1, p * 1.3)) })],
      ...spinTracks(next, e => target + 70 * direction * (1 - e), () => 0),
      [next.root, (e, p) => ({ opacity: EASE.sine(clamp(p * 1.25 - 0.1, 0, 1)) })],
    ]);
    S.hero = flower;
    backToGarden(flower);
    S.hero = next;
    S.heroPose = pose;
    S.sel = selected;
    S.spin = { from: target, to: target, start: 0, ms: 0 };
    place();
    motion.release(next.root, next.spin, ...labelsOf(next));
    next.root.classList.add('is-ready');
    fillFlowerUI(selected);
    showUI('flower', true);
  }

  // ─── flower → day: the petal tears off and flies to the parchment ───
  async function openDay(index) {
    const flower = S.hero;
    const petal = flower.petals[index];
    showUI('flower', false);
    flower.root.classList.remove('is-ready');
    setBand('day');
    const fp = S.heroPose;
    const g0 = petalInWindow(index, flower.count, currentSpin(), fp);
    clone = { at: { ...g0 }, state: petal.state };
    petal.element.classList.add('is-gone');
    const ca = Math.cos((g0.dir * Math.PI) / 180);
    const sa = Math.sin((g0.dir * Math.PI) / 180);
    const frame = at => { clone.at = at; redrawFx(); };
    // 1 · lift: the petal loosens at its base, a tiny tug
    await clock.tween(420, (e, p) => {
      const lift = 9 * K * e;
      const tug = 1.4 * Math.sin(p * Math.PI * 5) * (1 - p);
      frame({ ...g0, x: g0.x + ca * lift, y: g0.y + sa * lift, dir: g0.dir + tug, L: g0.L * (1 + 0.03 * e), Wd: g0.Wd * (1 + 0.03 * e), shadow: 0.4 * e });
    }, EASE.sine);
    // 2 · peel: it curls away from the head
    await clock.tween(600, e => {
      const lift = 9 * K + 18 * K * e;
      frame({ ...g0, x: g0.x + ca * lift, y: g0.y + sa * lift, dir: g0.dir - 12 * e, L: g0.L * 1.03, Wd: g0.Wd * 1.03, bend: 0.6 * e, shadow: 0.4 + 0.3 * e });
    }, EASE.inOut);
    // 3 · pop: released; the flower steps back
    const st = { ...clone.at };
    const sparks = petal.state === 'bleed' || petal.state === 'spot' ? ['speck-bleed', 'speck-bleed-2'] : petal.state === 'mark' ? ['speck-mark', 'speck-mark-2'] : ['speck-rec', 'speck-rec-2'];
    burst(st.x, st.y, sparks.map(name => paint[name]), 7, 40, true);
    const receded = { ...fp, x: fp.x - 46 * K, s: fp.s * 0.97 };
    const recede = stretch(1200, EASE.inOut, [[flower.root, e => ({ transform: poseTransform({ ...fp, x: fp.x - 46 * K * e, s: fp.s * (1 - 0.03 * e) }), opacity: 1 - 0.8 * e })]]);
    // 4 · flight: it drifts toward you, unfurls and straightens
    const dp = dayPose(W, H);
    const r0 = st.Wd / st.L;
    const r1 = dp.Wd / dp.L;
    await clock.tween(1350, (e, p) => {
      const q = arcPoint(st, dp, 0.12 * H, e);
      const pop = p < 0.25 ? 1 + 0.07 * Math.sin((Math.PI * p) / 0.25) : 1;
      const L = st.L * (dp.L / st.L) ** e * pop;
      frame({ x: q.x, y: q.y, dir: turnLerp(st.dir, dp.dir, e), L, Wd: L * lerp(r0, r1, EASE.inOut(p)), bend: 0.6 * (1 - EASE.back(p)), shadow: 0.7 - 0.4 * e });
    }, EASE.inOut);
    await recede;
    clone.at = { ...dp, bend: 0, shadow: 0.3 };
    redrawFx();
    S.heroPose = receded;
    S.receded = true;
    place();
    motion.release(flower.root);
    fillDayUI(flower.month.days[index]);
    showUI('day', true);
  }

  // ─── day → flower: the petal flies home ───
  async function closeDay() {
    const flower = S.hero;
    const index = S.sel;
    const petal = flower.petals[index];
    showUI('day', false);
    setBand('flower');
    await clock.wait(260);
    paintGerbera(flower, data.monthOf(flower.month.key), data.entries);
    clone.state = petal.state;
    const fp = flowerPose(W, H);
    const g0 = petalInWindow(index, flower.count, currentSpin(), fp);
    const st = { ...clone.at };
    const rp = S.heroPose;
    const r0 = st.Wd / st.L;
    const r1 = g0.Wd / g0.L;
    await stretch(1250, EASE.inOut, [[flower.root, e => ({ transform: poseTransform({ x: lerp(rp.x, fp.x, e), y: lerp(rp.y, fp.y, e), rot: 0, s: lerp(rp.s, fp.s, e) }), opacity: 0.2 + 0.8 * e })]], (e, p) => {
      const q = arcPoint(st, g0, 0.1 * H, e);
      const L = st.L * (g0.L / st.L) ** e;
      clone.at = { x: q.x, y: q.y, dir: turnLerp(st.dir, g0.dir, e), L, Wd: L * lerp(r0, r1, e), bend: 0.45 * Math.sin(Math.PI * p), shadow: 0.35 * (1 - e) };
      redrawFx();
    });
    clone = null;
    S.heroPose = fp;
    S.receded = false;
    place();
    motion.release(flower.root);
    petal.element.classList.add('is-seating');
    petal.element.classList.remove('is-gone');
    view.requestAnimationFrame(() => view.requestAnimationFrame(() => petal.element.classList.remove('is-seating')));
    burst(g0.x, g0.y, [], 0, 0, true);
    flower.root.classList.add('is-ready');
    select(index, { notify: false });
    showUI('flower', true);
  }

  // ─── a scene without a journey (fresh load, deep link, or a jump) ───
  function placeDirectly(target) {
    clone = null;
    redrawFx();
    stems.clear();
    if (S.hero) backToGarden(S.hero);
    for (const name of Object.keys(ui)) showUI(name, false);
    root.classList.remove('is-open');
    setBand('off');
    if (target.scene === 'garden') {
      const index = months.findIndex(month => month.key === target.month);
      if (index >= 0 && index <= current) setPan(current - index, { glide: false });
      headShown = '';
      setGardenHead(focusIndex());
      setScene('garden');
      showUI('garden', true);
      return;
    }
    const flower = flowers.get(target.month);
    if (!flower) return;
    const selected = target.scene === 'day' ? dayIndex(flower, target.day) : clamp(target.selected ?? 0, 0, flower.count - 1);
    toHero(flower, flowerPose(W, H));
    S.sel = selected;
    const turn = selectedTurn(selected, flower.count, 0);
    S.spin = { from: turn, to: turn, start: 0, ms: 0 };
    markSelected(flower, selected);
    showLabels(flower, selected);
    root.classList.add('is-open');
    if (target.scene === 'flower') {
      place();
      flower.root.classList.add('is-ready');
      fillFlowerUI(selected);
      setBand('flower');
      setScene('flower');
      showUI('flower', true);
      return;
    }
    const fp = S.heroPose;
    S.heroPose = { ...fp, x: fp.x - 46 * K, s: fp.s * 0.97 };
    S.receded = true;
    place();
    flower.petals[selected].element.classList.add('is-gone');
    clone = { at: { ...dayPose(W, H), bend: 0, shadow: 0.3 }, state: flower.petals[selected].state };
    redrawFx();
    setBand('day');
    fillDayUI(flower.month.days[selected]);
    setScene('day');
    showUI('day', true);
  }

  const dayIndex = (flower, key) => clamp(Number(key?.slice(8)) - 1 || 0, 0, flower.count - 1);
  const monthIndex = key => months.findIndex(month => month.key === key && !month.isBud);
  function setScene(scene) { root.dataset.scene = scene; }

  async function stepToward(target) {
    const from = shown;
    if (!from) { placeDirectly(target); return target; }
    if (from.scene === 'garden') {
      if (target.scene === 'garden') return target;
      const flower = flowers.get(target.month);
      if (!flower) { placeDirectly(target); return target; }
      const selected = target.scene === 'day' ? dayIndex(flower, target.day) : clamp(target.selected ?? 0, 0, flower.count - 1);
      setScene('flower');
      await openFlower(flower, selected);
      return { scene: 'flower', month: target.month };
    }
    if (from.scene === 'flower') {
      if (target.scene === 'garden') { setScene('garden'); await closeFlower(); return { scene: 'garden', month: from.month }; }
      if (target.month !== from.month) {
        const next = flowers.get(target.month);
        if (!next) { placeDirectly(target); return target; }
        if (Math.abs(monthIndex(target.month) - monthIndex(from.month)) === 1) {
          const selected = target.scene === 'day' ? dayIndex(next, target.day) : clamp(target.selected ?? 0, 0, next.count - 1);
          await swapMonth(next, Math.sign(monthIndex(target.month) - monthIndex(from.month)), selected);
          return { scene: 'flower', month: target.month };
        }
        setScene('garden');
        await closeFlower();
        return { scene: 'garden', month: from.month };
      }
      if (target.scene === 'flower') {
        if (target.selected != null && target.selected !== S.sel) select(target.selected, { notify: false });
        return target;
      }
      const index = dayIndex(S.hero, target.day);
      if (index !== S.sel) { S.sel = index; markSelected(S.hero, index); }
      setScene('day');
      await openDay(index);
      return target;
    }
    // from the day
    if (target.scene === 'day' && target.month === from.month) {
      if (target.day !== from.day) switchDay(target.day);
      return target;
    }
    setScene('flower');
    await closeDay();
    return { scene: 'flower', month: from.month };
  }

  /** The next or previous day while the parchment stays open. */
  function switchDay(key) {
    const flower = S.hero;
    const index = dayIndex(flower, key);
    flower.petals[S.sel]?.element.classList.remove('is-gone');
    S.sel = index;
    markSelected(flower, index);
    const turn = selectedTurn(index, flower.count, S.spin.to);
    S.spin = { from: turn, to: turn, start: 0, ms: 0 };
    place();
    flower.petals[index].element.classList.add('is-gone');
    clone.state = flower.petals[index].state;
    redrawFx();
    fillDayUI(flower.month.days[index]);
  }

  const sameScene = (a, b) => a && b && a.scene === b.scene && a.month === b.month && (a.scene !== 'day' || a.day === b.day);

  async function run() {
    if (running) { if (!sameScene(wanted, heading)) motion.boost(); return; }
    running = true;
    try {
      while (wanted && !sameScene(shown, wanted)) {
        const target = wanted;
        heading = target;
        clock.begin();
        root.classList.add('is-busy');
        shown = await stepToward(target);
        clock.end();
        root.classList.remove('is-busy');
        setScene(shown.scene);
      }
    } finally {
      clock.end();
      root.classList.remove('is-busy');
      running = false;
      heading = null;
    }
    if (shown?.scene === 'day') $('.v3-day-title')?.focus({ preventScroll: true });
  }

  // ─── the garden entrance after sign-in: the line draws itself, heads bloom ───
  // With `from` (the sign-in gerbera's window pose, handoff.js) a copy of that gerbera flies to
  // today's month while that month's stem grows up out of its coil to meet it.
  async function enterGarden(from = null) {
    clock.begin();
    root.classList.add('is-busy', 'is-entering');
    app?.classList.add('d-v3-quiet');
    showUI('garden', false);
    const today = flowers.get(data.todayKey.slice(0, 7)) ?? flowers.get(months[current]?.key);
    const growing = [];
    // the line and its coils are wiped in from the left
    growing.push(stretch(2300, EASE.sine, [
      [layers.reveal, e => ({ transform: `translateX(${(-(1 - e) * 100).toFixed(2)}%)` })],
      [layers.revealIn, e => ({ transform: `translateX(${((1 - e) * 100).toFixed(2)}%)` })],
    ]));
    const delayOf = index => 500 + Math.max(0, slotFor(index).t) * 1500;
    for (const flower of flowers.values()) {
      if (from && flower === today) continue;
      const name = layers.names.querySelector(`[data-month="${flower.month.key}"]`);
      const delay = delayOf(flower.index);
      growing.push(motion.move(flower.grow, 1100, (e, p) => ({ transform: `scale(${(0.15 + 0.85 * EASE.back(p)).toFixed(3)})` }), EASE.linear, { delay }));
      growing.push(motion.move(flower.root, 1100, (e, p) => ({ opacity: clamp(p * 3, 0, 1) }), EASE.linear, { delay }));
      if (name) growing.push(motion.move(name, 1100, (e, p) => ({ opacity: clamp(p * 1.5 - 0.4, 0, 1) }), EASE.linear, { delay }));
    }
    if (bud) {
      const delay = 500 + slotFor(months.length - 1).t * 1500;
      growing.push(motion.move(bud.root, 900, e => ({ opacity: e }), EASE.sine, { delay }));
      const name = layers.names.querySelector(`[data-month="${bud.month.key}"]`);
      if (name) growing.push(motion.move(name, 900, e => ({ opacity: e }), EASE.sine, { delay }));
    }
    if (from && today) growing.push(flyIn(from, today));
    else if (today) {
      const name = layers.names.querySelector(`[data-month="${today.month.key}"]`);
      growing.push(motion.move(today.root, 900, e => ({ opacity: e }), EASE.sine, { delay: 400 }));
      if (name) growing.push(motion.move(name, 900, e => ({ opacity: e }), EASE.sine, { delay: 400 }));
    }
    await Promise.all(growing);
    await clock.wait(700);
    root.classList.remove('is-entering');
    motion.release(layers.reveal, layers.revealIn, bud?.root, ...[...flowers.values()].flatMap(flower => [flower.root, flower.grow]), ...layers.names.children);
    headShown = '';
    setGardenHead(focusIndex());
    showUI('garden', true);
    app?.classList.remove('d-v3-quiet');
    root.classList.remove('is-busy');
    clock.end();
  }

  async function flyIn(from, flower) {
    const copy = buildGerbera(document, layers.heroes, loginMonth(data.todayKey), { decorative: true });
    copy.root.classList.add('is-copy');
    sheets.place.textContent += `.v3-heroes .v3-flower.is-copy{transform:${poseTransform(from)}}`;
    const to = shownGardenPose(flower);
    const name = layers.names.querySelector(`[data-month="${flower.month.key}"]`);
    flower.root.classList.add('is-waiting');
    const local = toLocal(to, to.anchor[0], to.anchor[1]);
    const r0 = from.spin ?? 0;
    const rt = nearestTurn(r0, 0);
    const at = e => ({ ...arcPoint(from, to, 0.08 * H, e), rot: lerp(from.rot, to.rot, e), s: from.s * (to.s / from.s) ** e });
    const flight = [
      [copy.root, e => ({ transform: poseTransform(at(e)) })],
      [copy.spin, e => ({ transform: `rotate(${lerp(r0, rt, e).toFixed(3)}deg)` })],
    ];
    if (name) flight.push([name, (e, p) => ({ opacity: clamp((p - 0.6) / 0.4, 0, 1) })]);
    await clock.wait(380);
    // the month's stem grows up out of its coil while the head flies in, so the head lands on it
    await stretch(2100, EASE.camera, flight, (e, p) => {
      stems.draw(context => drawStem(context, to, local, { color: paint.stem, width: 3.4 * K, grown: clamp((p - 0.62) / 0.38, 0, 1) }));
    });
    flower.root.classList.remove('is-waiting');
    motion.release(flower.root);
    stems.clear();
    await motion.play(copy.root, [{ opacity: 1 }, { opacity: 0 }], 800);
    copy.root.remove();
  }

  // ─── input ───
  let pointer = null; // { id, x, y, pan, moved, target }
  const tangent = () => {
    const a = rodPoint(slotOf(0).t - SLOT_STEP, W, H);
    const b = rodPoint(slotOf(0).t, W, H);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: (b[0] - a[0]) / l, y: (b[1] - a[1]) / l, slot: l };
  };

  root.addEventListener('pointerdown', event => {
    motion.boost();
    if (shown?.scene !== 'garden' || clock.busy || event.button !== 0) return;
    if (event.target.closest?.('.v3-hit-ui')) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pan, moved: false };
  }, true);
  root.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.moved && Math.hypot(dx, dy) < DRAG_START) return;
    if (!pointer.moved) {
      pointer.moved = true;
      root.setPointerCapture?.(event.pointerId);
      root.classList.add('is-dragging');
    }
    const along = tangent();
    setPan(pointer.pan + (dx * along.x + dy * along.y) / along.slot, { glide: false });
  });
  const endDrag = event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const moved = pointer.moved;
    pointer = null;
    root.classList.remove('is-dragging');
    if (moved) {
      // land on a whole month, so one head always stands in the focus place
      setPan(Math.round(pan));
      setGardenHead(focusIndex());
      root.addEventListener('click', swallow, { capture: true, once: true });
      view.setTimeout(() => root.removeEventListener('click', swallow, { capture: true }), 0);
    }
  };
  const swallow = event => { event.stopPropagation(); event.preventDefault(); };
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);

  root.addEventListener('click', event => {
    const control = event.target.closest?.('[data-v3], .v3-hit, .v3-petal, .v3-bud-hit');
    if (!control || !shown) return;
    const action = control.dataset.v3;
    if (action === 'open-month' && shown.scene === 'garden') {
      const month = months[focusIndex()];
      if (month && !month.isBud) actions.openMonth?.(month.key);
    } else if (action === 'write-today') actions.writeToday?.();
    else if (action === 'garden') actions.toGarden?.();
    else if (action === 'flower') actions.toFlower?.();
    else if (action === 'open-day' && S.hero) actions.openDay?.(S.hero.month.days[S.sel].key);
    else if (control.classList.contains('v3-hit') && shown.scene === 'garden' && !clock.busy) {
      actions.openMonth?.(control.closest('.v3-flower').dataset.month);
    } else if (control.classList.contains('v3-petal') && shown.scene === 'flower' && !clock.busy && control.closest('.is-ready')) {
      actions.openDay?.(control.dataset.day);
    } else if (control.classList.contains('v3-bud-hit') && !clock.busy) {
      motion.move(bud.head, 1400, (e, p) => ({ transform: `scale(${BUD_SCALE * K}) rotate(${(7 * Math.exp(-3.5 * p) * Math.sin(p * 16)).toFixed(2)}deg)` }), EASE.linear);
    }
  });
  root.addEventListener('pointerover', event => {
    if (pointer?.moved || clock.busy || !shown) return;
    if (shown.scene === 'garden') {
      const flower = event.target.closest?.('.v3-flowers .v3-flower');
      const hit = event.target.closest?.('.v3-hit, .v3-bud-hit');
      if (flower && hit) { flower.classList.add('is-hover'); setGardenHead(months.findIndex(month => month.key === flower.dataset.month)); }
      if (event.target.closest?.('.v3-bud-hit')) setGardenHead(months.length - 1);
    }
    const petal = event.target.closest?.('.v3-petal');
    if (petal && shown.scene === 'flower' && petal.closest('.is-ready')) {
      hoverBrush(Number(petal.dataset.index));
      fillFlowerUI(Number(petal.dataset.index));
    }
  });
  root.addEventListener('pointerout', event => {
    const flower = event.target.closest?.('.v3-flower');
    if (flower && !flower.contains(event.relatedTarget)) flower.classList.remove('is-hover');
    if (!shown || clock.busy) return;
    if (shown.scene === 'garden' && event.target.closest?.('.v3-hit, .v3-bud-hit') && !event.relatedTarget?.closest?.('.v3-hit, .v3-bud-hit')) setGardenHead(focusIndex());
    if (shown.scene === 'flower' && S.hero && !event.relatedTarget?.closest?.('.v3-petal')) {
      hoverBrush(null);
      fillFlowerUI(S.sel);
    }
  });
  root.addEventListener('wheel', event => {
    if (!shown || event.target.closest?.('.v3-rows')) return;
    event.preventDefault();
    if (clock.busy) return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (shown.scene === 'garden') {
      const direction = gardenWheel(delta * (event.deltaMode === 1 ? 40 : 1), event.timeStamp);
      if (direction) setPan(Math.round(pan) + direction);
      return;
    }
    if (shown.scene !== 'flower' || !S.hero) return;
    wheelSum += delta;
    if (Math.abs(wheelSum) < WHEEL_STEP) return;
    const direction = Math.sign(wheelSum);
    wheelSum = 0;
    step(direction);
  }, { passive: false });
  root.addEventListener('keydown', event => {
    if (!shown || clock.busy || event.altKey || event.ctrlKey || event.metaKey) return;
    if (shown.scene === 'garden' && event.target.closest?.('.v3-hit, .v3-bud-hit')) {
      const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (!move) return;
      event.preventDefault();
      const index = months.findIndex(month => month.key === event.target.closest('[data-month]')?.dataset.month);
      const next = clamp(index + move, 0, months.length - 1);
      rovingMonth(months[next].key);
      if (next <= current) setPan(clamp(pan, current - next - 3, current - next));
      setGardenHead(next);
      const target = months[next].isBud ? bud.hit : flowers.get(months[next].key)?.hit;
      target?.focus({ preventScroll: true });
      return;
    }
    if (shown.scene === 'flower' && (event.key === 'Enter' || event.key === ' ') && event.target.classList?.contains('v3-petal')) {
      event.preventDefault();
      actions.openDay?.(event.target.dataset.day);
    }
  });
  let resizeFrame = 0;
  view.addEventListener('resize', () => {
    view.cancelAnimationFrame(resizeFrame);
    resizeFrame = view.requestAnimationFrame(() => { if (active) layout(); });
  });

  // ─── public ───
  return {
    /** Shows `state` ({ scene, month, day, selected }) with `data` (see scenes.js). */
    show(state, next) {
      data = next;
      if (!active) {
        active = true;
        root.hidden = false;
        paint = readPaint($('.v3-swatches'), view);
      }
      buildGarden();
      layout();
      $('.v3-write span').textContent = data.todayLine;
      $('.v3-map-name').textContent = data.mapName;
      $('.v3-sub').textContent = titleLine(data.garden);
      if (S.hero && shown?.scene === 'flower' && !clock.busy) fillFlowerUI(S.sel);
      if (shown?.scene === 'garden' && !clock.busy) { headShown = ''; setGardenHead(focusIndex()); }
      wanted = { ...state };
      const entrance = !shown && !entered && state.scene === 'garden' && clock.tempo !== REDUCED_TEMPO;
      // the sign-in gerbera (if one was just sent) is taken by the first scene, flown or not
      const from = !shown && !entered ? takeFlight({ fly: entrance }) : null;
      entered = true;
      if (entrance) {
        placeDirectly(state);
        shown = { scene: 'garden', month: state.month };
        showUI('garden', false);
        enterGarden(from);
        return;
      }
      run();
    },
    /** Hides the stage (the chart and the other screens). */
    hide() {
      if (!active) return;
      active = false;
      root.hidden = true;
      setBand('off');
      shown = null;
    },
    /** After a save: repaint the petals, the landed petal and say "Saved". */
    saved(next) {
      data = next;
      buildGarden();
      const flower = S.hero;
      if (flower) {
        paintGerbera(flower, data.monthOf(flower.month.key), data.entries);
        if (clone) { clone.state = flower.petals[S.sel].state; redrawFx(); }
        $('.v3-pcontent').classList.toggle('is-dark', flower.petals[S.sel]?.state === 'bleed');
      }
      const label = $('.v3-saved');
      label.textContent = `${t('Saved')} ${new Intl.DateTimeFormat(getLocale(), { hour: 'numeric', minute: '2-digit' }).format(new Date())}`;
      label.classList.add('is-on');
      view.clearTimeout(label.timer);
      label.timer = view.setTimeout(() => label.classList.remove('is-on'), 2600 * clock.tempo);
    },
    /** Keyboard actions of the flower scene (shell/keymap.js). */
    handle(action) {
      if (!shown || clock.busy) { motion.boost(); return; }
      if (shown.scene === 'flower' && S.hero) {
        if (action.action === 'open') actions.openDay?.(S.hero.month.days[S.sel].key);
        else if (action.action === 'month') actions.stepMonth?.(action.delta, 'same');
        else if (action.action === 'day') {
          if (action.edge) select(action.edge === 'first' ? 0 : S.hero.count - 1);
          else step(action.delta);
        }
      }
    },
    get selectedKey() { return S.hero ? S.hero.month.days[S.sel]?.key ?? null : null; },
    get busy() { return clock.busy; },
    get scene() { return shown?.scene ?? null; },
    /** Static words in the reader's language (on start and on a language change). */
    label() {
      $('.v3-w-garden').textContent = t('Garden');
      $('[data-v3="open-month"]').textContent = `${t('Open the flower')} ›`;
      $('.v3-write b').textContent = t('Write today');
      $('.v3-fback .v3-back').textContent = `← ${t('Garden')}`;
      $('.v3-dback .v3-back').textContent = `← ${t('Back to the flower')}`;
      $('.v3-ddone').textContent = `${t('Back to the flower')} ›`;
      $('.v3-fopen').textContent = `${t('Open the petal')} ›`;
      $('.v3-legend').innerHTML = LEGEND.map(([state, key]) => {
        const [text, context] = key.split('|');
        return `<span><i class="v3-key is-${state}"></i>${escapeHtml(t(text, context))}</span>`;
      }).join('');
      layers.flowers.setAttribute('aria-label', t('Months of the map'));
      if (data) { headShown = ''; setGardenHead(focusIndex()); }
    },
  };
}
