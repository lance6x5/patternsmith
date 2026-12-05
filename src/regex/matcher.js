/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Pure matching logic: every match with its groups, and a replacement preview.
// No DOM here, so it runs in the matching worker and in the unit tests alike.
import { captureGroupNames } from "./tokenizer.js";

/** The most matches collected for one test. Beyond this the list is cut short. */
export const MAX_MATCHES = 2000;
export const SUPPORTED_FLAGS = "gimsu";

/**
 * @typedef {object} Group
 * @property {number} number 1-based group number
 * @property {string | null} name the group's name, or null
 * @property {boolean} participated false when the group did not take part in this match
 * @property {string} text what the group matched ("" when it did not take part)
 * @property {number} start index where the group's text starts, or -1
 */
/**
 * @typedef {object} Match
 * @property {number} index where the match starts
 * @property {number} end where the match ends (exclusive)
 * @property {string} text the matched text
 * @property {boolean} empty true when the match is zero-length
 * @property {Group[]} groups the capture groups, in order
 * @property {Record<string, string | undefined>} named values of named groups
 */
/** @typedef {{ ok: true, matches: Match[], truncated: boolean } | { ok: false, message: string }} ExtractResult */
/** @typedef {{ ok: true, result: string, count: number } | { ok: false, message: string }} ReplaceResult */

/**
 * Checks a flags string: only g, i, m, s and u, each at most once.
 * @param {string} flags
 * @returns {{ ok: true, flags: string } | { ok: false, message: string }}
 */
export function checkFlags(flags) {
  /** @type {Set<string>} */
  const seen = new Set();
  for (const f of flags) {
    if (!SUPPORTED_FLAGS.includes(f)) return { ok: false, message: `The flag "${f}" is not supported. Use any of g, i, m, s and u.` };
    if (seen.has(f)) return { ok: false, message: `The flag "${f}" is given twice.` };
    seen.add(f);
  }
  return { ok: true, flags: [...seen].join("") };
}

/**
 * Builds a RegExp, reporting the browser's own syntax error message when it fails.
 * @param {string} pattern
 * @param {string} flags
 * @param {string} extra flags added on top of the user's (for example "gd")
 * @returns {{ ok: true, re: RegExp } | { ok: false, message: string }}
 */
export function compile(pattern, flags, extra) {
  const check = checkFlags(flags);
  if (!check.ok) return check;
  try {
    return { ok: true, re: new RegExp(pattern, [...new Set(check.flags + extra)].join("")) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Where an empty match should resume searching, so the loop always moves on.
 * With the u flag a surrogate pair counts as one character.
 * @param {string} text
 * @param {number} index
 * @param {boolean} unicode
 */
export function advanceIndex(text, index, unicode) {
  if (unicode && index + 1 < text.length) {
    const high = text.charCodeAt(index);
    const low = text.charCodeAt(index + 1);
    if (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) return index + 2;
  }
  return index + 1;
}

/**
 * Every match of the pattern in the text, with its capture groups.
 * The global flag is always used so that every match is found.
 * @param {string} pattern
 * @param {string} flags
 * @param {string} text
 * @param {number} [max]
 * @returns {ExtractResult}
 */
export function extractMatches(pattern, flags, text, max = MAX_MATCHES) {
  const compiled = compile(pattern, flags, "gd");
  if (!compiled.ok) return compiled;
  const re = compiled.re;
  const unicode = re.unicode;
  const names = captureGroupNames(pattern);
  /** @type {Match[]} */
  const matches = [];
  let truncated = false;
  while (true) {
    const m = re.exec(text);
    if (m === null) break;
    if (matches.length >= max) {
      truncated = true;
      break;
    }
    matches.push(toMatch(m, names));
    // An empty match leaves lastIndex where it started, so step past it.
    if (m[0].length === 0) re.lastIndex = advanceIndex(text, m.index, unicode);
  }
  return { ok: true, matches, truncated };
}

/**
 * @param {RegExpExecArray} m
 * @param {(string | null)[]} names
 * @returns {Match}
 */
function toMatch(m, names) {
  /** @type {Group[]} */
  const groups = [];
  for (let g = 1; g < m.length; g++) {
    const span = m.indices?.[g];
    groups.push({
      number: g,
      name: names[g - 1] ?? null,
      participated: m[g] !== undefined,
      text: m[g] ?? "",
      start: span ? span[0] : -1,
    });
  }
  /** @type {Record<string, string | undefined>} */
  const named = {};
  if (m.groups) for (const [k, v] of Object.entries(m.groups)) named[k] = v;
  const text = m[0];
  return { index: m.index, end: m.index + text.length, text, empty: text.length === 0, groups, named };
}

/**
 * The text with every match replaced, as the native replace would do it
 * ($1, $&, $<name> and so on). Without the g flag only the first match changes.
 * @param {string} pattern
 * @param {string} flags
 * @param {string} text
 * @param {string} replacement
 * @returns {ReplaceResult}
 */
export function replacePreview(pattern, flags, text, replacement) {
  const compiled = compile(pattern, flags, "");
  if (!compiled.ok) return compiled;
  const found = extractMatches(pattern, flags, text);
  if (!found.ok) return found;
  const global = compiled.re.global;
  const count = global ? found.matches.length : Math.min(1, found.matches.length);
  return { ok: true, result: text.replace(compiled.re, replacement), count };
}
