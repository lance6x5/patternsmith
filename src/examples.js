/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Starter examples for the two testers.

/**
 * @typedef {object} RegexStarter
 * @property {string} title
 * @property {string} pattern
 * @property {string} flags
 * @property {string} text
 * @property {string} replacement
 */
/** @typedef {{ title: string, text: string }} JsonStarter */

/** @type {RegexStarter[]} */
export const REGEX_STARTERS = [
  {
    title: "Email-style addresses",
    pattern: "([\\w.+-]+)@([\\w-]+\\.[\\w.-]+)",
    flags: "g",
    text: "Write to ada@example.com or grace.hopper@navy.mil before Friday.",
    replacement: "$1 at $2",
  },
  {
    title: "Dates with named groups",
    pattern: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})",
    flags: "g",
    text: "Released 2026-12-04, updated 2027-01-15.",
    replacement: "$<day>/$<month>/$<year>",
  },
  {
    title: "Empty matches at word boundaries",
    pattern: "\\b",
    flags: "g",
    text: "two words",
    replacement: "|",
  },
  {
    title: "Unicode letters (u flag)",
    pattern: "\\p{L}+",
    flags: "gu",
    text: "naïve café 東京 😀 ok",
    replacement: "[$&]",
  },
  {
    title: "Price after a dollar sign (lookbehind)",
    pattern: "(?<=\\$)\\d+(?:\\.\\d\\d)?",
    flags: "g",
    text: "Tea costs $3.50, cake $12, and 7 biscuits.",
    replacement: "N",
  },
  {
    title: "Repeated word",
    pattern: "\\b(\\w+)\\s+\\1\\b",
    flags: "gi",
    text: "This is is a test of the the thing.",
    replacement: "$1",
  },
  {
    title: "Nested repeats (watch the time limit)",
    pattern: "(a+)+b",
    flags: "g",
    text: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!",
    replacement: "",
  },
];

/** @type {JsonStarter[]} */
export const JSON_STARTERS = [
  {
    title: "Order with nested items",
    text: `{
  "orderId": "A-1042",
  "placed": "2026-12-04T09:30:00Z",
  "customer": { "name": "Ada Lovelace", "vip": true },
  "items": [
    { "sku": "PEN-01", "qty": 2, "price": 1.5 },
    { "sku": "PAD-09", "qty": 1, "price": 12.25 }
  ],
  "note": null
}`,
  },
  {
    title: "Array of users",
    text: `[
  { "id": 1, "name": "Grace", "tags": ["admin", "ops"] },
  { "id": 2, "name": "Linus", "tags": [] }
]`,
  },
  {
    title: "Broken: trailing comma",
    text: `{
  "name": "Patternsmith",
  "features": ["regex", "json",],
}`,
  },
  {
    title: "Broken: unquoted key",
    text: `{
  name: "Patternsmith"
}`,
  },
];
