/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The regex tester: pattern and flags, live matches, the match table, the
// replacement preview, the explanation and the history.
import { REGEX_STARTERS } from "../examples.js";
import { chime, circleMark, countTo, enter, reducedMotion } from "../fx.js";
import { checkFlags } from "../regex/matcher.js";
import { findCatastrophicRisk } from "../regex/risk.js";
import { TIME_LIMIT_MS } from "../regex/runner.js";
import { tokenize } from "../regex/tokenizer.js";
import { byId, clear, h } from "./dom.js";

/** @typedef {import("../regex/matcher.js").Match} Match */
/** @typedef {import("../regex/matcher.js").ExtractResult} ExtractResult */
/** @typedef {import("../regex/runner.js").MatchRunner} MatchRunner */
/** @typedef {import("../store.js").HistoryEntry} HistoryEntry */

/**
 * @typedef {object} RegexDeps
 * @property {MatchRunner} runner
 * @property {() => HistoryEntry[]} history
 * @property {(test: { pattern: string, flags: string, text: string, at: number }) => void} recordTest
 * @property {() => void} clearHistory
 * @property {() => boolean} soundOn
 */

/** @type {Record<string, string>} */
const TYPE_LABELS = {
  anchor: "anchor",
  charclass: "class",
  class: "class",
  literal: "literal",
  "group-open": "group",
  "group-close": "group end",
  quantifier: "repeat",
  alternation: "either or",
  backreference: "back-reference",
  property: "Unicode property",
  unknown: "not explained",
};

/** @param {RegexDeps} deps */
export function initRegexView(deps) {
  const patternInput = /** @type {HTMLInputElement} */ (byId("pattern"));
  const sampleInput = /** @type {HTMLTextAreaElement} */ (byId("sample"));
  const replacementInput = /** @type {HTMLInputElement} */ (byId("replacement"));
  const starter = /** @type {HTMLSelectElement} */ (byId("regex-starter"));
  const flagBoxes = /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll("#flags input[type=checkbox]")]);
  const matchCount = byId("match-count");
  const matchWord = byId("match-word");
  const statusLine = byId("result-status");
  const timing = byId("timing");
  const riskChip = byId("risk-chip");
  const riskNote = byId("risk-note");
  const limitNote = byId("limit-msg");
  const patternError = byId("pattern-error");
  const timeline = byId("timeline");
  const highlight = byId("highlight");
  const tableBody = byId("matches-body");
  const matchesEmpty = byId("matches-empty");
  const replaceOutput = byId("replace-output");
  const replaceCount = byId("replace-count");
  const explainList = byId("explain");
  const explainSummary = byId("explain-summary");
  const explainPattern = byId("explain-pattern");
  const historyList = byId("history");
  const historyEmpty = byId("history-empty");
  const results = byId("regex-results");
  const fxLayer = document.getElementById("fx-layer");

  let runSeq = 0;
  let celebrated = false;
  /** @type {number | undefined} */
  let refreshTimer;
  /** @type {number | undefined} */
  let recordTimer;
  /** @type {{ pattern: string, flags: string, text: string } | null} */
  let pendingRecord = null;

  REGEX_STARTERS.forEach((s, i) => {
    starter.append(h("option", { text: s.title, attrs: { value: String(i) } }));
  });

  const readFlags = () => flagBoxes.filter((b) => b.checked).map((b) => b.value).join("");

  /** @param {string} flags */
  const setFlags = (flags) => {
    for (const box of flagBoxes) {
      box.checked = flags.includes(box.value);
    }
  };

  /** @param {string} state @param {string} word */
  const setStatus = (state, word) => {
    statusLine.dataset.state = state;
    matchWord.textContent = word;
  };

  /** @param {string | null} message null hides the note */
  const setEmptyNote = (message) => {
    matchesEmpty.hidden = message === null;
    matchesEmpty.textContent = message ?? "";
  };

  const scheduleRefresh = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => void refresh(), 120);
  };

  /** @param {{ pattern: string, flags: string, text: string }} test */
  const scheduleRecord = (test) => {
    pendingRecord = test;
    window.clearTimeout(recordTimer);
    // Only a pattern that stays put for a moment is saved, not every keystroke.
    recordTimer = window.setTimeout(() => {
      if (pendingRecord) deps.recordTest({ ...pendingRecord, at: Date.now() });
      pendingRecord = null;
      renderHistory();
    }, 1500);
  };

  patternInput.addEventListener("input", scheduleRefresh);
  sampleInput.addEventListener("input", scheduleRefresh);
  replacementInput.addEventListener("input", scheduleRefresh);
  for (const box of flagBoxes) {
    box.addEventListener("change", () => {
      setFlags(readFlags());
      scheduleRefresh();
    });
  }
  starter.addEventListener("change", () => {
    const s = REGEX_STARTERS[Number(starter.value)];
    starter.value = "";
    if (!s) return;
    patternInput.value = s.pattern;
    sampleInput.value = s.text;
    replacementInput.value = s.replacement;
    setFlags(s.flags);
    void refresh();
  });
  byId("history-clear").addEventListener("click", () => {
    deps.clearHistory();
    renderHistory();
  });

  /** @param {boolean} busy */
  function setBusy(busy) {
    results.setAttribute("aria-busy", String(busy));
    results.classList.toggle("busy", busy);
  }

  /** Runs the test on the current inputs and renders everything. */
  async function refresh() {
    const pattern = patternInput.value;
    const flags = readFlags();
    const text = sampleInput.value;
    renderExplanation(pattern);
    renderRisk(pattern);
    const seq = ++runSeq;
    if (pattern === "") {
      showEmptyPattern(text);
      return;
    }
    const flagCheck = checkFlags(flags);
    if (!flagCheck.ok) {
      showPatternError(flagCheck.message, text);
      return;
    }
    setBusy(true);
    const started = performance.now();
    const outcome = await deps.runner.run({ pattern, flags, text, replacement: replacementInput.value });
    if (seq !== runSeq || outcome.status === "superseded") return;
    setBusy(false);
    const took = Math.round(performance.now() - started);

    if (outcome.status === "timeout") return showLimit(outcome.limitMs);
    if (outcome.status === "error") return showPatternError(outcome.message, text);
    const { matches, replacement } = outcome.result;
    if (!matches.ok) return showPatternError(matches.message, text);

    limitNote.hidden = true;
    patternError.hidden = true;
    renderResults(text, matches);
    timing.textContent = `${took} ms`;
    if (replacement.ok) {
      replaceOutput.textContent = replacement.result;
      replaceCount.textContent = `${replacement.count} ${replacement.count === 1 ? "replacement" : "replacements"}`;
    } else {
      replaceOutput.textContent = replacement.message;
      replaceCount.textContent = "";
    }
    if (text !== "") scheduleRecord({ pattern, flags, text });
  }

  /**
   * @param {string} text
   * @param {ExtractResult & { ok: true }} result
   */
  function renderResults(text, result) {
    const matches = result.matches;
    countTo(matchCount, matches.length);
    const cut = result.truncated ? " (the list is capped, so only the first ones are shown)" : "";
    setStatus(matches.length ? "found" : "none", `${matches.length === 1 ? "match" : "matches"}${cut}`);
    renderHighlight(text, matches);
    renderTimeline(text.length, matches);
    renderTable(matches, text);
    if (matches.length > 0 && !celebrated) {
      celebrated = true;
      circleMark(matchCount, fxLayer);
      chime(deps.soundOn());
    }
  }

  /** @param {string} text */
  function showEmptyPattern(text) {
    setBusy(false);
    limitNote.hidden = true;
    patternError.hidden = true;
    countTo(matchCount, 0);
    setStatus("idle", "matches. Type a pattern to start.");
    timing.textContent = "";
    clear(timeline);
    clear(tableBody);
    setEmptyNote("No matches yet. Type a pattern to start.");
    renderHighlight(text, []);
    replaceOutput.textContent = text;
    replaceCount.textContent = "";
  }

  /**
   * @param {string} message
   * @param {string} text
   */
  function showPatternError(message, text) {
    setBusy(false);
    patternError.hidden = false;
    patternError.textContent = message;
    countTo(matchCount, 0);
    setStatus("error", "matches. The pattern has a problem.");
    timing.textContent = "";
    clear(timeline);
    clear(tableBody);
    setEmptyNote("Fix the pattern to see its matches.");
    renderHighlight(text, []);
    replaceOutput.textContent = "";
    replaceCount.textContent = "";
  }

  /** @param {number} limitMs */
  function showLimit(limitMs) {
    setBusy(false);
    limitNote.hidden = false;
    limitNote.textContent =
      `This pattern ran for more than ${(limitMs / 1000).toFixed(1)} seconds on this text, so the test was stopped. ` +
      "It may be suffering from catastrophic backtracking. Try a simpler pattern, remove nested repeats such as (a+)+, or use a shorter text.";
    countTo(matchCount, 0);
    setStatus("stopped", `matches (the test was stopped after ${(TIME_LIMIT_MS / 1000).toFixed(1)} seconds)`);
    clear(tableBody);
    clear(timeline);
    setEmptyNote("No result: the test was stopped.");
  }

  /** @param {string} pattern */
  function renderRisk(pattern) {
    const risk = findCatastrophicRisk(pattern);
    riskChip.hidden = risk === null;
    riskNote.hidden = risk === null;
    riskNote.textContent = risk ? risk.message : "";
  }

  /**
   * The text with every match wrapped in a mark. Empty matches get a thin marker.
   * @param {string} text
   * @param {Match[]} matches
   */
  function renderHighlight(text, matches) {
    clear(highlight);
    if (text === "") {
      highlight.append(h("p", { className: "empty", text: "Paste or type the text to test here." }));
      return;
    }
    let pos = 0;
    matches.forEach((m, k) => {
      if (m.index > pos) highlight.append(text.slice(pos, m.index));
      const mark = h("mark", {
        className: m.empty ? "mark mark-empty" : "mark",
        text: m.text,
        attrs: { title: m.empty ? `Empty match at position ${m.index + 1}` : `Match ${k + 1}` },
      });
      highlight.append(mark);
      enter(mark, k, 40, "pulse");
      pos = m.end;
    });
    if (pos < text.length) highlight.append(text.slice(pos));
  }

  /**
   * Where the matches sit along the text. The bars draw in from the baseline.
   * @param {number} length
   * @param {Match[]} matches
   */
  function renderTimeline(length, matches) {
    clear(timeline);
    timeline.classList.remove("drawn");
    if (length === 0 || matches.length === 0) return;
    matches.forEach((m, k) => {
      const tick = h("span", { className: "tick" });
      tick.style.setProperty("left", `${(m.index / length) * 100}%`);
      tick.style.setProperty("width", `${Math.max(0.6, ((m.end - m.index) / length) * 100)}%`);
      tick.style.setProperty("--d", `${Math.min(k * 30, 600)}ms`);
      timeline.append(tick);
    });
    void timeline.offsetWidth;
    timeline.classList.add("drawn");
  }

  /**
   * @param {Match[]} matches
   * @param {string} text
   */
  function renderTable(matches, text) {
    clear(tableBody);
    setEmptyNote(matches.length > 0 ? null : text === "" ? "Add some sample text to test the pattern." : "No matches in this text.");
    matches.forEach((m, k) => {
      // Each group is a margin note: its number (or name) in a proof ring, then its text.
      const groupItems = m.groups.map((g) => {
        const label = g.name ?? String(g.number);
        return h("li", { className: g.participated ? "group-note" : "group-note absent" }, [
          h("span", { className: label.length > 2 ? "group-no long" : "group-no", text: label }),
          h("span", { className: "visually-hidden", text: ": " }),
          h("span", { className: "group-text", text: g.participated ? `"${g.text}"` : "(did not take part)" }),
        ]);
      });
      const row = h("tr", {}, [
        h("th", { attrs: { scope: "row" }, text: String(k + 1) }),
        h("td", { text: String(m.index) }),
        h("td", {}, [m.empty ? h("span", { className: "muted", text: "(empty match)" }) : h("code", { text: m.text })]),
        h("td", {}, [groupItems.length ? h("ul", { className: "group-list" }, groupItems) : h("span", { className: "muted", text: "none" })]),
      ]);
      tableBody.append(row);
      enter(row, k, 25);
    });
  }

  /** @param {string} pattern */
  function renderExplanation(pattern) {
    clear(explainList);
    clear(explainPattern);
    if (pattern === "") {
      explainSummary.textContent = "Type a pattern and its parts will be explained here, one by one.";
      return;
    }
    const { tokens, error } = tokenize(pattern);
    const unexplained = tokens.filter((t) => t.type === "unknown").length;
    const explained = tokens.length - unexplained;
    explainSummary.textContent =
      `${explained} of ${tokens.length} parts explained` +
      (unexplained ? `. ${unexplained} ${unexplained === 1 ? "part is" : "parts are"} not explained by Patternsmith.` : ".") +
      (error ? ` Syntax problem: ${error.message}` : "");
    // The pattern typeset once with a footnote number after each part; the notes follow.
    tokens.forEach((t, k) => {
      explainPattern.append(
        h("span", { className: t.type === "unknown" ? "ann ann-unknown" : "ann" }, [
          h("span", { className: "ann-text", text: t.text }),
          h("sup", { className: "ann-no", text: String(k + 1) }),
        ]),
      );
    });
    tokens.forEach((t, k) => {
      const item = h("li", { className: `token token-${t.type}` }, [
        h("code", { className: "token-text", text: t.text }),
        h("span", { className: "token-type", text: TYPE_LABELS[t.type] ?? t.type }),
        h("span", { className: "token-note", text: t.note }),
      ]);
      item.style.setProperty("--depth", String(t.depth));
      explainList.append(item);
      enter(item, k, reducedMotion() ? 0 : 22, "slide");
    });
  }

  function renderHistory() {
    clear(historyList);
    const entries = deps.history();
    historyEmpty.hidden = entries.length > 0;
    for (const entry of entries) {
      const flags = entry.flags || "none";
      historyList.append(
        h("li", {}, [
          h("code", { text: `/${entry.pattern}/${entry.flags}` }),
          h("span", { className: "muted", text: ` ${new Date(entry.at).toLocaleString()}` }),
          h("button", {
            className: "history-load",
            text: "Load",
            attrs: { type: "button", "aria-label": `Load pattern ${entry.pattern}, flags ${flags}` },
            on: {
              click: () => {
                patternInput.value = entry.pattern;
                sampleInput.value = entry.text;
                setFlags(entry.flags);
                void refresh();
              },
            },
          }),
        ]),
      );
    }
  }

  /**
   * Shows the most recent saved test, or the first starter when there is none.
   */
  function start() {
    const last = deps.history()[0];
    const s = REGEX_STARTERS[0];
    patternInput.value = last ? last.pattern : s.pattern;
    sampleInput.value = last ? last.text : s.text;
    replacementInput.value = last ? replacementInput.value : s.replacement;
    setFlags(last ? last.flags : s.flags);
    renderHistory();
    void refresh();
  }

  return { start, renderHistory, refresh };
}
