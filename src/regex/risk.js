/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// A static check for catastrophic backtracking: a group that repeats something
// which already repeats, such as (a+)+ or (\w+\s?)*. Such patterns can take
// exponential time on some text. This is a warning heuristic, not a proof.
import { tokenize } from "./tokenizer.js";

/**
 * @typedef {object} Risk
 * @property {number} start index of the risky group in the pattern
 * @property {number} end index after the repeat that makes it risky
 * @property {string} message
 */

/**
 * True when a quantifier can repeat without a fixed upper bound (or more than once).
 * @param {string} text the quantifier's source text
 */
export function isRepeating(text) {
  if (text.startsWith("*") || text.startsWith("+")) return true;
  const m = /^\{(\d+)(,(\d*))?\}/.exec(text);
  if (!m) return false;
  if (m[2] === undefined) return Number(m[1]) > 1;
  return m[3] === "" || Number(m[3]) > 1;
}

/**
 * @param {string} pattern
 * @returns {Risk | null} the first risky group, or null
 */
export function findCatastrophicRisk(pattern) {
  const { tokens } = tokenize(pattern);
  /** @type {{ start: number, nested: boolean }[]} */
  const stack = [];
  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k];
    if (token.type === "group-open") {
      stack.push({ start: token.start, nested: false });
    } else if (token.type === "quantifier" && isRepeating(token.text)) {
      // Every group around this repeat now contains a repeat.
      for (const frame of stack) frame.nested = true;
    } else if (token.type === "group-close") {
      const frame = stack.pop();
      const after = tokens[k + 1];
      if (frame && frame.nested && after && after.type === "quantifier" && isRepeating(after.text)) {
        return {
          start: frame.start,
          end: after.end,
          message: `The group at position ${frame.start + 1} repeats something that already repeats. On some text this can take a very long time (catastrophic backtracking).`,
        };
      }
    }
  }
  return null;
}
