/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Main-thread side of matching: sends jobs to the worker and stops it when a
// run goes past the time limit. A new job supersedes the one still running.
import { createWatchdog } from "./timeout.js";

/** How long one match run may take before it is stopped, in milliseconds. */
export const TIME_LIMIT_MS = 1500;

/**
 * @typedef {{ status: "ok", result: import("./job.js").JobResult }
 *   | { status: "timeout", limitMs: number }
 *   | { status: "error", message: string }
 *   | { status: "superseded" }} Outcome
 */

/** @type {import("./timeout.js").Clock} */
const realClock = {
  now: () => performance.now(),
  setTimer: (callback, ms) => setTimeout(callback, ms),
  clearTimer: (handle) => clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (handle)),
};

export class MatchRunner {
  /**
   * @param {{ limitMs?: number, createWorker?: () => Worker }} [options]
   */
  constructor({ limitMs = TIME_LIMIT_MS, createWorker = () => new Worker(new URL("./worker.js", import.meta.url), { type: "module" }) } = {}) {
    this.limitMs = limitMs;
    this.createWorker = createWorker;
    /** @type {Worker | null} */
    this.worker = null;
    /** @type {{ cancel: () => void } | null} */
    this.pending = null;
    this.sequence = 0;
  }

  /**
   * @param {import("./job.js").JobSpec} job
   * @returns {Promise<Outcome>}
   */
  run(job) {
    if (this.pending) this.pending.cancel();
    const id = ++this.sequence;
    let worker;
    try {
      worker = this.worker ?? (this.worker = this.createWorker());
    } catch (err) {
      return Promise.resolve({ status: "error", message: err instanceof Error ? err.message : String(err) });
    }
    return new Promise((resolve) => {
      let done = false;
      /** @param {Outcome} outcome */
      const settle = (outcome) => {
        if (done) return;
        done = true;
        if (this.pending === entry) this.pending = null;
        resolve(outcome);
      };
      const watchdog = createWatchdog({
        limitMs: this.limitMs,
        clock: realClock,
        onTimeout: () => {
          this.discard();
          settle({ status: "timeout", limitMs: this.limitMs });
        },
      });
      const entry = {
        cancel: () => {
          watchdog.finish();
          this.discard();
          settle({ status: "superseded" });
        },
      };
      this.pending = entry;
      worker.onmessage = (/** @type {MessageEvent} */ event) => {
        const data = event.data;
        if (data.id !== id) return;
        watchdog.finish();
        if (data.error !== undefined) settle({ status: "error", message: String(data.error) });
        else settle({ status: "ok", result: data.result });
      };
      worker.onerror = (/** @type {ErrorEvent} */ event) => {
        watchdog.finish();
        this.discard();
        settle({ status: "error", message: event.message || "The matcher stopped unexpectedly." });
      };
      watchdog.start();
      worker.postMessage({ id, ...job });
    });
  }

  /** Stops the worker; the next run starts a fresh one. */
  discard() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }
}
