/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Saved state on this device (localStorage): tester history, theme and sound
// choices. The stored shape is versioned, and older shapes are migrated on read.

export const STORE_KEY = "patternsmith.state";
export const STATE_VERSION = 1;
export const HISTORY_LIMIT = 25;

/**
 * @typedef {object} HistoryEntry
 * @property {string} id
 * @property {string} pattern
 * @property {string} flags
 * @property {string} text the sample text the pattern was tested on
 * @property {number} at time of the test, in milliseconds since the epoch
 */
/**
 * @typedef {object} State
 * @property {number} version
 * @property {"light" | "dark" | null} theme null means follow the system setting
 * @property {boolean} sound
 * @property {HistoryEntry[]} history newest first
 */
/** @typedef {Pick<Storage, "getItem" | "setItem">} KeyValue */

/** @returns {State} */
export function defaultState() {
  return { version: STATE_VERSION, theme: null, sound: false, history: [] };
}

/**
 * Turns whatever was stored (any version, or junk) into a valid current state.
 * Version 0 stored history as { regex, flags, sample, time }; that is read too.
 * @param {unknown} raw the parsed JSON, or null when nothing was stored
 * @returns {State}
 */
export function migrateState(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaultState();
  const r = /** @type {Record<string, unknown>} */ (raw);
  const theme = r.theme === "light" || r.theme === "dark" ? r.theme : null;
  const sound = r.sound === true;
  /** @type {HistoryEntry[]} */
  const history = [];
  if (Array.isArray(r.history)) {
    for (const item of r.history) {
      const entry = normalizeEntry(item);
      if (entry && !history.some((h) => h.pattern === entry.pattern && h.flags === entry.flags && h.text === entry.text)) {
        history.push(entry);
      }
      if (history.length >= HISTORY_LIMIT) break;
    }
  }
  return { version: STATE_VERSION, theme, sound, history };
}

/**
 * @param {unknown} item
 * @returns {HistoryEntry | null}
 */
function normalizeEntry(item) {
  if (!item || typeof item !== "object") return null;
  const e = /** @type {Record<string, unknown>} */ (item);
  // Version 0 names: regex (pattern), sample (text), time (at).
  const pattern = typeof e.pattern === "string" ? e.pattern : typeof e.regex === "string" ? e.regex : null;
  if (pattern === null || pattern === "") return null;
  const text = typeof e.text === "string" ? e.text : typeof e.sample === "string" ? e.sample : "";
  const flags = typeof e.flags === "string" && /^[gimsu]*$/.test(e.flags) ? e.flags : "";
  const at = typeof e.at === "number" ? e.at : typeof e.time === "number" ? e.time : 0;
  return { id: `${at}:${flags}:${pattern}`, pattern, flags, text, at };
}

/**
 * Reads the stored state. A broken or missing value gives the default state.
 * @param {KeyValue | null} storage
 * @returns {State}
 */
export function loadState(storage) {
  if (!storage) return defaultState();
  try {
    const stored = storage.getItem(STORE_KEY);
    return migrateState(stored === null ? null : JSON.parse(stored));
  } catch {
    return defaultState();
  }
}

/**
 * Writes the state. Returns false when the browser refuses to store it (for
 * example in private browsing with storage full); the app keeps working.
 * @param {KeyValue | null} storage
 * @param {State} state
 * @returns {boolean}
 */
export function saveState(storage, state) {
  if (!storage) return false;
  try {
    storage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds a test to the front of the history. The same pattern, flags and text
 * move to the front instead of being repeated.
 * @param {State} state
 * @param {{ pattern: string, flags: string, text: string, at: number }} test
 * @returns {State}
 */
export function addHistory(state, test) {
  if (test.pattern === "") return state;
  const entry = { id: `${test.at}:${test.flags}:${test.pattern}`, ...test };
  const rest = state.history.filter((h) => !(h.pattern === test.pattern && h.flags === test.flags && h.text === test.text));
  return { ...state, history: [entry, ...rest].slice(0, HISTORY_LIMIT) };
}
