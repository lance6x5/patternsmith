/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { createWatchdog } from "../../src/regex/timeout.js";

/**
 * A clock the test moves by hand. Timers fire only when the test calls fire().
 */
function fakeClock() {
  let time = 0;
  /** @type {{ at: number, callback: () => void, cleared: boolean }[]} */
  const timers = [];
  return {
    clock: {
      now: () => time,
      setTimer: (/** @type {() => void} */ callback, /** @type {number} */ ms) => {
        const timer = { at: time + ms, callback, cleared: false };
        timers.push(timer);
        return timer;
      },
      clearTimer: (/** @type {any} */ handle) => {
        handle.cleared = true;
      },
    },
    /** @param {number} ms */
    advance(ms) {
      time += ms;
    },
    /** Fires every live timer whose due time has passed. */
    fire() {
      for (const t of timers) {
        if (!t.cleared && t.at <= time) {
          t.cleared = true;
          t.callback();
        }
      }
    },
    liveTimers: () => timers.filter((t) => !t.cleared).length,
  };
}

test("a run that finishes inside the limit never reports a timeout", () => {
  const f = fakeClock();
  let timedOut = false;
  const dog = createWatchdog({ limitMs: 1500, clock: f.clock, onTimeout: () => (timedOut = true) });
  dog.start();
  f.advance(400);
  const done = dog.finish();
  f.advance(5000);
  f.fire();
  assert.equal(timedOut, false);
  assert.equal(done.state, "done");
  assert.equal(done.elapsed, 400);
  assert.equal(f.liveTimers(), 0, "the timer is cleared when the run finishes");
});

test("a run that passes the limit is reported with the elapsed time", () => {
  const f = fakeClock();
  /** @type {number[]} */
  const reports = [];
  const dog = createWatchdog({ limitMs: 1500, clock: f.clock, onTimeout: (elapsed) => reports.push(elapsed) });
  dog.start();
  f.advance(1500);
  f.fire();
  assert.deepEqual(reports, [1500]);
  assert.equal(dog.state, "timeout");
  // A late answer from the worker does not change the outcome.
  assert.equal(dog.finish().state, "timeout");
});

test("a timer that fires early waits for the rest of the limit instead of firing", () => {
  const f = fakeClock();
  let timedOut = 0;
  const dog = createWatchdog({ limitMs: 1000, clock: f.clock, onTimeout: () => timedOut++ });
  dog.start();
  // The timer was due at 1000, but the clock only moved 600 by then.
  f.advance(600);
  f.fire();
  assert.equal(timedOut, 0);
  assert.equal(dog.state, "running");
  assert.equal(f.liveTimers(), 1, "a new timer covers the remaining 400 ms");
  f.advance(400);
  f.fire();
  assert.equal(timedOut, 1);
});

test("a timer that fires very late still reports the real elapsed time", () => {
  const f = fakeClock();
  /** @type {number[]} */
  const reports = [];
  const dog = createWatchdog({ limitMs: 200, clock: f.clock, onTimeout: (elapsed) => reports.push(elapsed) });
  dog.start();
  f.advance(9000);
  f.fire();
  assert.deepEqual(reports, [9000]);
});

test("starting again restarts the clock and drops the old timer", () => {
  const f = fakeClock();
  let timedOut = 0;
  const dog = createWatchdog({ limitMs: 100, clock: f.clock, onTimeout: () => timedOut++ });
  dog.start();
  f.advance(90);
  dog.start();
  assert.equal(f.liveTimers(), 1);
  f.advance(90);
  f.fire();
  assert.equal(timedOut, 0, "the second run has only been going for 90 ms");
  f.advance(10);
  f.fire();
  assert.equal(timedOut, 1);
});

test("finishing before the start is harmless", () => {
  const f = fakeClock();
  const dog = createWatchdog({ limitMs: 100, clock: f.clock, onTimeout: () => assert.fail("no timeout expected") });
  assert.equal(dog.finish().state, "idle");
});
