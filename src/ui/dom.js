/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Small DOM helpers. User text always goes in through textContent, never innerHTML.

/**
 * @typedef {object} ElOptions
 * @property {string} [className]
 * @property {string} [text]
 * @property {Record<string, string>} [attrs]
 * @property {Record<string, EventListener>} [on]
 */

/**
 * @param {string} tag
 * @param {ElOptions} [options]
 * @param {(Node | string | false | null | undefined)[]} [children]
 * @returns {HTMLElement}
 */
export function h(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) node.setAttribute(name, value);
  for (const [type, listener] of Object.entries(options.on ?? {})) node.addEventListener(type, listener);
  for (const child of children) if (child !== false && child !== null && child !== undefined) node.append(child);
  return node;
}

/**
 * An element by id. Throws when the page is missing it, which is a bug in index.html.
 * @param {string} id
 * @returns {HTMLElement}
 */
export function byId(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node;
}

/**
 * A small line icon drawn from one or more SVG path definitions. Icons are
 * decorative: the control that holds one carries the text or label.
 * @param {string[]} paths
 * @param {string} [className]
 * @returns {SVGSVGElement}
 */
export function icon(paths, className = "icon") {
  const NS = "http://www.w3.org/2000/svg";
  const svg = /** @type {SVGSVGElement} */ (document.createElementNS(NS, "svg"));
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of paths) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** @param {Element} node */
export function clear(node) {
  node.replaceChildren();
}

/**
 * Runs a DOM update inside a view transition when the browser supports it.
 * Falls back to a plain update otherwise, or when motion is reduced.
 * @param {() => void} update
 * @param {boolean} reduced
 */
export function withTransition(update, reduced) {
  const doc = /** @type {Document & { startViewTransition?: (cb: () => void) => unknown }} */ (document);
  if (reduced || typeof doc.startViewTransition !== "function") {
    update();
    return;
  }
  doc.startViewTransition(update);
}
