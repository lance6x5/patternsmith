/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The JSON tool: live validation with the exact line and column, formatting,
// minifying, a collapsible tree and the path query.
import { JSON_STARTERS } from "../examples.js";
import { chime, circleMark, countTo, enter } from "../fx.js";
import { evaluatePath, formatPath, parsePathQuery } from "../json/path-query.js";
import { parseJson, serialize } from "../json/parser.js";
import { ancestorIds, countValues, previewOf, visibleRows } from "../json/tree.js";
import { byId, clear, h, icon } from "./dom.js";

/** @typedef {import("../json/parser.js").JsonNode} JsonNode */

/** @param {() => boolean} soundOn */
export function initJsonView(soundOn) {
  const input = /** @type {HTMLTextAreaElement} */ (byId("json-input"));
  const starter = /** @type {HTMLSelectElement} */ (byId("json-starter"));
  const statusBox = byId("json-status");
  const statusText = byId("json-message");
  const iconOk = byId("json-icon-ok");
  const iconBad = byId("json-icon-bad");
  const caret = byId("json-caret");
  const count = byId("json-count");
  const output = byId("json-output");
  const outputNote = byId("json-output-note");
  const treeList = byId("json-tree");
  const treeEmpty = byId("tree-empty");
  const queryInput = /** @type {HTMLInputElement} */ (byId("path-query"));
  const queryResult = byId("path-result");
  const fxLayer = document.getElementById("fx-layer");

  /** @type {JsonNode | null} */
  let root = null;
  let everValid = false;
  /** @type {Set<string>} */
  const collapsed = new Set();
  /** @type {Set<string>} */
  let shownIds = new Set();
  /** @type {string | null} */
  let highlightId = null;
  /** @type {number | undefined} */
  let timer;

  JSON_STARTERS.forEach((s, i) => starter.append(h("option", { text: s.title, attrs: { value: String(i) } })));
  starter.addEventListener("change", () => {
    const s = JSON_STARTERS[Number(starter.value)];
    starter.value = "";
    if (!s) return;
    input.value = s.text;
    refresh();
  });
  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, 150);
  });
  byId("json-format").addEventListener("click", () => formatOutput(2));
  byId("json-minify").addEventListener("click", () => formatOutput(null));
  byId("json-copy").addEventListener("click", copyOutput);
  byId("json-clear").addEventListener("click", () => {
    input.value = "";
    output.textContent = "";
    outputNote.textContent = "";
    refresh();
    input.focus();
  });
  byId("tree-expand").addEventListener("click", () => {
    collapsed.clear();
    renderTree();
  });
  byId("tree-collapse").addEventListener("click", () => {
    if (!root) return;
    collapsed.clear();
    for (const row of visibleRows(root, new Set())) {
      if (row.expandable && row.id !== "") collapsed.add(row.id);
    }
    renderTree();
  });
  queryInput.addEventListener("input", () => {
    evaluateQuery();
  });

  /** Validates the input and updates every panel. */
  function refresh() {
    const text = input.value;
    if (text.trim() === "") {
      root = null;
      showEmpty();
    } else {
      const result = parseJson(text);
      if (result.ok) {
        root = result.root;
        showValid();
      } else {
        root = null;
        showError(result.error);
      }
    }
    renderTree();
    evaluateQuery();
  }

  function showEmpty() {
    statusBox.dataset.state = "idle";
    statusText.textContent = "Paste or type JSON to check it.";
    iconOk.toggleAttribute("hidden", true);
    iconBad.toggleAttribute("hidden", true);
    caret.hidden = true;
    countTo(count, 0);
  }

  function showValid() {
    if (!root) return;
    statusBox.dataset.state = "valid";
    const n = countValues(root);
    statusText.textContent = `Valid JSON. It holds ${n} ${n === 1 ? "value" : "values"}.`;
    iconBad.toggleAttribute("hidden", true);
    iconOk.toggleAttribute("hidden", false);
    replayClass(iconOk, "draw");
    caret.hidden = true;
    countTo(count, n);
    if (!everValid) {
      everValid = true;
      circleMark(iconOk, fxLayer);
      chime(soundOn());
    }
  }

  /** @param {import("../json/parser.js").JsonError} error */
  function showError(error) {
    statusBox.dataset.state = "invalid";
    statusText.textContent = `Not valid JSON. Line ${error.line}, column ${error.column}: ${error.message}`;
    iconOk.toggleAttribute("hidden", true);
    iconBad.toggleAttribute("hidden", false);
    replayClass(iconBad, "draw");
    caret.hidden = false;
    // The offending line as set, then the editor's caret under the exact column.
    caret.replaceChildren(
      h("span", { className: "caret-line", text: error.lineText }),
      "\n",
      " ".repeat(Math.max(0, error.column - 1)),
      h("span", { className: "caret-mark", text: "^" }),
      h("span", { className: "caret-note", text: " here" }),
    );
    countTo(count, 0);
  }

  /**
   * Restarts a CSS animation class on an element.
   * @param {HTMLElement} el @param {string} className
   */
  function replayClass(el, className) {
    el.classList.remove(className);
    void el.getBoundingClientRect();
    el.classList.add(className);
  }

  /** @param {number | null} indent */
  function formatOutput(indent) {
    if (!root) {
      output.textContent = "";
      outputNote.textContent = "Fix the JSON first. Only valid JSON can be formatted.";
      return;
    }
    output.textContent = serialize(root, indent);
    outputNote.textContent = indent === null ? "Minified onto one line." : "Formatted with 2 spaces per level.";
  }

  async function copyOutput() {
    if (output.textContent === "") {
      outputNote.textContent = "Nothing to copy yet. Format or minify first.";
      return;
    }
    try {
      await navigator.clipboard.writeText(output.textContent ?? "");
      outputNote.textContent = "Copied to the clipboard.";
    } catch {
      outputNote.textContent = "The browser did not allow copying. Select the text and copy it instead.";
    }
  }

  /** The tree rows; rows that were not on screen before animate in, staggered. */
  function renderTree() {
    clear(treeList);
    treeEmpty.hidden = root !== null;
    if (!root) {
      treeEmpty.textContent = input.value.trim() === "" ? "The tree appears here once there is valid JSON." : "Fix the JSON to see its tree.";
      shownIds = new Set();
      return;
    }
    const rows = visibleRows(root, collapsed);
    const nextIds = new Set(rows.map((r) => r.id));
    let newIndex = 0;
    for (const row of rows) {
      const isNew = !shownIds.has(row.id);
      const label = row.segments.length === 0 ? "(whole document)" : row.node.keyRaw !== null ? row.node.keyRaw : `[${String(row.segments[row.segments.length - 1])}]`;
      const twisty = row.expandable
        ? h(
            "button",
            {
              className: "twisty",
              attrs: {
                type: "button",
                "aria-expanded": String(row.expanded),
                "aria-label": `${row.expanded ? "Collapse" : "Expand"} ${label}`,
              },
              on: { click: () => toggle(row.id) },
            },
            [icon(["M9 6l6 6-6 6"])],
          )
        : h("span", { className: "twisty-spacer", attrs: { "aria-hidden": "true" } });
      const item = h(
        "li",
        { className: row.id === highlightId ? "tree-row hit" : "tree-row", attrs: { "data-path": row.id } },
        [
          twisty,
          h("span", { className: "tree-key", text: label }),
          h("span", { className: "tree-sep", text: row.segments.length === 0 ? "" : ": " }),
          h("span", { className: `tree-value tree-${row.node.kind}`, text: previewOf(row.node) }),
        ],
      );
      item.style.setProperty("padding-inline-start", `${8 + row.depth * 18}px`);
      treeList.append(item);
      if (isNew) {
        enter(item, newIndex, 22);
        newIndex++;
      }
    }
    shownIds = nextIds;
    treeList.querySelector(".hit")?.scrollIntoView({ block: "nearest" });
  }

  /** @param {string} id */
  function toggle(id) {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    renderTree();
  }

  /** Runs the path query against the current document and marks the match in the tree. */
  function evaluateQuery() {
    highlightId = null;
    const query = queryInput.value.trim();
    if (query === "") {
      queryResult.textContent = "Try items[0].name or a bare name such as orderId.";
      queryResult.dataset.state = "idle";
      renderTree();
      return;
    }
    const parsed = parsePathQuery(query);
    if (!parsed.ok) {
      queryResult.dataset.state = "error";
      queryResult.textContent = `Not a path: ${parsed.message} (at character ${parsed.index + 1})`;
      renderTree();
      return;
    }
    if (!root) {
      queryResult.dataset.state = "error";
      queryResult.textContent = "The path needs valid JSON to search in.";
      renderTree();
      return;
    }
    const found = evaluatePath(root.value, parsed.segments);
    if (!found.found) {
      queryResult.dataset.state = "error";
      queryResult.textContent = found.message;
      renderTree();
      return;
    }
    highlightId = formatPath(parsed.segments);
    for (const id of ancestorIds(parsed.segments)) collapsed.delete(id);
    const shown = JSON.stringify(found.value, null, 2) ?? "undefined";
    queryResult.dataset.state = "found";
    queryResult.textContent = `${found.path || "(whole document)"} = ${shown.length > 400 ? `${shown.slice(0, 397)}...` : shown}`;
    renderTree();
  }

  return {
    /** Starts with the first starter so the tool is never empty. */
    start() {
      input.value = JSON_STARTERS[0].text;
      refresh();
    },
    refresh,
  };
}
