/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Step 1 of the browser suites: the main flows, driven by real mouse and keyboard input.
// The runner (scripts/test-browser.mjs) evaluates this file in the page and reads the result array.
(async () => {
  /** @type {{ name: string, ok: boolean, detail?: string }[]} */
  const results = [];
  /** @param {string} name @param {unknown} ok @param {string} [detail] */
  const check = (name, ok, detail) => {
    results.push({ name, ok: Boolean(ok), ...(detail ? { detail } : {}) });
  };
  /** @param {number} ms */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Polls until the condition holds or the time runs out. @param {() => boolean} fn @param {number} [ms] */
  const until = async (fn, ms = 6000) => {
    const end = Date.now() + ms;
    for (;;) {
      if (fn()) return true;
      if (Date.now() > end) return false;
      await wait(60);
    }
  };
  /** @param {string} sel */
  const q = (sel) => /** @type {HTMLElement | null} */ (document.querySelector(sel));
  /** @param {string} sel */
  const text = (sel) => (q(sel)?.textContent ?? "").trim();
  /** @param {string} sel */
  const visible = (sel) => {
    const el = q(sel);
    return Boolean(el && !el.hidden && el.offsetParent !== null);
  };

  // Input that goes through the browser, not through script.
  /** @type {Map<number, (ok: boolean) => void>} */
  const pending = new Map();
  let seq = 0;
  /** @type {any} */ (window).__driveDone = (/** @type {number} */ id, /** @type {boolean} */ ok) => {
    const done = pending.get(id);
    pending.delete(id);
    if (done) done(ok);
  };
  /** @param {Record<string, unknown>} action */
  const drive = (action) =>
    new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, resolve);
      /** @type {any} */ (window).patternsmithDrive(JSON.stringify({ id, ...action }));
    });
  /** @param {string} selector @param {string} value */
  const typeInto = (selector, value) => drive({ type: "text", selector, text: value, replace: true });
  /** @param {string} selector */
  const clickOn = (selector) => drive({ type: "click", selector });

  // ----- first visit -----
  check("the page title is Patternsmith", document.title === "Patternsmith");
  check("the regex tester is shown first", visible("#view-regex") && !visible("#view-json"));
  check("the first starter pattern is loaded", (q("#pattern")?.value ?? "").length > 0);
  check("the match counter is on screen", /^\d+$/.test(text("#match-count")));
  check("the explanation lists the parts", document.querySelectorAll("#explain li").length > 0);

  // ----- regex: typing, matches, table, highlight -----
  check("typing (real input) changes the pattern", await typeInto("#pattern", "(\\d{4})-(\\d{2})"));
  check("typing (real input) changes the text", await typeInto("#sample", "Dates: 2026-12 and 2027-01."));
  const marked = () => [...document.querySelectorAll("#highlight mark")].map((m) => m.textContent).join(",");
  check("two matches are counted", await until(() => text("#match-count") === "2" && marked() === "2026-12,2027-01"));
  check("each match is highlighted", marked() === "2026-12,2027-01", marked());
  check("the match table has a row per match", await until(() => document.querySelectorAll("#matches-body tr").length === 2 && /2027-01/.test(text("#matches-body"))));
  check("the table shows the capture groups", /1: "2026"/.test(text("#matches-body")) && /2: "12"/.test(text("#matches-body")));
  check("the explanation marks the groups", q("#explain .token-group-open") !== null);

  // ----- replace preview -----
  check("typing a replacement (real input) works", await typeInto("#replacement", "$2/$1"));
  check(
    "the replacement preview uses $1 and $2",
    await until(() => text("#replace-output") === "Dates: 12/2026 and 01/2027."),
  );

  // ----- flags -----
  await clickOn('#flags input[value="i"]');
  check("a flag can be switched on with a click", q('#flags input[value="i"]')?.checked === true);
  await clickOn('#flags input[value="i"]');
  check("and switched off again", q('#flags input[value="i"]')?.checked === false);

  // ----- invalid pattern -----
  await typeInto("#pattern", "(abc");
  check("an invalid pattern shows a friendly message", await until(() => visible("#pattern-error")));
  check("the message names the problem", /Unterminated/.test(text("#pattern-error")), text("#pattern-error"));
  await typeInto("#pattern", "(\\d{4})-(\\d{2})");
  check("fixing the pattern clears the message", await until(() => !visible("#pattern-error") && text("#match-count") === "2"));

  // Let the history save this test (it is saved once the pattern has been still for a moment).
  await wait(1800);

  // ----- catastrophic backtracking: the page must stay responsive -----
  await typeInto("#sample", "a".repeat(36) + "!");
  await typeInto("#pattern", "(a+)+b");
  check("the nested-repeat warning shows", await until(() => visible("#risk-chip") && visible("#risk-note")));
  check("the time limit message appears", await until(() => visible("#limit-msg"), 8000));
  check("the time limit message says the test was stopped", /stopped/.test(text("#limit-msg")));
  check("the page still responds while the pattern was stopped", (await clickOn("#tab-json")) === true && visible("#view-json"));
  await clickOn("#tab-regex");
  check("back on the regex tester", visible("#view-regex"));
  await typeInto("#sample", "Dates: 2026-12 and 2027-01.");
  await typeInto("#pattern", "(\\d{4})-(\\d{2})");
  check("the matches come back after the stopped test", await until(() => text("#match-count") === "2"));
  await wait(1800); // save the restored test

  // ----- JSON: errors with line and column -----
  await clickOn("#tab-json");
  check("the JSON tool opens", visible("#view-json") && !visible("#view-regex"));
  check("the URL records the tool", location.hash === "#json");
  await typeInto("#json-input", '{"a": 1,}');
  check(
    "a trailing comma is reported with its line and column",
    await until(() => /Line 1, column 9/.test(text("#json-message"))),
    text("#json-message"),
  );
  check("the caret points at the problem", visible("#json-caret") && /\^/.test(text("#json-caret")));

  await typeInto("#json-input", '{"items":[1,2,{"ok":true}]}');
  check("valid JSON is confirmed", await until(() => /Valid JSON/.test(text("#json-message"))));
  check("the value count counts up to 6", await until(() => text("#json-count") === "6"));
  check("the tree shows one row per visible value", await until(() => document.querySelectorAll("#json-tree > li").length === 6));

  await clickOn("#json-format");
  check("format indents with two spaces", text("#json-output").includes('"items": ['));
  await clickOn("#json-minify");
  check("minify puts the document on one line", text("#json-output") === '{"items":[1,2,{"ok":true}]}');

  // Collapse the array with a real click on its toggle.
  await clickOn('#json-tree li:nth-child(2) .twisty');
  check("collapsing a node hides its children", await until(() => document.querySelectorAll("#json-tree > li").length === 2));
  await typeInto("#path-query", "items[2].ok");
  check("a path query finds the value", await until(() => /true/.test(text("#path-result"))), text("#path-result"));
  check("the found value is highlighted in the tree", await until(() => q("#json-tree li.hit") !== null));
  await typeInto("#path-query", "items[9]");
  check("a missing path explains why", await until(() => /does not exist/.test(text("#path-result"))));

  // ----- theme and sound, remembered -----
  const before = document.documentElement.dataset.theme;
  await clickOn("#theme-toggle");
  check("the theme toggle switches the palette", document.documentElement.dataset.theme !== before);
  check("the theme is saved", JSON.parse(localStorage.getItem("patternsmith.state") ?? "{}").theme === document.documentElement.dataset.theme);
  await clickOn("#sound-toggle");
  check("sound can be switched on", q("#sound-toggle")?.getAttribute("aria-pressed") === "true");

  // ----- history saved and shown -----
  await clickOn("#tab-regex");
  check("history lists the saved tests", await until(() => document.querySelectorAll("#history li").length >= 1));
  check("nothing overflows sideways at this width", document.documentElement.scrollWidth <= window.innerWidth + 1);

  return results;
})();
