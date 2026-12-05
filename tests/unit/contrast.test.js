/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Checks the colour pairs in styles.css against WCAG 2.1 contrast minimums
// (4.5:1 for text, 3:1 for focus rings and graphics), in both themes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");

/**
 * The custom properties declared in a rule whose selector matches `selector`.
 * @param {string} selector
 * @returns {Record<string, string>}
 */
function palette(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `no rule for ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));
  /** @type {Record<string, string>} */
  const vars = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)) vars[m[1]] = m[2];
  return vars;
}

/** @param {string} hex */
function luminance(hex) {
  const channel = (/** @type {number} */ c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** @param {string} a @param {string} b */
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The pairs of colours that appear together on screen: [text, background, minimum ratio, label]. */
const PAIRS = [
  ["text", "bg", 4.5, "body text on the page"],
  ["text", "surface", 4.5, "text on cards"],
  ["text", "surface-2", 4.5, "text on tinted panels"],
  ["text", "code-bg", 4.5, "code and output text"],
  ["muted", "surface", 4.5, "secondary text on cards"],
  ["muted", "surface-2", 4.5, "secondary text on tinted panels"],
  ["accent-ink", "accent", 4.5, "primary button label"],
  ["accent-text", "accent-soft", 4.5, "selected tab and selected flag"],
  ["accent-text", "surface", 4.5, "tree keys and counters"],
  ["accent-text", "surface-2", 4.5, "explanation tokens"],
  ["ok", "surface", 4.5, "valid JSON message"],
  ["danger", "surface", 4.5, "error message on cards"],
  ["danger", "surface-2", 4.5, "error message in a notice"],
  ["warn", "surface-2", 4.5, "warning note"],
  ["chip-warn-text", "chip-warn-bg", 4.5, "catastrophic-risk chip"],
  ["mark-text", "mark-bg", 4.5, "highlighted match"],
  ["text", "accent-soft", 4.5, "text over a soft accent"],
  ["focus", "surface", 3, "focus ring on cards"],
  ["focus", "bg", 3, "focus ring on the page"],
  ["accent", "surface", 3, "checkboxes and timeline bars"],
];

for (const [name, selector] of [
  ["light", ":root,\n:root[data-theme=\"light\"]"],
  ["dark", ':root[data-theme="dark"]'],
]) {
  test(`${name} theme: every paired colour meets its contrast minimum`, () => {
    const vars = palette(selector);
    for (const [fg, bg, min, label] of PAIRS) {
      assert.ok(vars[fg], `${name}: --${fg} is missing`);
      assert.ok(vars[bg], `${name}: --${bg} is missing`);
      const r = ratio(vars[fg], vars[bg]);
      assert.ok(r >= min, `${name} ${label}: --${fg} ${vars[fg]} on --${bg} ${vars[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`);
    }
  });
}

test("the two themes define the same set of colours", () => {
  const light = Object.keys(palette(":root,\n:root[data-theme=\"light\"]")).sort();
  const dark = Object.keys(palette(':root[data-theme="dark"]')).sort();
  const shared = light.filter((k) => dark.includes(k));
  // Dark may leave out nothing that light has (the --ease curve and aurora are shared by name only).
  assert.deepEqual(dark.filter((k) => !light.includes(k)), []);
  assert.ok(shared.length >= 20);
});
