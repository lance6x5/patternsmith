/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Browser tests without npm: launches the installed Chrome or Edge headless,
// drives it over the DevTools Protocol with Node's built-in WebSocket, and
// runs the suites in tests/browser/.
//   node scripts/test-browser.mjs
// Set CHROME_PATH to use a specific browser.
//
// The suites run the app at the site root and under /patternsmith/ (as on
// GitHub Pages). They fail on any 404, any console error, and any request
// that leaves the app's own address. Real mouse and keyboard input reaches the
// page: a test asks for it through window.patternsmithDrive, and this runner
// sends it with Input.dispatchMouseEvent, Input.insertText and
// Input.dispatchKeyEvent.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, startServer } from "./serve.mjs";

const TIMEOUT_MS = 90_000;
const BRIDGE = "patternsmithDrive";

/**
 * Each suite runs its steps in order. Between steps the page is reloaded, so a
 * step can check what was saved. "offline" stops the server after the first
 * step and reloads from the service worker's cache alone.
 * @type {{ name: string, base: string, steps: string[], offline?: string }[]}
 */
const SUITES = [
  {
    name: "app at the site root",
    base: "/",
    steps: ["tests/browser/app.test.js", "tests/browser/app-reloaded.test.js"],
  },
  {
    name: "app under /patternsmith/",
    base: "/patternsmith/",
    steps: ["tests/browser/app.test.js", "tests/browser/app-reloaded.test.js"],
  },
  {
    name: "offline after the first visit",
    base: "/patternsmith/",
    steps: ["tests/browser/app.test.js"],
    offline: "tests/browser/offline.test.js",
  },
];

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(/** @type {string} */ (p)));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  return /** @type {string} */ (found);
}

class Cdp {
  /** @param {string} wsUrl */
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    return new Cdp(ws);
  }

  /** @param {WebSocket} ws */
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void }>} */
    this.pending = new Map();
    /** @type {((msg: any) => void)[]} */
    this.listeners = [];
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = /** @type {any} */ (this.pending.get(msg.id));
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else {
        for (const l of this.listeners) l(msg);
      }
    });
  }

  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  /** @param {string} expression */
  async evaluate(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  close() {
    this.ws.close();
  }
}

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Carries out one input request from the page with real CDP input events.
 * @param {Cdp} cdp
 * @param {{ id: number, type: "click" | "text" | "key", selector?: string, text?: string, replace?: boolean, key?: string }} req
 */
async function drive(cdp, req) {
  let ok = true;
  try {
    if (req.selector) {
      const point = await cdp.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(req.selector)});
        if (!el) return null;
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!point) throw new Error(`no element ${req.selector}`);
      if (req.type === "click" || req.type === "text") {
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
          await cdp.send("Input.dispatchMouseEvent", {
            type,
            x: point.x,
            y: point.y,
            button: type === "mouseMoved" ? "none" : "left",
            clickCount: 1,
          });
        }
      }
    }
    if (req.type === "text") {
      if (req.replace) {
        await cdp.evaluate(`document.querySelector(${JSON.stringify(req.selector)}).select()`);
      }
      await cdp.send("Input.insertText", { text: req.text ?? "" });
    }
    if (req.type === "key") {
      const code = req.key === "Enter" ? { windowsVirtualKeyCode: 13, code: "Enter" } : { windowsVirtualKeyCode: 0, code: req.key ?? "" };
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: req.key, ...code });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: req.key, ...code });
    }
  } catch {
    ok = false;
  }
  await cdp.evaluate(`window.__driveDone && window.__driveDone(${req.id}, ${ok})`).catch(() => {});
}

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "patternsmith-test-"));
  const browserPath = findBrowser();
  const browser = spawn(
    browserPath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-sync",
      "--disable-background-networking",
      "--disable-component-update",
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Browser didn't start")), TIMEOUT_MS);
    browser.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    browser.once("exit", (code) => reject(new Error(`Browser exited (${code})`)));
  });
  const debugPort = new URL(wsUrl).port;

  let failed = 0;
  let passed = 0;
  try {
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const page = targets.find((t) => t.type === "page");
    const cdp = await Cdp.connect(page.webSocketDebuggerUrl);
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");
    await cdp.send("Network.enable");
    await cdp.send("Runtime.addBinding", { name: BRIDGE });

    /** @type {string[]} */
    const problems = [];
    /** @type {string} */
    let origin = "";
    cdp.listeners.push((msg) => {
      if (msg.method === "Runtime.bindingCalled" && msg.params.name === BRIDGE) {
        drive(cdp, JSON.parse(msg.params.payload));
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        problems.push(msg.params.exceptionDetails.exception?.description ?? "exception");
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        problems.push(msg.params.args.map((/** @type {any} */ a) => a.value ?? a.description).join(" "));
      }
      if (msg.method === "Network.requestWillBeSent") {
        const url = String(msg.params.request.url);
        if (origin && !url.startsWith(origin) && !url.startsWith("data:") && !url.startsWith("blob:")) {
          problems.push(`request outside the app: ${url}`);
        }
      }
      if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) {
        problems.push(`HTTP ${msg.params.response.status} for ${msg.params.response.url}`);
      }
      if (msg.method === "Network.loadingFailed" && origin) {
        problems.push(`request failed: ${msg.params.errorText}`);
      }
    });

    console.log(`Browser: ${browserPath}`);
    for (const suite of SUITES) {
      problems.length = 0;
      /** @type {{ name: string, ok: boolean, detail?: string }[]} */
      const results = [];
      const server = await startServer({ port: 0, base: suite.base });
      const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
      origin = `http://127.0.0.1:${port}`;
      const url = origin + suite.base;
      const deadline = () => Date.now() + TIMEOUT_MS;
      const loaded = `document.readyState === "complete" && location.href.startsWith(${JSON.stringify(origin)})`;
      /** @param {number} until */
      const waitLoaded = async (until) => {
        while (!(await cdp.evaluate(loaded).catch(() => false))) {
          if (Date.now() > until) throw new Error("page didn't load");
          await sleep(100);
        }
      };
      try {
        await cdp.send("Emulation.clearDeviceMetricsOverride");
        await cdp.send("Page.navigate", { url });
        await waitLoaded(deadline());
        for (const [i, step] of suite.steps.entries()) {
          if (i > 0) {
            await cdp.send("Page.reload", { ignoreCache: true });
            await sleep(300);
            await waitLoaded(deadline());
          }
          results.push(...(await runStep(cdp, step)));
        }
        if (suite.offline) {
          // Wait until the service worker controls the page, then take the server away.
          const controlled = Date.now() + 15_000;
          while (!(await cdp.evaluate("!!navigator.serviceWorker.controller").catch(() => false))) {
            if (Date.now() > controlled) throw new Error("the service worker never took control");
            await sleep(150);
          }
          server.closeAllConnections();
          await new Promise((r) => server.close(r));
          const down = await fetch(url).then(() => false, () => true);
          results.push({ name: "the local server is stopped", ok: down });
          problems.length = 0; // the failed fetches are expected now; console errors are still checked below
          await cdp.send("Page.reload", { ignoreCache: false });
          await sleep(300);
          await waitLoaded(deadline());
          results.push(...(await runStep(cdp, suite.offline)));
        }
      } catch (err) {
        results.push({ name: "suite ran to the end", ok: false, detail: err instanceof Error ? err.message : String(err) });
      } finally {
        if (server.listening) {
          server.closeAllConnections();
          await new Promise((r) => server.close(r));
        }
      }
      console.log(`\n${suite.name}`);
      for (const r of results) {
        console.log(`  ${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
        r.ok ? passed++ : failed++;
      }
      for (const p of problems) {
        console.log(`  FAIL ${p}`);
        failed++;
      }
      origin = "";
    }
    cdp.close();
  } finally {
    const exited = new Promise((r) => browser.once("exit", r));
    browser.kill();
    await Promise.race([exited, sleep(5000)]);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;

  /**
   * Runs one test file inside the page and returns its results.
   * @param {Cdp} c
   * @param {string} file
   */
  async function runStep(c, file) {
    const source = fs.readFileSync(path.join(ROOT, file), "utf8");
    try {
      const out = await c.evaluate(source);
      return Array.isArray(out) ? out : [{ name: `${file} returned results`, ok: false }];
    } catch (err) {
      return [{ name: `${file} ran to the end`, ok: false, detail: err instanceof Error ? err.message : String(err) }];
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
