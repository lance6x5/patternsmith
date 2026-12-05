/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Web Worker entry: runs one matching job at a time, off the main thread, so
// the page stays responsive while a pattern runs. The main thread stops the
// worker if it runs past the time limit (see runner.js).
import { runJob } from "./job.js";

/** @type {any} */ (self).onmessage = (/** @type {MessageEvent} */ event) => {
  const job = /** @type {import("./job.js").JobMessage} */ (event.data);
  try {
    /** @type {any} */ (self).postMessage({ id: job.id, result: runJob(job) });
  } catch (err) {
    /** @type {any} */ (self).postMessage({ id: job.id, error: err instanceof Error ? err.message : String(err) });
  }
};
