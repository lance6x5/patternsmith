/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The time limit for a match run, as a small state machine with an injected
// clock, so the logic can be tested without real waiting.

/**
 * @typedef {object} Clock
 * @property {() => number} now milliseconds
 * @property {(callback: () => void, ms: number) => unknown} setTimer
 * @property {(handle: unknown) => void} clearTimer
 */
/** @typedef {"idle" | "running" | "done" | "timeout"} WatchState */

/**
 * @param {{ limitMs: number, clock: Clock, onTimeout: (elapsedMs: number) => void }} options
 */
export function createWatchdog({ limitMs, clock, onTimeout }) {
  /** @type {WatchState} */
  let state = "idle";
  let startedAt = 0;
  /** @type {unknown} */
  let handle = null;

  const cancelTimer = () => {
    if (handle !== null) clock.clearTimer(handle);
    handle = null;
  };

  /** @param {number} ms */
  const schedule = (ms) => {
    handle = clock.setTimer(check, ms);
  };

  /** The timer fired: decide whether the limit has really passed by the clock. */
  function check() {
    handle = null;
    if (state !== "running") return;
    const elapsed = clock.now() - startedAt;
    if (elapsed >= limitMs) {
      state = "timeout";
      onTimeout(elapsed);
    } else {
      // The timer fired early (the clock moved less than expected): wait for the rest.
      schedule(limitMs - elapsed);
    }
  }

  return {
    start() {
      cancelTimer();
      startedAt = clock.now();
      state = "running";
      schedule(limitMs);
    },
    /** The run completed in time (or was superseded). Returns the final state. */
    finish() {
      if (state === "running") state = "done";
      cancelTimer();
      return { state, elapsed: clock.now() - startedAt };
    },
    /** @returns {WatchState} */
    get state() {
      return state;
    },
  };
}
