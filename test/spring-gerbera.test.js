import test from "node:test";
import assert from "node:assert/strict";
import { budPetalPath, baseHatch, dropPath, starPath, petalNudge, shadowOffset, petalPaint } from "../garden/spring/gerbera.js";
import { rng, blotPath } from "../garden/spring/atl.js";

test("bud petal path starts and ends at the hub radius and closes", () => {
  const d = budPetalPath(0, 58, 18);
  assert.ok(d.startsWith("M 0 -18 C 8.5 -30,"));
  assert.ok(d.endsWith("0 -18 Z"));
});

test("base hatch has two rows of two strokes", () => {
  assert.equal(baseHatch(5, 18).split("M").length - 1, 4);
});

test("drop and star outlines are centred on y", () => {
  assert.ok(dropPath(-80).startsWith("M 0 -83.6 "));
  assert.equal(starPath(-50, 4).split(" ").slice(0, 3).join(" "), "M 0 -54");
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
  assert.equal(petalPaint({ hasRecord: true }, base).fill, "url(#rec-u)");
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

test("blot paths are stable per seed with nine drops", () => {
  const one = blotPath(3);
  assert.deepEqual(one, blotPath(3));
  assert.equal(one.drops.length, 9);
  assert.ok(one.body.startsWith("M ") && one.body.endsWith(" Z"));
});
