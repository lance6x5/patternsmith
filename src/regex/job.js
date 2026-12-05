/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// One unit of work for the matching worker: find every match and compute the
// replacement preview in a single call.
import { extractMatches, replacePreview } from "./matcher.js";

/**
 * @typedef {object} JobSpec
 * @property {string} pattern
 * @property {string} flags
 * @property {string} text
 * @property {string} replacement
 */
/** @typedef {JobSpec & { id: number }} JobMessage */
/**
 * @typedef {object} JobResult
 * @property {import("./matcher.js").ExtractResult} matches
 * @property {import("./matcher.js").ReplaceResult} replacement
 */

/**
 * @param {JobSpec} job
 * @returns {JobResult}
 */
export function runJob(job) {
  return {
    matches: extractMatches(job.pattern, job.flags, job.text),
    replacement: replacePreview(job.pattern, job.flags, job.text, job.replacement),
  };
}
