/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Motion and sound helpers. Everything here checks the reduced-motion setting
// first, and shows final values straight away when motion is off.

/** @returns {boolean} */
export function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** @type {WeakMap<Element, number>} */
const counterRuns = new WeakMap();

/**
 * Counts an element's number up (or down) to a new value. The element keeps the
 * last value in data-value, so a change animates from where it was.
 * @param {HTMLElement} el
 * @param {number} to
 */
export function countTo(el, to) {
  const from = Number(el.dataset.value ?? "0");
  el.dataset.value = String(to);
  const run = (counterRuns.get(el) ?? 0) + 1;
  counterRuns.set(el, run);
  if (reducedMotion() || from === to || !Number.isFinite(from)) {
    el.textContent = String(to);
    return;
  }
  const t0 = performance.now();
  const duration = 480;
  /** @param {number} now */
  const frame = (now) => {
    if (counterRuns.get(el) !== run) return;
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - (1 - p) ** 3;
    el.textContent = String(Math.round(from + (to - from) * eased));
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/**
 * Plays an entrance animation (a CSS class) on an element, delayed by its place in the list.
 * @param {HTMLElement} el
 * @param {number} index
 * @param {number} [step] milliseconds between items
 * @param {string} [className] the CSS animation class to play
 */
export function enter(el, index, step = 35, className = "enter") {
  el.classList.remove(className);
  el.style.setProperty("--d", `${Math.min(index * step, 700)}ms`);
  // Restart the animation even when the class was already there.
  void el.offsetWidth;
  el.classList.add(className);
}

/**
 * An editor's ring: a red pen circle drawn once around an element, then lifted
 * away. Used for the first success of a session. Skipped when motion is reduced.
 * @param {HTMLElement} anchor
 * @param {HTMLElement | null} layer where the ring goes (position fixed, full screen)
 */
export function circleMark(anchor, layer) {
  if (!layer || reducedMotion() || typeof anchor.animate !== "function") return;
  const rect = anchor.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const NS = "http://www.w3.org/2000/svg";
  const padX = Math.max(14, rect.width * 0.35);
  const padY = Math.max(8, rect.height * 0.22);
  const ring = document.createElementNS(NS, "svg");
  ring.setAttribute("class", "proof-ring");
  ring.setAttribute("viewBox", "0 0 100 60");
  ring.setAttribute("preserveAspectRatio", "none");
  ring.style.setProperty("left", `${rect.left - padX}px`);
  ring.style.setProperty("top", `${rect.top - padY}px`);
  ring.style.setProperty("width", `${rect.width + padX * 2}px`);
  ring.style.setProperty("height", `${rect.height + padY * 2}px`);
  const stroke = document.createElementNS(NS, "path");
  // One hand-drawn loop that overshoots its start, as a pen does.
  stroke.setAttribute("d", "M78 7C58 1 22 3 8 20C-3 34 14 55 48 56C80 57 99 45 96 28C94 15 80 6 62 5");
  stroke.setAttribute("pathLength", "1");
  stroke.setAttribute("vector-effect", "non-scaling-stroke");
  ring.append(stroke);
  layer.append(ring);
  stroke.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
    duration: 520,
    easing: "cubic-bezier(.3,.6,.2,1)",
    fill: "forwards",
  });
  const lift = ring.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1700, fill: "forwards" });
  lift.onfinish = () => ring.remove();
}

/** @type {AudioContext | null} */
let audio = null;

/**
 * A soft two-note chime. Does nothing unless sound is switched on.
 * @param {boolean} enabled
 */
export function chime(enabled) {
  if (!enabled) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const ctx = audio;
    const now = ctx.currentTime;
    for (const [freq, delay] of /** @type {[number, number][]} */ ([[660, 0], [990, 0.12]])) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.06, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.65);
    }
  } catch {
    // No audio device or no permission: the chime is a nicety, so stay quiet.
  }
}
