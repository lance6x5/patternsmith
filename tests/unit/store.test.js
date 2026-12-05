/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { addHistory, defaultState, HISTORY_LIMIT, loadState, migrateState, saveState, STORE_KEY } from "../../src/store.js";

/** An in-memory Storage stand-in. */
function memoryStorage() {
  /** @type {Map<string, string>} */
  const map = new Map();
  return {
    getItem: (/** @type {string} */ k) => (map.has(k) ? /** @type {string} */ (map.get(k)) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => {
      map.set(k, String(v));
    },
    raw: map,
  };
}

test("nothing stored gives the default state", () => {
  assert.deepEqual(loadState(memoryStorage()), defaultState());
  assert.deepEqual(loadState(null), defaultState());
});

test("broken JSON in storage gives the default state instead of an exception", () => {
  const s = memoryStorage();
  s.setItem(STORE_KEY, "{not json");
  assert.deepEqual(loadState(s), defaultState());
});

test("junk shapes are ignored field by field", () => {
  const state = migrateState({ theme: "purple", sound: "yes", history: "nope" });
  assert.equal(state.theme, null);
  assert.equal(state.sound, false);
  assert.deepEqual(state.history, []);
  assert.deepEqual(migrateState("string"), defaultState());
  assert.deepEqual(migrateState([1, 2]), defaultState());
});

test("version 0 history (regex, sample, time) is migrated to pattern, text and at", () => {
  const state = migrateState({
    history: [{ regex: "\\d+", flags: "g", sample: "a1", time: 1700000000000 }],
  });
  assert.equal(state.version, 1);
  assert.equal(state.history.length, 1);
  assert.deepEqual(
    { pattern: state.history[0].pattern, flags: state.history[0].flags, text: state.history[0].text, at: state.history[0].at },
    { pattern: "\\d+", flags: "g", text: "a1", at: 1700000000000 },
  );
});

test("migrated entries with unknown flags or no pattern are dropped or cleaned", () => {
  const state = migrateState({
    history: [
      { pattern: "", flags: "g" },
      { pattern: "ok", flags: "gz", text: "t", at: 5 },
      "string item",
    ],
  });
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].flags, "");
});

test("duplicate history entries are merged while migrating, and the list is capped", () => {
  const many = Array.from({ length: HISTORY_LIMIT + 10 }, (_, i) => ({ pattern: `p${i}`, flags: "", text: "t", at: i }));
  const state = migrateState({ history: [...many, many[0]] });
  assert.equal(state.history.length, HISTORY_LIMIT);
});

test("saving and loading round-trips the state", () => {
  const s = memoryStorage();
  const state = addHistory({ ...defaultState(), theme: "dark", sound: true }, { pattern: "a+", flags: "g", text: "aa", at: 1 });
  assert.equal(saveState(s, state), true);
  assert.deepEqual(loadState(s), state);
});

test("a storage that refuses writes reports false and does not throw", () => {
  const refusing = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota exceeded");
    },
  };
  assert.equal(saveState(refusing, defaultState()), false);
  assert.equal(saveState(null, defaultState()), false);
});

test("adding a test puts it first and moves an identical test up instead of repeating it", () => {
  let state = defaultState();
  state = addHistory(state, { pattern: "a", flags: "g", text: "x", at: 1 });
  state = addHistory(state, { pattern: "b", flags: "g", text: "x", at: 2 });
  state = addHistory(state, { pattern: "a", flags: "g", text: "x", at: 3 });
  assert.deepEqual(state.history.map((h) => h.pattern), ["a", "b"]);
  assert.equal(state.history[0].at, 3);
});

test("the same pattern with other text or flags is a separate entry", () => {
  let state = defaultState();
  state = addHistory(state, { pattern: "a", flags: "g", text: "x", at: 1 });
  state = addHistory(state, { pattern: "a", flags: "gi", text: "x", at: 2 });
  state = addHistory(state, { pattern: "a", flags: "g", text: "y", at: 3 });
  assert.equal(state.history.length, 3);
});

test("history keeps only the newest entries", () => {
  let state = defaultState();
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
    state = addHistory(state, { pattern: `p${i}`, flags: "", text: "t", at: i });
  }
  assert.equal(state.history.length, HISTORY_LIMIT);
  assert.equal(state.history[0].pattern, `p${HISTORY_LIMIT + 4}`);
});

test("an empty pattern is never saved", () => {
  const state = addHistory(defaultState(), { pattern: "", flags: "", text: "x", at: 1 });
  assert.equal(state.history.length, 0);
});
