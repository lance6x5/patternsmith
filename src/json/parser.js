/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// A small JSON parser that keeps the position of every value, so errors can be
// reported with an exact line and column, and the tree view and formatter can
// reuse the original text (number and string spellings are preserved).

/** @typedef {"object" | "array" | "string" | "number" | "boolean" | "null"} JsonKind */
/**
 * @typedef {object} JsonNode
 * @property {JsonKind} kind
 * @property {number} start index of the first character of the value
 * @property {number} end index after its last character
 * @property {string} raw the source text of a scalar ("" for containers)
 * @property {string | null} keyRaw the source text of this member's key (with quotes), or null
 * @property {string | number | null} key the decoded key, or the index in an array; null at the root
 * @property {JsonNode[]} children members of an object, or items of an array
 * @property {unknown} value the decoded JavaScript value
 */
/**
 * @typedef {object} JsonError
 * @property {string} message
 * @property {number} offset
 * @property {number} line 1-based
 * @property {number} column 1-based, counted in characters
 * @property {string} lineText the text of the line where the error is
 */
/** @typedef {{ ok: true, value: unknown, root: JsonNode } | { ok: false, error: JsonError }} ParseResult */

const MAX_DEPTH = 500;

class JsonSyntaxError extends Error {
  /** @param {string} message @param {number} offset */
  constructor(message, offset) {
    super(message);
    this.offset = offset;
  }
}

/**
 * Parses JSON text. Syntax problems come back as { ok: false, error }, never as an exception.
 * @param {string} text
 * @returns {ParseResult}
 */
export function parseJson(text) {
  const parser = new Parser(text);
  try {
    const root = parser.document();
    return { ok: true, value: root.value, root };
  } catch (err) {
    if (err instanceof JsonSyntaxError) {
      return { ok: false, error: locate(text, err.offset, err.message) };
    }
    throw err;
  }
}

/**
 * Line and column (both 1-based) of a character offset.
 * @param {string} text
 * @param {number} offset
 * @param {string} message
 * @returns {JsonError}
 */
export function locate(text, offset, message) {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineEnd = text.indexOf("\n", offset);
  const lineText = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd).replace(/\r$/, "");
  return { message, offset, line, column: offset - lineStart + 1, lineText };
}

/** @param {string} ch */
function describe(ch) {
  if (ch === "") return "the end of the input";
  if (ch === "\n") return "a line break";
  if (ch === "\t") return "a tab";
  if (ch === " ") return "a space";
  return `"${ch}"`;
}

const SIMPLE_ESCAPES = /** @type {Record<string, string>} */ ({
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
});

class Parser {
  /** @param {string} text */
  constructor(text) {
    this.text = text;
    this.i = 0;
  }

  /** @param {string} message @param {number} [offset] @returns {never} */
  fail(message, offset = this.i) {
    throw new JsonSyntaxError(message, offset);
  }

  ws() {
    while (this.i < this.text.length && " \t\n\r".includes(this.text.charAt(this.i))) this.i++;
  }

  /** @returns {JsonNode} */
  document() {
    this.ws();
    if (this.i >= this.text.length) this.fail("The input is empty. Paste some JSON to check it.", 0);
    const root = this.value(0, null, null);
    this.ws();
    if (this.i < this.text.length) {
      this.fail(`Unexpected ${describe(this.text.charAt(this.i))} after the end of the JSON value.`);
    }
    return root;
  }

  /**
   * @param {number} depth
   * @param {string | null} keyRaw
   * @param {string | number | null} key
   * @returns {JsonNode}
   */
  value(depth, keyRaw, key) {
    if (depth > MAX_DEPTH) this.fail(`The value is nested more than ${MAX_DEPTH} levels deep.`);
    const ch = this.text.charAt(this.i);
    if (ch === "") this.fail("The JSON ends too early: a value was expected here.");
    if (ch === "{") return this.object(depth, keyRaw, key);
    if (ch === "[") return this.array(depth, keyRaw, key);
    if (ch === '"') {
      const start = this.i;
      const decoded = this.string();
      return makeNode("string", start, this.i, this.text.slice(start, this.i), keyRaw, key, [], decoded);
    }
    if (ch === "-" || (ch >= "0" && ch <= "9")) return this.number(keyRaw, key);
    /** @type {[string, boolean | null][]} */
    const words = [["true", true], ["false", false], ["null", null]];
    for (const [word, value] of words) {
      if (this.text.startsWith(word, this.i)) {
        const start = this.i;
        this.i += word.length;
        return makeNode(value === null ? "null" : "boolean", start, this.i, word, keyRaw, key, [], value);
      }
    }
    this.fail(`Unexpected ${describe(ch)}. A JSON value must start with a quote, a digit, -, {, [, true, false or null.`);
  }

  /**
   * @param {number} depth
   * @param {string | null} keyRaw
   * @param {string | number | null} key
   * @returns {JsonNode}
   */
  object(depth, keyRaw, key) {
    const start = this.i;
    this.i++;
    /** @type {JsonNode[]} */
    const children = [];
    /** @type {Record<string, unknown>} */
    const value = {};
    this.ws();
    if (this.text.charAt(this.i) === "}") {
      this.i++;
      return makeNode("object", start, this.i, "", keyRaw, key, children, value);
    }
    while (true) {
      this.ws();
      if (this.text.charAt(this.i) !== '"') this.fail("Expected a property name in double quotes here.");
      const keyStart = this.i;
      const memberKey = this.string();
      const keyText = this.text.slice(keyStart, this.i);
      this.ws();
      if (this.text.charAt(this.i) !== ":") this.fail("Expected a colon (:) after the property name.");
      this.i++;
      this.ws();
      const child = this.value(depth + 1, keyText, memberKey);
      children.push(child);
      value[memberKey] = child.value;
      this.ws();
      const ch = this.text.charAt(this.i);
      if (ch === ",") {
        this.i++;
        continue;
      }
      if (ch === "}") {
        this.i++;
        return makeNode("object", start, this.i, "", keyRaw, key, children, value);
      }
      this.fail(`Expected ',' or '}' after the property value, found ${describe(ch)}.`);
    }
  }

  /**
   * @param {number} depth
   * @param {string | null} keyRaw
   * @param {string | number | null} key
   * @returns {JsonNode}
   */
  array(depth, keyRaw, key) {
    const start = this.i;
    this.i++;
    /** @type {JsonNode[]} */
    const children = [];
    /** @type {unknown[]} */
    const value = [];
    this.ws();
    if (this.text.charAt(this.i) === "]") {
      this.i++;
      return makeNode("array", start, this.i, "", keyRaw, key, children, value);
    }
    while (true) {
      this.ws();
      const child = this.value(depth + 1, null, children.length);
      children.push(child);
      value.push(child.value);
      this.ws();
      const ch = this.text.charAt(this.i);
      if (ch === ",") {
        this.i++;
        continue;
      }
      if (ch === "]") {
        this.i++;
        return makeNode("array", start, this.i, "", keyRaw, key, children, value);
      }
      this.fail(`Expected ',' or ']' after the array item, found ${describe(ch)}.`);
    }
  }

  /** Reads a string starting at its opening quote and returns the decoded value. @returns {string} */
  string() {
    const start = this.i;
    this.i++;
    let out = "";
    while (true) {
      if (this.i >= this.text.length) this.fail("This string is never closed: the closing quote is missing.", start);
      const ch = this.text.charAt(this.i);
      if (ch === '"') {
        this.i++;
        return out;
      }
      if (ch === "\\") {
        const esc = this.text.charAt(this.i + 1);
        if (Object.prototype.hasOwnProperty.call(SIMPLE_ESCAPES, esc)) {
          out += SIMPLE_ESCAPES[esc];
          this.i += 2;
        } else if (esc === "u") {
          const hex = this.text.slice(this.i + 2, this.i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) this.fail("A \\u escape needs four hex digits, such as \\u00e9.", this.i);
          out += String.fromCharCode(Number.parseInt(hex, 16));
          this.i += 6;
        } else {
          this.fail(`Invalid escape "\\${esc}". Valid escapes are \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX.`, this.i);
        }
        continue;
      }
      if (ch === "\n" || ch === "\r") this.fail("A string cannot contain a line break. Use \\n inside the string instead.");
      if (ch < " ") this.fail("A string cannot contain this control character. Escape it instead.");
      out += ch;
      this.i++;
    }
  }

  /**
   * @param {string | null} keyRaw
   * @param {string | number | null} key
   * @returns {JsonNode}
   */
  number(keyRaw, key) {
    const start = this.i;
    const pattern = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
    pattern.lastIndex = this.i;
    const found = pattern.exec(this.text);
    if (!found) this.fail("Expected a digit after the minus sign.", this.i + 1);
    this.i += found[0].length;
    const next = this.text.charAt(this.i);
    if (next === ".") this.fail("A decimal point needs at least one digit after it.", this.i);
    if (next === "e" || next === "E") this.fail("An exponent needs digits, such as 1e+3.", this.i);
    if (next >= "0" && next <= "9") this.fail("A number cannot have a leading zero followed by other digits.", start);
    const raw = found[0];
    return makeNode("number", start, this.i, raw, keyRaw, key, [], Number(raw));
  }
}

/**
 * @param {JsonKind} kind
 * @param {number} start
 * @param {number} end
 * @param {string} raw
 * @param {string | null} keyRaw
 * @param {string | number | null} key
 * @param {JsonNode[]} children
 * @param {unknown} value
 * @returns {JsonNode}
 */
function makeNode(kind, start, end, raw, keyRaw, key, children, value) {
  return { kind, start, end, raw, keyRaw, key, children, value };
}

/**
 * Writes a parsed tree back as text. Scalars keep their original spelling.
 * @param {JsonNode} root
 * @param {number | null} indent spaces per level, or null for one line
 * @returns {string}
 */
export function serialize(root, indent) {
  /** @param {JsonNode} n @param {number} level @returns {string} */
  const write = (n, level) => {
    if (n.kind !== "object" && n.kind !== "array") return n.raw;
    const open = n.kind === "object" ? "{" : "[";
    const close = n.kind === "object" ? "}" : "]";
    if (n.children.length === 0) return open + close;
    const parts = n.children.map((c) => {
      const body = write(c, level + 1);
      return n.kind === "object" ? `${c.keyRaw ?? '""'}:${indent === null ? "" : " "}${body}` : body;
    });
    if (indent === null) return open + parts.join(",") + close;
    const pad = " ".repeat(indent * (level + 1));
    const innerPad = " ".repeat(indent * level);
    return `${open}\n${parts.map((p) => pad + p).join(",\n")}\n${innerPad}${close}`;
  };
  return write(root, 0);
}
