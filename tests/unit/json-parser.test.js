/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { parseJson, serialize } from "../../src/json/parser.js";

/** @param {string} text */
function errorOf(text) {
  const r = parseJson(text);
  assert.equal(r.ok, false, `expected an error for ${JSON.stringify(text)}`);
  if (r.ok) throw new Error("unreachable");
  return r.error;
}

test("valid documents give the same value as JSON.parse", () => {
  const samples = [
    "0",
    "-12.5e3",
    '"text with \\"quotes\\" and \\u00e9 and \\n"',
    "true",
    "null",
    "[]",
    "{}",
    '{"a":[1,2,{"b":null}],"c":"d"}',
    '  \n\t{ "spaced" : [ true , false ] }  \r\n',
    '{"emoji":"\\ud83d\\ude00"}',
  ];
  for (const s of samples) {
    const r = parseJson(s);
    assert.equal(r.ok, true, s);
    if (r.ok) assert.deepEqual(r.value, JSON.parse(s), s);
  }
});

test("every value has a kind, a position and a key", () => {
  const r = parseJson('{"items":[10,"x"]}');
  assert.ok(r.ok);
  if (!r.ok) return;
  const items = r.root.children[0];
  assert.equal(items.key, "items");
  assert.equal(items.keyRaw, '"items"');
  assert.equal(items.kind, "array");
  assert.equal(items.children[1].key, 1);
  assert.equal(items.children[0].raw, "10");
  assert.equal(items.children[0].start, 10);
  assert.equal(items.children[1].kind, "string");
});

test("the empty input is reported at the start", () => {
  const e = errorOf("   ");
  assert.equal(e.line, 1);
  assert.equal(e.column, 1);
  assert.match(e.message, /empty/);
});

test("a trailing comma points at the closing bracket", () => {
  const e = errorOf('{"a": 1,}');
  assert.equal(e.line, 1);
  assert.equal(e.column, 9);
  assert.match(e.message, /property name/);
});

test("a trailing comma in an array points at the bracket", () => {
  const e = errorOf("[1, 2,]");
  assert.equal(e.line, 1);
  assert.equal(e.column, 7);
});

test("an unquoted key is found on the right line and column", () => {
  const text = '{\n  "name": "x",\n  age: 3\n}';
  const e = errorOf(text);
  assert.equal(e.line, 3);
  assert.equal(e.column, 3);
  assert.equal(e.lineText, "  age: 3");
  assert.match(e.message, /property name in double quotes/);
});

test("a missing comma between values is reported where the comma should be", () => {
  const e = errorOf('{"a": 1 "b": 2}');
  assert.equal(e.line, 1);
  assert.equal(e.column, 9);
  assert.match(e.message, /Expected ',' or '}'/);
});

test("a string that is never closed is reported at its opening quote", () => {
  const e = errorOf('{"a": "open');
  assert.equal(e.column, 7);
  assert.match(e.message, /never closed/);
});

test("a raw line break inside a string is reported", () => {
  const e = errorOf('["one\ntwo"]');
  assert.equal(e.line, 1);
  assert.equal(e.column, 6);
  assert.match(e.message, /line break/);
});

test("a bad escape is reported at the backslash", () => {
  const e = errorOf('"\\q"');
  assert.equal(e.column, 2);
  assert.match(e.message, /Invalid escape/);
});

test("a number with a leading zero, a bare minus and a lone decimal point are reported", () => {
  assert.match(errorOf("012").message, /leading zero/);
  assert.match(errorOf("-x").message, /minus sign/);
  assert.match(errorOf("1.").message, /decimal point/);
  assert.match(errorOf("1e").message, /exponent/);
});

test("words that are not JSON values are reported", () => {
  const e = errorOf("{\"ok\": True}");
  assert.equal(e.column, 8);
  assert.match(e.message, /Unexpected "T"/);
});

test("text after a complete value is reported", () => {
  const e = errorOf("{} {}");
  assert.equal(e.column, 4);
  assert.match(e.message, /after the end/);
});

test("a multi-line document gives the line and the column within it", () => {
  const e = errorOf('{\r\n  "a": [\r\n    1 2\r\n  ]\r\n}');
  assert.equal(e.line, 3);
  assert.equal(e.column, 7);
  assert.equal(e.lineText, "    1 2");
});

test("unterminated structures are reported at the end of the input", () => {
  const e = errorOf('{"a": [1, 2');
  assert.equal(e.line, 1);
  assert.equal(e.column, 12);
  assert.match(e.message, /ends too early|Expected/);
});

test("very deep nesting is refused instead of crashing", () => {
  const e = errorOf("[".repeat(600) + "]".repeat(600));
  assert.match(e.message, /nested more than/);
});

test("serialize keeps number spelling and key spelling", () => {
  const r = parseJson('{ "big": 1.50, "e": 2E3, "k": "v\\u00e9" }');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(serialize(r.root, null), '{"big":1.50,"e":2E3,"k":"v\\u00e9"}');
  assert.equal(serialize(r.root, 2), '{\n  "big": 1.50,\n  "e": 2E3,\n  "k": "v\\u00e9"\n}');
});

test("serialize writes empty containers compactly and nests with indentation", () => {
  const r = parseJson('{"a":{},"b":[[]],"c":[1]}');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(serialize(r.root, 2), '{\n  "a": {},\n  "b": [\n    []\n  ],\n  "c": [\n    1\n  ]\n}');
  assert.equal(serialize(r.root, null), '{"a":{},"b":[[]],"c":[1]}');
});

test("formatting then parsing again gives the same value", () => {
  const source = '{"x":[1,{"y":"z"}],"n":null,"t":true}';
  const r = parseJson(source);
  assert.ok(r.ok);
  if (!r.ok) return;
  const again = parseJson(serialize(r.root, 4));
  assert.ok(again.ok);
  if (again.ok) assert.deepEqual(again.value, JSON.parse(source));
});
