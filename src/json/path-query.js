/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The path query mini language, used to pick one value out of a JSON document.
//
// Grammar (whitespace is not allowed):
//   query   := "" | "$" steps | name steps | steps
//   steps   := step*
//   step    := "." name | "[" index "]" | "[" string "]"
//   name    := [A-Za-z_][A-Za-z0-9_]*        (a bare name may only start the query)
//   index   := "0" | [1-9][0-9]*
//   string  := a JSON string literal, such as "first name"
//
// Examples: items[0].name   $.users["first name"]   [2]   (the empty query is the whole document)

/** @typedef {string | number} Segment */
/** @typedef {{ ok: true, segments: Segment[] } | { ok: false, message: string, index: number }} ParsedPath */
/** @typedef {{ found: true, value: unknown, path: string } | { found: false, message: string }} PathResult */

const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
const INDEX = /0|[1-9]\d*/y;
const QUOTED = /"(?:[^"\\\n\r]|\\.)*"/y;

/**
 * Turns segments into the canonical path text, such as items[0].name.
 * @param {Segment[]} segments
 * @returns {string}
 */
export function formatPath(segments) {
  let out = "";
  for (const seg of segments) {
    if (typeof seg === "number") out += `[${seg}]`;
    else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(seg)) out += out === "" ? seg : `.${seg}`;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}

/**
 * @param {string} query
 * @returns {ParsedPath}
 */
export function parsePathQuery(query) {
  /** @type {Segment[]} */
  const segments = [];
  let i = 0;
  /** @param {string} message @param {number} index @returns {{ ok: false, message: string, index: number }} */
  const fail = (message, index) => ({ ok: /** @type {const} */ (false), message, index });

  if (query.startsWith("$")) {
    i = 1;
    const next = query.charAt(i);
    if (next !== "" && next !== "." && next !== "[") return fail('Expected "." or "[" after "$".', i);
  } else if (query.length > 0 && /[A-Za-z_]/.test(query.charAt(0))) {
    NAME.lastIndex = 0;
    const m = NAME.exec(query);
    if (m) {
      segments.push(m[0]);
      i = m[0].length;
    }
  }

  while (i < query.length) {
    const c = query.charAt(i);
    if (c === ".") {
      NAME.lastIndex = i + 1;
      const m = NAME.exec(query);
      if (!m || m.index !== i + 1) return fail("Expected a name after the dot, such as .name.", i + 1);
      segments.push(m[0]);
      i += 1 + m[0].length;
    } else if (c === "[") {
      const after = i + 1;
      const next = query.charAt(after);
      if (next >= "0" && next <= "9") {
        INDEX.lastIndex = after;
        const m = INDEX.exec(query);
        if (!m) return fail("Expected an index such as [0].", after);
        const close = after + m[0].length;
        if (query.charAt(close) !== "]") return fail('Expected "]" after the index.', close);
        segments.push(Number(m[0]));
        i = close + 1;
      } else if (next === '"') {
        QUOTED.lastIndex = after;
        const m = QUOTED.exec(query);
        if (!m) return fail("The quoted name is not closed, or has a bad character in it.", after);
        const close = after + m[0].length;
        if (query.charAt(close) !== "]") return fail('Expected "]" after the quoted name.', close);
        segments.push(/** @type {string} */ (JSON.parse(m[0])));
        i = close + 1;
      } else {
        return fail('Expected an index such as [0] or a quoted name such as ["first name"].', after);
      }
    } else {
      return fail(`Unexpected "${c}". Use .name, [index] or ["name"].`, i);
    }
  }
  return { ok: true, segments };
}

/**
 * Finds the value at the path inside the parsed document.
 * @param {unknown} document
 * @param {Segment[]} segments
 * @returns {PathResult}
 */
export function evaluatePath(document, segments) {
  let current = document;
  for (let k = 0; k < segments.length; k++) {
    const seg = segments[k];
    const at = formatPath(segments.slice(0, k)) || "the top level";
    if (typeof seg === "number") {
      if (!Array.isArray(current)) return { found: false, message: `${at} is not an array, so [${seg}] does not exist.` };
      if (seg >= current.length) return { found: false, message: `${at} has ${current.length} item${current.length === 1 ? "" : "s"}, so [${seg}] does not exist.` };
      current = current[seg];
    } else {
      if (typeof current !== "object" || current === null || Array.isArray(current)) {
        return { found: false, message: `${at} is not an object, so it has no key "${seg}".` };
      }
      if (!Object.prototype.hasOwnProperty.call(current, seg)) return { found: false, message: `${at} has no key "${seg}".` };
      current = /** @type {Record<string, unknown>} */ (current)[seg];
    }
  }
  return { found: true, value: current, path: formatPath(segments) };
}
