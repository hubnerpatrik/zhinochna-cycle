import test from "node:test";
import assert from "node:assert/strict";
import { metaphorCaps } from "../garden/spring/atl.js";

test("metaphor caps keep each word's first letter and lower the rest", () => {
  assert.equal(metaphorCaps("GARDEN"), "Garden");
  assert.equal(metaphorCaps("ÚTERÝ ŽLUŤOUČKÝ"), "Úterý Žluťoučký");
  assert.equal(metaphorCaps("ПРОФІЛЬ"), "Профіль");
});

test("metaphor caps leave digits, spacing and an empty word alone", () => {
  assert.equal(metaphorCaps("CYCLE 3  DAY"), "Cycle 3  Day");
  assert.equal(metaphorCaps(""), "");
});
