/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import { runJob } from "../../src/regex/job.js";
import { MatchRunner } from "../../src/regex/runner.js";

/**
 * A stand-in for the Worker. "answer" decides what it does with each job:
 * "run" answers with the real job result, "hang" never answers, and
 * "error" reports a failure.
 * @param {"run" | "hang" | "error"} mode
 */
function fakeWorkerFactory(mode) {
  const made = { count: 0, terminated: 0 };
  const create = () => {
    made.count++;
    /** @type {any} */
    const worker = {
      onmessage: null,
      onerror: null,
      terminate() {
        made.terminated++;
      },
      postMessage(/** @type {any} */ job) {
        if (mode === "hang") return;
        if (mode === "error") {
          queueMicrotask(() => worker.onerror?.({ message: "boom" }));
          return;
        }
        const result = runJob(job);
        queueMicrotask(() => worker.onmessage?.({ data: { id: job.id, result } }));
      },
    };
    return worker;
  };
  return { create, made };
}

test("a finished job returns its matches and the replacement preview", async () => {
  const { create, made } = fakeWorkerFactory("run");
  const runner = new MatchRunner({ limitMs: 1000, createWorker: create });
  const outcome = await runner.run({ pattern: "(\\d+)", flags: "g", text: "a1 b22", replacement: "[$1]" });
  assert.equal(outcome.status, "ok");
  if (outcome.status !== "ok") return;
  assert.equal(outcome.result.matches.ok && outcome.result.matches.matches.length, 2);
  assert.equal(outcome.result.replacement.ok && outcome.result.replacement.result, "a[1] b[22]");
  assert.equal(made.count, 1, "one worker serves several jobs");
});

test("a job that never answers is stopped at the limit and reported as a timeout", async () => {
  const { create, made } = fakeWorkerFactory("hang");
  const runner = new MatchRunner({ limitMs: 30, createWorker: create });
  const started = Date.now();
  const outcome = await runner.run({ pattern: "a", flags: "", text: "a", replacement: "" });
  assert.deepEqual(outcome, { status: "timeout", limitMs: 30 });
  assert.ok(Date.now() - started >= 25, "waited for the limit");
  assert.equal(made.terminated, 1, "the stuck worker was terminated");
});

test("after a timeout the next job gets a fresh worker", async () => {
  let call = 0;
  const hang = fakeWorkerFactory("hang").create;
  const run = fakeWorkerFactory("run").create;
  const runner = new MatchRunner({ limitMs: 20, createWorker: () => (call++ === 0 ? hang() : run()) });
  assert.equal((await runner.run({ pattern: "a", flags: "", text: "a", replacement: "" })).status, "timeout");
  const second = await runner.run({ pattern: "a", flags: "", text: "a", replacement: "" });
  assert.equal(second.status, "ok");
  assert.equal(call, 2);
});

test("a new job supersedes the one still running", async () => {
  const hang = fakeWorkerFactory("hang");
  const run = fakeWorkerFactory("run");
  let made = 0;
  const runner = new MatchRunner({
    limitMs: 5000,
    createWorker: () => {
      made++;
      return made === 1 ? hang.create() : run.create();
    },
  });
  const first = runner.run({ pattern: "a", flags: "", text: "a", replacement: "" });
  const second = await runner.run({ pattern: "b", flags: "", text: "b", replacement: "" });
  assert.equal((await first).status, "superseded");
  assert.equal(second.status, "ok");
});

test("a worker error is reported with its message", async () => {
  const { create } = fakeWorkerFactory("error");
  const runner = new MatchRunner({ limitMs: 1000, createWorker: create });
  const outcome = await runner.run({ pattern: "a", flags: "", text: "a", replacement: "" });
  assert.deepEqual(outcome, { status: "error", message: "boom" });
});

test("a missing Worker is reported as an error, not thrown", async () => {
  const runner = new MatchRunner({
    limitMs: 1000,
    createWorker: () => {
      throw new Error("Workers are not available here.");
    },
  });
  const outcome = await runner.run({ pattern: "a", flags: "", text: "a", replacement: "" });
  assert.deepEqual(outcome, { status: "error", message: "Workers are not available here." });
});
