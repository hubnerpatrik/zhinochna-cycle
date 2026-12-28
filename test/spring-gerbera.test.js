import test from "node:test";
import assert from "node:assert/strict";
import { budPetalPath, baseHatch, dropPath, markShape, petalMarks, MARK_SLOTS, petalNudge, shadowOffset, petalPaint, petalContentKey, petalPose, screenStroke } from "../garden/spring/gerbera.js";
import { rng, blotPath, roughBlot } from "../garden/spring/atl.js";

test("bud petal path starts and ends at the hub radius and closes", () => {
  const d = budPetalPath(0, 58, 18);
  assert.ok(d.startsWith("M 0 -18 C 8.5 -30,"));
  assert.ok(d.endsWith("0 -18 Z"));
});

test("base hatch has two rows of two strokes", () => {
  assert.equal(baseHatch(5, 18).split("M").length - 1, 4);
});

test("drop and legend mark outlines are centred on y", () => {
  assert.ok(dropPath(-80).startsWith("M 0 -83.6 "));
  for (const kind of ["factor", "sex", "symptoms"]) assert.ok(markShape(kind, -50, 4).startsWith("M 0 -5"), kind);
});

test("a petal carries only the classic legend marks, each in its own slot", () => {
  assert.deepEqual(petalMarks({ hasFactors: true, sex: true, hasNote: true, temp: 36.5, isPeak: true, hasMucus: true }), ["factor", "sex", "symptoms"]);
  assert.deepEqual(petalMarks({ temp: 36.5, isPeak: true, hasCervix: true }), [], "temperature, peak and cervix are not drawn on petals");
  const slots = Object.values(MARK_SLOTS);
  assert.equal(new Set(slots).size, slots.length, "the shape's place tells the mark too, not only its colour");
});

test("neighbours of the peeled petal give way", () => {
  assert.equal(petalNudge(3, -1), 0);
  assert.equal(petalNudge(3, 3), 0);
  assert.equal(petalNudge(2, 3), 2.2);
  assert.equal(petalNudge(4, 3), -2.2);
  assert.equal(petalNudge(1, 3), 0.9);
  assert.equal(petalNudge(6, 3), 0);
});

test("shadow offset at angle 0 is the raw shadow vector", () => {
  const { sx, sy } = shadowOffset(0);
  assert.equal(sx, 2.2);
  assert.equal(sy, 2.8);
});

test("petal paint: future petals are dashed and unfilled, spotting is dotted", () => {
  const base = { i: 0, count: 10, isActive: false, bud: false, marks: true, uid: "u" };
  const future = petalPaint({ isFuture: true }, base);
  assert.equal(future.fill, "none");
  assert.equal(future.dash, "3.2 2.6");
  const spot = petalPaint({ bleeding: "spotting" }, base);
  assert.equal(spot.dash, "0.1 3");
  assert.equal(spot.linecap, "round");
  const recorded = petalPaint({ hasRecord: true }, base);
  assert.equal(recorded.fill, "#fffdf8", "a recorded petal takes no month tint");
  assert.ok(recorded.strokeOpacity > petalPaint({}, base).strokeOpacity, "its solid outline sets it apart from an empty day");
});

test("prototype rng is deterministic and in [0, 1)", () => {
  const a = rng(5);
  const b = rng(5);
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test("blot paths are stable per seed with nine drops and a flung spray", () => {
  const one = blotPath(3);
  assert.deepEqual(one, blotPath(3));
  assert.equal(one.drops.length, 9 + 16);
  // the spray has its own generator: the body and the first nine drops keep their shapes
  assert.notDeepEqual(one.drops.slice(9), blotPath(4).drops.slice(9));
  assert.ok(one.body.startsWith("M ") && one.body.endsWith(" Z"));
});

test("petal content key changes only with what the petal draws", () => {
  const p = { dateKey: "2026-12-03", bleeding: "", hasRecord: true, hasFactors: true, sex: false, hasNote: false, isFertile: false, isFuture: false, isToday: false };
  const ctx = { count: 31, bud: false, marks: true, w: 5, L: 60, r0: 18, detail: true, uid: "u" };
  const key = (q, isActive, angle, c = ctx) => petalContentKey(q, { ...c, i: 2, isActive, angle });
  assert.equal(key(p, false, 10), key({ ...p }, false, 10));
  assert.equal(key(p, false, 10), key(p, false, 40), "an inactive petal ignores its angle");
  assert.notEqual(key(p, true, 10), key(p, true, 40), "the active petal's shadow follows its angle");
  assert.notEqual(key(p, false, 10), key(p, true, 10));
  assert.notEqual(key(p, false, 10), key({ ...p, hasFactors: false }, false, 10));
  assert.notEqual(key(p, false, 10), key({ ...p, sex: true }, false, 10));
  assert.notEqual(key(p, false, 10), key({ ...p, hasNote: true }, false, 10));
  assert.notEqual(key(p, false, 10), key({ ...p, isToday: true }, false, 10));
  assert.notEqual(key(p, false, 10), key(p, false, 10, { ...ctx, L: 70 }));
});

test("rough blot bakes the torn edge into the path, close to the plain outline", () => {
  const plain = blotPath(3);
  const rough = roughBlot(3);
  assert.deepEqual(rough, roughBlot(3), "deterministic per seed");
  assert.notEqual(rough.body, plain.body);
  assert.ok(rough.body.startsWith("M ") && rough.body.endsWith(" Z"));
  assert.equal(rough.drops.length, plain.drops.length);
  const nums = d => d.match(/-?\d+(\.\d+)?/g).map(Number);
  // On-curve points: "M x y Q cx cy x y …" for the plain blot, every pair for the polyline.
  const onCurve = d => {
    const n = nums(d);
    if (!d.includes("Q")) return n.reduce((acc, v, i) => (i % 2 ? acc : [...acc, [v, n[i + 1]]]), []);
    const pts = [[n[0], n[1]]];
    for (let i = 2; i + 3 < n.length; i += 4) pts.push([n[i + 2], n[i + 3]]);
    return pts;
  };
  const box = d => {
    const pts = onCurve(d);
    const xs = pts.map(q => q[0]);
    const ys = pts.map(q => q[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  const a = box(plain.body);
  const b = box(rough.body);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(a[i] - b[i]) <= 6, `edge ${i} moved ${a[i]} → ${b[i]}`);
  assert.ok(nums(rough.body).length > nums(plain.body).length * 2, "dense enough for a fibrous edge");
  rough.drops.forEach(d => assert.ok(d.startsWith("M ") && d.endsWith(" Z")));
});

test("petal pose: the peeled petal lifts most, a hovered one only a little", () => {
  assert.deepEqual(petalPose(false, false), { lift: 0, scale: 1 });
  assert.deepEqual(petalPose(true, false), { lift: 9, scale: 1.07 });
  const hover = petalPose(false, true);
  assert.ok(hover.lift > 0 && hover.lift < 9 && hover.scale > 1 && hover.scale < 1.07);
  assert.deepEqual(petalPose(true, true), petalPose(true, false));
});

test("rough blots drag dry-brush streaks out of their sides, inside the view box", () => {
  const one = roughBlot(3);
  assert.deepEqual(one.streaks, roughBlot(3).streaks);
  assert.ok(one.streaks.length >= 6);
  for (const d of one.streaks) {
    const xs = d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= 200, d);
  }
  assert.equal(one.body, roughBlot(3).body);
});

test("hairlines without a known scale stay non-scaling", () => {
  const stroke = screenStroke(null);
  assert.deepEqual(stroke({ stroke: "#000", "stroke-width": 0.6 }), { stroke: "#000", "stroke-width": 0.6, "vector-effect": "non-scaling-stroke" });
});

test("with a known scale hairlines keep their screen width in flower units", () => {
  const stroke = screenStroke(4);
  const out = stroke({ stroke: "#000", "stroke-width": 1.2, "stroke-dasharray": "3.2 2.6" });
  assert.equal(out["vector-effect"], undefined, "no per-repaint non-scaling stroke");
  assert.equal(out["stroke-width"], "0.3");
  assert.equal(out["stroke-dasharray"], "0.8 0.65");
  assert.equal(stroke({ "stroke-width": 1.07 }, 1.07)["stroke-width"], "0.25", "a petal group's own scale is undone");
  assert.equal(stroke({ fill: "#fff" })["stroke-width"], undefined, "fills are left alone");
});
