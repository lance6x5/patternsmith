/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { describeClass, NOT_EXPLAINED, tokenize } from "../../src/regex/tokenizer.js";

/** @param {string} pattern */
const typesOf = (pattern) => tokenize(pattern).tokens.map((t) => t.type);

test("a plain word is one literal per character", () => {
  assert.deepEqual(typesOf("abc"), ["literal", "literal", "literal"]);
  assert.equal(tokenize("abc").error, null);
});

test("groups: capturing, non-capturing, named and lookarounds", () => {
  const { tokens, groupNames } = tokenize("(a)(?:b)(?<n>c)(?=d)(?!e)(?<=f)(?<!g)");
  const opens = tokens.filter((t) => t.type === "group-open");
  assert.equal(opens.length, 7);
  assert.deepEqual(groupNames, [null, "n"]);
  assert.match(opens[0].note, /Capturing group 1/);
  assert.match(opens[1].note, /Non-capturing/);
  assert.match(opens[2].note, /Named capturing group "n" \(group 2\)/);
  assert.match(opens[3].note, /Positive lookahead/);
  assert.match(opens[4].note, /Negative lookahead/);
  assert.match(opens[5].note, /Positive lookbehind/);
  assert.match(opens[6].note, /Negative lookbehind/);
});

test("quantifiers: star, plus, question, counted, and lazy", () => {
  const q = tokenize("a*b+c?d{2}e{1,}f{1,3}?").tokens.filter((t) => t.type === "quantifier");
  assert.deepEqual(q.map((t) => t.text), ["*", "+", "?", "{2}", "{1,}", "{1,3}?"]);
  assert.match(q[0].note, /0 or more/);
  assert.match(q[1].note, /1 or more/);
  assert.match(q[3].note, /exactly 2 times/);
  assert.match(q[4].note, /1 or more times/);
  assert.match(q[5].note, /between 1 and 3 times/);
  assert.match(q[5].note, /Lazy/);
});

test("a brace that is not a count is a literal", () => {
  assert.deepEqual(typesOf("a{x}"), ["literal", "literal", "literal", "literal"]);
});

test("anchors, alternation, dot and classes", () => {
  assert.deepEqual(typesOf("^a|b$"), ["anchor", "literal", "alternation", "literal", "anchor"]);
  assert.deepEqual(typesOf("."), ["charclass"]);
  assert.deepEqual(typesOf("[a-z]"), ["class"]);
  assert.deepEqual(typesOf("\\d\\b\\B"), ["charclass", "anchor", "anchor"]);
});

test("back-references by number and by name", () => {
  const { tokens } = tokenize("(a)\\1\\k<x>");
  assert.equal(tokens[3].type, "backreference");
  assert.match(tokens[3].note, /capture group 1/);
  assert.equal(tokens[4].type, "backreference");
  assert.match(tokens[4].note, /named "x"/);
});

test("Unicode property escapes", () => {
  const [t] = tokenize("\\p{Lu}").tokens;
  assert.equal(t.type, "property");
  assert.match(t.note, /Lu/);
  assert.match(tokenize("\\P{L}").tokens[0].note, /without/);
});

test("depth counts enclosing groups", () => {
  const depths = tokenize("a(b(c))d").tokens.map((t) => t.depth);
  assert.deepEqual(depths, [0, 0, 1, 1, 2, 1, 0, 0]);
});

test("unmatched closing parenthesis, unclosed group and nothing to repeat are reported", () => {
  assert.match(tokenize("a)").error?.message ?? "", /no matching/);
  assert.match(tokenize("(a").error?.message ?? "", /never closed/);
  assert.match(tokenize("*a").error?.message ?? "", /Nothing to repeat/);
  assert.match(tokenize("a**").error?.message ?? "", /Nothing to repeat/);
  assert.equal(tokenize("(a)").error, null);
});

test("an unclosed class runs to the end and is reported", () => {
  const r = tokenize("[abc");
  assert.equal(r.tokens[0].type, "class");
  assert.match(r.error?.message ?? "", /never closed/);
});

test("escaped punctuation is a literal and hex and unicode escapes are explained", () => {
  assert.equal(tokenize("\\.").tokens[0].type, "literal");
  assert.match(tokenize("\\x41").tokens[0].note, /hex code 41/);
  assert.match(tokenize("\\u00e9").tokens[0].note, /Unicode code 00e9/);
});

test("syntax outside the covered set is marked as not explained", () => {
  const t = tokenize("(?i)a").tokens[0];
  assert.equal(t.type, "unknown");
  assert.equal(t.note, NOT_EXPLAINED);
  assert.match(tokenize("\\q").tokens[0].note, /Not explained/);
});

test("astral characters are one token", () => {
  const { tokens } = tokenize("😀");
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].text, "😀");
});

test("capture group names follow the group numbers", () => {
  assert.deepEqual(tokenize("(?<a>x)(y)(?<b>z)").groupNames, ["a", null, "b"]);
});

test("a representative set of real-world patterns tokenizes without errors", () => {
  const patterns = [
    "^[\\w.+-]+@[\\w-]+\\.[\\w.]+$",
    "(?<h>\\d{2}):(?<m>\\d{2})",
    "https?://[^\\s/$.?#].[^\\s]*",
    "\\b(\\w+)\\s+\\1\\b",
    "(?<=\\$)\\d+(?:\\.\\d\\d)?",
    "#([0-9a-f]{3}){1,2}\\b",
    "\\p{Emoji_Presentation}",
  ];
  for (const p of patterns) {
    const r = tokenize(p);
    assert.equal(r.error, null, `${p}: ${r.error?.message}`);
    assert.ok(r.tokens.every((t) => t.note.length > 0), `${p} has a token without a note`);
    assert.equal(r.tokens.map((t) => t.text).join(""), p, `${p} tokens do not cover the pattern`);
  }
});

test("describeClass explains ranges, escapes and negation", () => {
  assert.equal(describeClass("a-z0-9"), 'Matches one character from: "a" to "z", "0" to "9".');
  assert.equal(describeClass("^abc"), 'Matches one character that is not "a", "b", "c".');
  assert.match(describeClass("\\d_"), /a digit, "_"/);
  assert.match(describeClass(""), /nothing/);
  assert.match(describeClass("^"), /any one character/);
});
