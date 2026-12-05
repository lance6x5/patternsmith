/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The tree view's model: which rows are visible, and the path of each node.
import { formatPath } from "./path-query.js";

/** @typedef {import("./parser.js").JsonNode} JsonNode */
/**
 * @typedef {object} Row
 * @property {string} id the canonical path of the node ("" for the root)
 * @property {number} depth
 * @property {(string | number)[]} segments the path as keys and indexes
 * @property {JsonNode} node
 * @property {boolean} expandable true for non-empty objects and arrays
 * @property {boolean} expanded
 */

/**
 * The rows to show, in order, skipping the children of collapsed nodes.
 * @param {JsonNode} root
 * @param {Set<string>} collapsed ids of containers the user has collapsed
 * @returns {Row[]}
 */
export function visibleRows(root, collapsed) {
  /** @type {Row[]} */
  const rows = [];
  /**
   * @param {JsonNode} node
   * @param {(string | number)[]} segments
   * @param {number} depth
   */
  const walk = (node, segments, depth) => {
    const id = formatPath(segments);
    const expandable = node.children.length > 0;
    const expanded = expandable && !collapsed.has(id);
    rows.push({ id, depth, segments, node, expandable, expanded });
    if (!expanded) return;
    for (const child of node.children) {
      walk(child, [...segments, /** @type {string | number} */ (child.key ?? 0)], depth + 1);
    }
  };
  walk(root, [], 0);
  return rows;
}

/**
 * The number of JSON values in the tree, counting the root.
 * @param {JsonNode} node
 * @returns {number}
 */
export function countValues(node) {
  let total = 1;
  for (const child of node.children) total += countValues(child);
  return total;
}

/**
 * A short label for the value: its contents for scalars, the size for containers.
 * @param {JsonNode} node
 * @returns {string}
 */
export function previewOf(node) {
  if (node.kind === "object") return `{ ${node.children.length} ${node.children.length === 1 ? "key" : "keys"} }`;
  if (node.kind === "array") return `[ ${node.children.length} ${node.children.length === 1 ? "item" : "items"} ]`;
  if (node.kind === "string") {
    const text = String(node.value);
    return text.length > 60 ? `"${text.slice(0, 57)}..."` : `"${text}"`;
  }
  return node.raw;
}

/**
 * Every container id on the way to (and including) a path, so the path can be revealed.
 * @param {(string | number)[]} segments
 * @returns {string[]}
 */
export function ancestorIds(segments) {
  /** @type {string[]} */
  const ids = [];
  for (let k = 0; k < segments.length; k++) ids.push(formatPath(segments.slice(0, k)));
  return ids;
}
