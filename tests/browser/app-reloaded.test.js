/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Step 2 of the browser suites: after a reload, what was saved on this device is still there.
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
  /** @param {string} sel */
  const q = (sel) => /** @type {HTMLInputElement | null} */ (document.querySelector(sel));
  /** @param {string} sel */
  const visible = (sel) => {
    const el = q(sel);
    return Boolean(el && !el.hidden && el.offsetParent !== null);
  };

  const saved = JSON.parse(localStorage.getItem("patternsmith.state") ?? "null");
  check("the state is saved under one versioned key", saved !== null && saved.version === 1);
  check("the saved theme is applied after reload", document.documentElement.dataset.theme === saved?.theme);
  check("the sound choice is remembered", q("#sound-toggle")?.getAttribute("aria-pressed") === "true");
  check("the history is still there", await until(() => document.querySelectorAll("#history li").length >= 1));
  check("the last saved test is restored into the tester", q("#pattern")?.value === "(\\d{4})-(\\d{2})", q("#pattern")?.value);
  check("the restored test shows its matches", await until(() => document.querySelectorAll("#highlight mark").length === 2));
  check("the view opens where it was (regex)", visible("#view-regex") && !visible("#view-json"));
  check("the theme button offers the other theme", q("#theme-toggle")?.textContent?.trim() === (saved?.theme === "dark" ? "Light theme" : "Dark theme"));
  check("the layout fits this width", document.documentElement.scrollWidth <= window.innerWidth + 1);
  return results;
})();
