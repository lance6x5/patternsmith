/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { advanceIndex, checkFlags, extractMatches, replacePreview } from "../../src/regex/matcher.js";

/** @param {any} r */
const ok = (r) => {
  assert.equal(r.ok, true, r.ok === false ? r.message : "");
  return r;
};

test("extracts every match with its position and text", () => {
  const r = ok(extractMatches("\\d+", "g", "a1 b22 c333"));
  assert.deepEqual(r.matches.map((/** @type {any} */ m) => [m.index, m.end, m.text]), [
    [1, 2, "1"],
    [4, 6, "22"],
    [8, 11, "333"],
  ]);
  assert.equal(r.truncated, false);
});

test("the global flag is always used, so a pattern without g still finds every match", () => {
  const r = ok(extractMatches("x", "i", "X x X"));
  assert.equal(r.matches.length, 3);
});

test("empty matches are reported and the search moves past them", () => {
  const r = ok(extractMatches("x*", "", "abc"));
  assert.deepEqual(r.matches.map((/** @type {any} */ m) => m.index), [0, 1, 2, 3]);
  assert.ok(r.matches.every((/** @type {any} */ m) => m.empty));
});

test("word boundaries give empty matches at each edge", () => {
  const r = ok(extractMatches("\\b", "g", "two words"));
  assert.deepEqual(r.matches.map((/** @type {any} */ m) => m.index), [0, 3, 4, 9]);
});

test("with the u flag an empty match steps over a whole surrogate pair", () => {
  const text = "😀a"; // one emoji (two UTF-16 units), then "a"
  const withU = ok(extractMatches("", "gu", text));
  assert.deepEqual(withU.matches.map((/** @type {any} */ m) => m.index), [0, 2, 3]);
  const withoutU = ok(extractMatches("", "g", text));
  assert.deepEqual(withoutU.matches.map((/** @type {any} */ m) => m.index), [0, 1, 2, 3]);
});

test("with the u flag a dot matches a whole emoji", () => {
  const r = ok(extractMatches(".", "gu", "😀"));
  assert.equal(r.matches.length, 1);
  assert.equal(r.matches[0].text, "😀");
  const plain = ok(extractMatches(".", "g", "😀"));
  assert.equal(plain.matches.length, 2);
});

test("unicode property escapes need the u flag and find letters in many scripts", () => {
  const r = ok(extractMatches("\\p{L}+", "gu", "naïve café 東京"));
  assert.deepEqual(r.matches.map((/** @type {any} */ m) => m.text), ["naïve", "café", "東京"]);
});

test("capture groups carry their text, number and position", () => {
  const r = ok(extractMatches("(\\d{4})-(\\d{2})(x)?", "g", "on 2026-12 ok"));
  const [m] = r.matches;
  assert.equal(m.text, "2026-12");
  assert.equal(m.groups.length, 3);
  assert.deepEqual(m.groups.map((/** @type {any} */ g) => g.text), ["2026", "12", ""]);
  assert.equal(m.groups[0].start, 3);
  assert.equal(m.groups[2].participated, false);
  assert.equal(m.groups[2].start, -1);
});

test("named groups are listed by name and in the named map", () => {
  const r = ok(extractMatches("(?<year>\\d{4})-(?<month>\\d{2})", "g", "2026-12"));
  const [m] = r.matches;
  assert.deepEqual(m.named, { year: "2026", month: "12" });
  assert.deepEqual(m.groups.map((/** @type {any} */ g) => g.name), ["year", "month"]);
});

test("unnamed groups are mixed with named ones in numbering order", () => {
  const r = ok(extractMatches("(a)(?<mid>b)(c)", "g", "abc"));
  assert.deepEqual(r.matches[0].groups.map((/** @type {any} */ g) => [g.number, g.name]), [
    [1, null],
    [2, "mid"],
    [3, null],
  ]);
});

test("a capped list says it was truncated", () => {
  const r = ok(extractMatches("a", "g", "aaaaa", 3));
  assert.equal(r.matches.length, 3);
  assert.equal(r.truncated, true);
});

test("an invalid pattern gives the browser's message, not an exception", () => {
  const r = extractMatches("(abc", "g", "abc");
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.message, /Unterminated group/);
});

test("flags are checked: only g i m s u, each once", () => {
  assert.deepEqual(checkFlags("gi"), { ok: true, flags: "gi" });
  assert.equal(checkFlags("x").ok, false);
  const twice = checkFlags("gg");
  assert.equal(twice.ok, false);
  assert.match(twice.ok ? "" : twice.message, /twice/);
});

test("advanceIndex steps one unit, or two for a surrogate pair with u", () => {
  assert.equal(advanceIndex("ab", 0, false), 1);
  assert.equal(advanceIndex("😀", 0, true), 2);
  assert.equal(advanceIndex("😀", 0, false), 1);
});

test("replace expands $1, $& and named groups like the native replace", () => {
  const r = ok(replacePreview("(?<d>\\d)(\\d)", "g", "12 34", "$<d>-$2 [$&]"));
  assert.equal(r.result, "1-2 [12] 3-4 [34]");
  assert.equal(r.count, 2);
});

test("replace with $1 swaps groups", () => {
  const r = ok(replacePreview("(\\w+)@(\\w+)", "g", "ada@navy", "$2 at $1"));
  assert.equal(r.result, "navy at ada");
});

test("without the g flag only the first match is replaced and counted", () => {
  const r = ok(replacePreview("o", "", "foo boo", "0"));
  assert.equal(r.result, "f0o boo");
  assert.equal(r.count, 1);
});

test("replace with an empty match inserts between characters", () => {
  const r = ok(replacePreview("", "g", "abc", "-"));
  assert.equal(r.result, "-a-b-c-");
  assert.equal(r.count, 4);
});
