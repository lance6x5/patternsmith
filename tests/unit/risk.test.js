/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { findCatastrophicRisk, isRepeating } from "../../src/regex/risk.js";

test("nested repeats are flagged", () => {
  for (const p of ["(a+)+b", "(\\w+\\s?)*$", "((ab)+c)*", "(a*)*", "(x{2,})+", "(?:a|b+)+"]) {
    assert.ok(findCatastrophicRisk(p), `expected a risk in ${p}`);
  }
});

test("the risk points at the group", () => {
  const r = findCatastrophicRisk("xx(a+)+");
  assert.equal(r?.start, 2);
  assert.equal(r?.end, 7);
  assert.match(r?.message ?? "", /position 3/);
});

test("ordinary patterns are not flagged", () => {
  for (const p of ["a+b+c*", "(ab)+", "(a|b)+", "(?:x+)?", "(a+)(b)+", "\\d{3}-\\d{4}", "(a){3}", "[a-z]+@[a-z]+"]) {
    assert.equal(findCatastrophicRisk(p), null, `unexpected risk in ${p}`);
  }
});

test("isRepeating covers unbounded and multi-count repeats", () => {
  assert.equal(isRepeating("*"), true);
  assert.equal(isRepeating("+"), true);
  assert.equal(isRepeating("?"), false);
  assert.equal(isRepeating("{3}"), true);
  assert.equal(isRepeating("{1}"), false);
  assert.equal(isRepeating("{1,}"), true);
  assert.equal(isRepeating("{1,1}"), false);
});
