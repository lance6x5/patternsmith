/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Splits a JavaScript regular expression into tokens and explains each one in
// plain language. It covers the common syntax: groups, classes, quantifiers,
// anchors, alternation, escapes and back-references. Anything else becomes an
// "unknown" token whose note says it is not explained.

/**
 * @typedef {"anchor" | "charclass" | "class" | "literal" | "group-open" | "group-close" | "quantifier" | "alternation" | "backreference" | "property" | "unknown"} TokenType
 */
/**
 * @typedef {object} Token
 * @property {TokenType} type
 * @property {string} text the source text of this token
 * @property {number} start index of the first character (UTF-16 units)
 * @property {number} end index after the last character
 * @property {string} note plain-language explanation
 * @property {number} depth how many groups enclose this token
 */
/** @typedef {{ message: string, index: number }} PatternError */
/** @typedef {{ tokens: Token[], error: PatternError | null, groupNames: (string | null)[] }} Tokenized */

export const NOT_EXPLAINED =
  "Not explained by Patternsmith: this part of the syntax is outside the common JavaScript syntax it covers.";

/** @type {Record<string, string>} */
const CLASS_ESCAPE_NOTES = {
  d: "any digit (0 to 9)",
  D: "any character that is not a digit",
  w: "any letter, digit or underscore",
  W: "any character that is not a letter, digit or underscore",
  s: "any whitespace (space, tab or line break)",
  S: "any character that is not whitespace",
};

/** @type {Record<string, string>} */
const CLASS_ITEM_NAMES = {
  d: "a digit",
  D: "a non-digit",
  w: "a word character",
  W: "a non-word character",
  s: "whitespace",
  S: "a non-whitespace character",
};

/** @type {Record<string, string>} */
const LITERAL_ESCAPE_NOTES = {
  n: "a line break (newline)",
  r: "a carriage return",
  t: "a tab",
  f: "a form feed",
  v: "a vertical tab",
  "0": "a NUL character",
};

const PUNCTUATION_ESCAPES = "\\^$.*+?()[]{}|/-";

/**
 * @param {string} pattern
 * @returns {Tokenized}
 */
export function tokenize(pattern) {
  /** @type {Token[]} */
  const tokens = [];
  /** @type {(string | null)[]} */
  const groupNames = [];
  /** @type {{ start: number }[]} */
  const open = [];
  /** @type {PatternError | null} */
  let error = null;
  const fail = (/** @type {string} */ message, /** @type {number} */ index) => {
    if (!error) error = { message, index };
  };
  const push = (/** @type {TokenType} */ type, /** @type {number} */ start, /** @type {number} */ end, /** @type {string} */ note, /** @type {number} */ depth) => {
    tokens.push({ type, text: pattern.slice(start, end), start, end, note, depth });
  };

  let i = 0;
  while (i < pattern.length) {
    const ch = pattern.charAt(i);
    const depth = open.length;
    const prev = tokens[tokens.length - 1];
    // A quantifier needs something in front of it to repeat.
    const repeatable = prev !== undefined && !["alternation", "group-open", "anchor", "quantifier"].includes(prev.type);

    if (ch === "\\") {
      const end = escapeEnd(pattern, i);
      const kind = classifyEscape(pattern, i, end);
      push(kind.type, i, end, kind.note, depth);
      i = end;
      continue;
    }

    if (ch === "[") {
      let j = i + 1;
      if (pattern.charAt(j) === "^") j++;
      while (j < pattern.length && pattern.charAt(j) !== "]") j += pattern.charAt(j) === "\\" ? 2 : 1;
      if (j >= pattern.length) {
        fail("This [ is never closed, so the character class runs to the end of the pattern.", i);
        push("class", i, pattern.length, describeClass(pattern.slice(i + 1)), depth);
        i = pattern.length;
      } else {
        push("class", i, j + 1, describeClass(pattern.slice(i + 1, j)), depth);
        i = j + 1;
      }
      continue;
    }

    if (ch === "(") {
      const rest = pattern.slice(i + 1, i + 4);
      /** @type {TokenType} */
      let type = "group-open";
      let note = "";
      let end = i + 1;
      if (rest.startsWith("?:")) {
        note = "Non-capturing group: groups the parts inside together without saving what they match.";
        end = i + 3;
      } else if (rest.startsWith("?=")) {
        note = "Positive lookahead: succeeds only if the text ahead matches here. The text is not consumed.";
        end = i + 3;
      } else if (rest.startsWith("?!")) {
        note = "Negative lookahead: succeeds only if the text ahead does not match here. The text is not consumed.";
        end = i + 3;
      } else if (rest.startsWith("?<=")) {
        note = "Positive lookbehind: succeeds only if the text before this point matches. The text is not consumed.";
        end = i + 4;
      } else if (rest.startsWith("?<!")) {
        note = "Negative lookbehind: succeeds only if the text before this point does not match.";
        end = i + 4;
      } else if (rest.startsWith("?<")) {
        const close = pattern.indexOf(">", i);
        if (close < 0) {
          type = "unknown";
          note = NOT_EXPLAINED;
          end = pattern.length;
          fail("A named group needs a closing > after its name.", i);
        } else {
          const name = pattern.slice(i + 3, close);
          groupNames.push(name);
          note = `Named capturing group "${name}" (group ${groupNames.length}): saves what it matches under that name.`;
          end = close + 1;
        }
      } else if (rest.startsWith("?")) {
        type = "unknown";
        note = NOT_EXPLAINED;
        end = i + 2;
      } else {
        groupNames.push(null);
        note = `Capturing group ${groupNames.length}: saves what it matches, so it can be shown, used in a replacement as $${groupNames.length}, or matched again with \\${groupNames.length}.`;
      }
      push(type, i, end, note, depth);
      open.push({ start: i });
      i = end;
      continue;
    }

    if (ch === ")") {
      const opener = open.pop();
      if (!opener) {
        fail("This ) has no matching (.", i);
        push("group-close", i, i + 1, "Unmatched closing parenthesis.", depth);
      } else {
        push("group-close", i, i + 1, `Closes the group that starts at position ${opener.start + 1}.`, open.length);
      }
      i++;
      continue;
    }

    if (ch === "*" || ch === "+" || ch === "?" || (ch === "{" && repeatCountAt(pattern, i) !== null)) {
      const count = ch === "{" ? repeatCountAt(pattern, i) : null;
      let end = count ? count.end : i + 1;
      const lazy = pattern.charAt(end) === "?";
      if (lazy) end++;
      if (!repeatable) fail(`Nothing to repeat before "${pattern.slice(i, end)}".`, i);
      let note = ch === "*" ? "Repeats the item before it 0 or more times."
        : ch === "+" ? "Repeats the item before it 1 or more times."
        : ch === "?" ? "Makes the item before it optional (0 or 1 times)."
        : repeatNote(count);
      if (lazy) note += " Lazy: matches as few times as possible.";
      push("quantifier", i, end, note, depth);
      i = end;
      continue;
    }

    if (ch === "|") {
      push("alternation", i, i + 1, "Alternation: matches the part before this bar, or the part after it.", depth);
      i++;
      continue;
    }
    if (ch === "^") {
      push("anchor", i, i + 1, "Start of the text (or of each line, with the m flag).", depth);
      i++;
      continue;
    }
    if (ch === "$") {
      push("anchor", i, i + 1, "End of the text (or of each line, with the m flag).", depth);
      i++;
      continue;
    }
    if (ch === ".") {
      push("charclass", i, i + 1, "Any one character except a line break (with the s flag, line breaks count too).", depth);
      i++;
      continue;
    }

    // A plain character, including a code point outside the Basic Multilingual Plane.
    const codePoint = pattern.codePointAt(i) ?? 0;
    const width = codePoint > 0xffff ? 2 : 1;
    const literal = pattern.slice(i, i + width);
    const note = literal === " " ? "A space." : `The character "${literal}".`;
    push("literal", i, i + width, note, depth);
    i += width;
  }

  if (open.length > 0) {
    fail("This ( is never closed, so the group runs to the end of the pattern.", open[open.length - 1].start);
  }
  return { tokens, error, groupNames };
}

/**
 * Names of the capture groups in order, null for unnamed ones. Index 0 is group 1.
 * @param {string} pattern
 * @returns {(string | null)[]}
 */
export function captureGroupNames(pattern) {
  return tokenize(pattern).groupNames;
}

/**
 * Where an escape sequence ends. Handles \\xHH, \\uHHHH, \\u{...}, \\cX, \\p{...}, \\k<name> and back-references.
 * @param {string} pattern
 * @param {number} i index of the backslash
 * @returns {number}
 */
function escapeEnd(pattern, i) {
  const c = pattern.charAt(i + 1);
  if (c === "") return i + 1;
  if ((c === "p" || c === "P") && pattern.charAt(i + 2) === "{") {
    const close = pattern.indexOf("}", i);
    return close < 0 ? pattern.length : close + 1;
  }
  if (c === "k" && pattern.charAt(i + 2) === "<") {
    const close = pattern.indexOf(">", i);
    return close < 0 ? pattern.length : close + 1;
  }
  if (c === "u" && pattern.charAt(i + 2) === "{") {
    const close = pattern.indexOf("}", i);
    return close < 0 ? pattern.length : close + 1;
  }
  if (c === "x") return Math.min(pattern.length, i + 2 + hexRun(pattern, i + 2, 2));
  if (c === "u") return Math.min(pattern.length, i + 2 + hexRun(pattern, i + 2, 4));
  if (c === "c") return Math.min(pattern.length, i + 3);
  if (c >= "1" && c <= "9") {
    let j = i + 1;
    while (pattern.charAt(j) >= "0" && pattern.charAt(j) <= "9") j++;
    return j;
  }
  return i + 2;
}

/** @param {string} pattern @param {number} from @param {number} max */
function hexRun(pattern, from, max) {
  let n = 0;
  while (n < max && /[0-9a-fA-F]/.test(pattern.charAt(from + n))) n++;
  return n;
}

/**
 * @param {string} pattern
 * @param {number} i index of the backslash
 * @param {number} end
 * @returns {{ type: TokenType, note: string }}
 */
function classifyEscape(pattern, i, end) {
  const text = pattern.slice(i, end);
  const c = pattern.charAt(i + 1);
  if (c === "") return { type: "unknown", note: "A backslash at the end of the pattern has nothing after it." };
  if (CLASS_ESCAPE_NOTES[c]) return { type: "charclass", note: `Matches ${CLASS_ESCAPE_NOTES[c]}.` };
  if (c === "b") return { type: "anchor", note: "A word boundary: the place between a word character and a non-word character." };
  if (c === "B") return { type: "anchor", note: "Not a word boundary: a place where the characters on both sides are alike." };
  if (LITERAL_ESCAPE_NOTES[c]) return { type: "literal", note: `Matches ${LITERAL_ESCAPE_NOTES[c]}.` };
  if (PUNCTUATION_ESCAPES.includes(c)) return { type: "literal", note: `The character "${c}" (escaped, so it is taken literally).` };
  if (c >= "1" && c <= "9") {
    const n = text.slice(1);
    return { type: "backreference", note: `Matches the same text again as capture group ${n}.` };
  }
  if (c === "k" && text.startsWith("\\k<")) {
    const name = text.slice(3, -1);
    return { type: "backreference", note: `Matches the same text again as the group named "${name}".` };
  }
  if ((c === "p" || c === "P") && text.charAt(2) === "{") {
    const name = text.slice(3, -1);
    return {
      type: "property",
      note: c === "p"
        ? `Matches a character with the Unicode property ${name} (needs the u flag).`
        : `Matches a character without the Unicode property ${name} (needs the u flag).`,
    };
  }
  if (c === "x") return { type: "literal", note: `Matches the character with hex code ${text.slice(2) || "(missing)"}.` };
  if (c === "u") return { type: "literal", note: `Matches the character with Unicode code ${text.slice(2)}.` };
  if (c === "c") return { type: "literal", note: `Matches the control character for ${text.slice(2) || "(missing)"}.` };
  return { type: "unknown", note: `${NOT_EXPLAINED} (\\${c})` };
}

/**
 * Reads a {n}, {n,} or {n,m} repeat count at index i, or null when the brace is literal.
 * @param {string} pattern
 * @param {number} i
 * @returns {{ min: number, max: number | null, end: number } | null}
 */
function repeatCountAt(pattern, i) {
  const m = /^\{(\d+)(?:(,)(\d*))?\}/.exec(pattern.slice(i));
  if (!m) return null;
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : m[3] === "" ? null : Number(m[3]);
  return { min, max, end: i + m[0].length };
}

/** @param {{ min: number, max: number | null } | null} count */
function repeatNote(count) {
  if (!count) return "";
  if (count.max === count.min) return `Repeats the item before it exactly ${count.min} times.`;
  if (count.max === null) return `Repeats the item before it ${count.min} or more times.`;
  return `Repeats the item before it between ${count.min} and ${count.max} times.`;
}

/**
 * A plain-language summary of a character class body (the text between the brackets).
 * @param {string} body
 * @returns {string}
 */
export function describeClass(body) {
  const negated = body.startsWith("^");
  const content = negated ? body.slice(1) : body;
  let k = 0;
  /** @returns {{ text: string, single: boolean }} */
  const readOne = () => {
    if (content.charAt(k) === "\\") {
      const c = content.charAt(k + 1);
      k += 2;
      return { text: CLASS_ITEM_NAMES[c] ?? `"${c}"`, single: false };
    }
    const s = String.fromCodePoint(content.codePointAt(k) ?? 0);
    k += s.length;
    return { text: `"${s}"`, single: true };
  };
  /** @type {string[]} */
  const items = [];
  while (k < content.length) {
    const first = readOne();
    if (first.single && content.charAt(k) === "-" && k + 1 < content.length) {
      k++;
      const second = readOne();
      items.push(`${first.text} to ${second.text}`);
    } else {
      items.push(first.text);
    }
  }
  if (items.length === 0) return negated ? "Matches any one character (a negated empty class)." : "Matches nothing (an empty class).";
  const shown = items.slice(0, 8).join(", ") + (items.length > 8 ? ", and more" : "");
  return negated ? `Matches one character that is not ${shown}.` : `Matches one character from: ${shown}.`;
}
