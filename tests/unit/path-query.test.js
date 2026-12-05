/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { parseJson } from "../../src/json/parser.js";
import { evaluatePath, formatPath, parsePathQuery } from "../../src/json/path-query.js";
import { ancestorIds, visibleRows } from "../../src/json/tree.js";

const DOC = {
  orderId: "A-1042",
  items: [
    { name: "Pen", qty: 2 },
    { name: "Pad", qty: 1, "tags-list": ["paper"] },
  ],
  "first name": "Ada",
  users: { "x y": { active: true } },
};

/** @param {string} query */
function parsed(query) {
  const r = parsePathQuery(query);
  assert.equal(r.ok, true, r.ok ? "" : `${query}: ${r.message}`);
  if (!r.ok) throw new Error("unreachable");
  return r.segments;
}

/** @param {string} query */
function failure(query) {
  const r = parsePathQuery(query);
  assert.equal(r.ok, false, `expected ${query} to fail`);
  if (r.ok) throw new Error("unreachable");
  return r;
}

test("the grammar: bare names, dots, indexes and quoted names", () => {
  assert.deepEqual(parsed("items[0].name"), ["items", 0, "name"]);
  assert.deepEqual(parsed("$.items[1].qty"), ["items", 1, "qty"]);
  assert.deepEqual(parsed('$.users["x y"].active'), ["users", "x y", "active"]);
  assert.deepEqual(parsed('["first name"]'), ["first name"]);
  assert.deepEqual(parsed("[2]"), [2]);
  assert.deepEqual(parsed("$"), []);
  assert.deepEqual(parsed(""), []);
  assert.deepEqual(parsed("$[0]"), [0]);
});

test("quoted names can hold escapes, dots and brackets", () => {
  assert.deepEqual(parsed('["a.b[c]"]'), ["a.b[c]"]);
  assert.deepEqual(parsed('["say \\"hi\\""]'), ['say "hi"']);
});

test("indexes must be plain decimal numbers without leading zeros", () => {
  assert.deepEqual(parsed("[0]"), [0]);
  assert.deepEqual(parsed("[10]"), [10]);
  failure("[01]");
  failure("[-1]");
  failure("[1.5]");
});

test("errors give the character position", () => {
  assert.equal(failure("items[0").index, 7);
  assert.match(failure("items[0").message, /Expected "\]"/);
  assert.equal(failure("a..b").index, 2);
  assert.match(failure("a..b").message, /after the dot/);
  assert.equal(failure("a b").index, 1);
  assert.equal(failure("$x").index, 1);
  assert.equal(failure("[]").index, 1);
  assert.match(failure('["open').message, /not closed/);
  assert.equal(failure("0").index, 0);
});

test("a bare name can only start the query", () => {
  failure("items.name[x]");
});

test("evaluation finds values by path", () => {
  const r = evaluatePath(DOC, parsed("items[0].name"));
  assert.deepEqual(r, { found: true, value: "Pen", path: "items[0].name" });
  assert.deepEqual(evaluatePath(DOC, parsed("")).found && evaluatePath(DOC, parsed("")).path, "");
  const quoted = evaluatePath(DOC, parsed('["first name"]'));
  assert.equal(quoted.found && quoted.value, "Ada");
  const deep = evaluatePath(DOC, parsed('items[1]["tags-list"][0]'));
  assert.equal(deep.found && deep.value, "paper");
});

test("evaluation reports missing keys and indexes in plain words", () => {
  const missingKey = evaluatePath(DOC, parsed("items[0].price"));
  assert.equal(missingKey.found, false);
  assert.equal(!missingKey.found && missingKey.message, 'items[0] has no key "price".');
  const missingIndex = evaluatePath(DOC, parsed("items[5]"));
  assert.equal(!missingIndex.found && missingIndex.message, "items has 2 items, so [5] does not exist.");
  const notArray = evaluatePath(DOC, parsed("orderId[0]"));
  assert.equal(!notArray.found && notArray.message, "orderId is not an array, so [0] does not exist.");
  const notObject = evaluatePath(DOC, parsed("orderId.x"));
  assert.equal(!notObject.found && notObject.message, 'orderId is not an object, so it has no key "x".');
  const top = evaluatePath(DOC, parsed("nope"));
  assert.equal(!top.found && top.message, 'the top level has no key "nope".');
});

test("evaluation does not read inherited properties", () => {
  const r = evaluatePath({}, parsed("toString"));
  assert.equal(r.found, false);
});

test("formatPath writes the canonical form, which parses back to the same segments", () => {
  const segments = ["items", 0, "tags-list", "first name", "a.b"];
  const text = formatPath(segments);
  assert.equal(text, 'items[0]["tags-list"]["first name"]["a.b"]');
  // The canonical form is not a bare-name path, so compare the parts that can round-trip.
  assert.deepEqual(parsed(formatPath(["items", 0, "name"])), ["items", 0, "name"]);
  assert.equal(formatPath([]), "");
  assert.equal(formatPath([0, "x"]), "[0].x");
});

test("a parsed document agrees with the path evaluator on a real parse", () => {
  const r = parseJson(JSON.stringify(DOC));
  assert.ok(r.ok);
  if (!r.ok) return;
  const found = evaluatePath(r.value, parsed("users[\"x y\"].active"));
  assert.equal(found.found && found.value, true);
});

test("visible rows skip the children of collapsed containers", () => {
  const r = parseJson('{"a":{"b":1},"c":[2]}');
  assert.ok(r.ok);
  if (!r.ok) return;
  const all = visibleRows(r.root, new Set());
  assert.deepEqual(all.map((row) => row.id), ["", "a", "a.b", "c", "c[0]"]);
  const collapsed = visibleRows(r.root, new Set(["a"]));
  assert.deepEqual(collapsed.map((row) => row.id), ["", "a", "c", "c[0]"]);
  assert.equal(collapsed[1].expanded, false);
  assert.equal(collapsed[1].depth, 1);
});

test("ancestorIds lists every container above a path", () => {
  assert.deepEqual(ancestorIds(["items", 1, "name"]), ["", "items", "items[1]"]);
  assert.deepEqual(ancestorIds([]), []);
});
