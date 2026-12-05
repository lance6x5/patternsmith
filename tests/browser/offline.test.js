/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Offline step: the local server has been stopped, and the page was reloaded from the
// service worker's cache. The tools must still work.
(async () => {
  /** @type {{ name: string, ok: boolean, detail?: string }[]} */
  const results = [];
  /** @param {string} name @param {unknown} ok @param {string} [detail] */
  const check = (name, ok, detail) => {
    results.push({ name, ok: Boolean(ok), ...(detail ? { detail } : {}) });
  };
  /** @param {number} ms */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** @param {() => boolean} fn @param {number} [ms] */
  const until = async (fn, ms = 6000) => {
    const end = Date.now() + ms;
    for (;;) {
      if (fn()) return true;
      if (Date.now() > end) return false;
      await wait(60);
    }
  };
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
  /** @param {string} sel */
  const text = (sel) => (/** @type {HTMLElement | null} */ (document.querySelector(sel))?.textContent ?? "").trim();

  check("the page loads with no connection", document.title === "Patternsmith" && document.querySelector("#view-regex") !== null);
  check("the saved history is still there", document.querySelectorAll("#history li").length >= 1);
  await drive({ type: "text", selector: "#pattern", replace: true, text: "\\d+" });
  check("the regex tester still matches offline", await until(() => document.querySelectorAll("#highlight mark").length > 0), text("#match-count"));
  await drive({ type: "click", selector: "#tab-json" });
  await drive({ type: "text", selector: "#json-input", replace: true, text: '{"offline": true}' });
  check("the JSON tool still validates offline", await until(() => /Valid JSON/.test(text("#json-message"))));
  return results;
})();
