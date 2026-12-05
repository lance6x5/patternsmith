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
 * A short burst of particles from the middle of an element. Skipped when motion is reduced.
 * @param {HTMLElement} anchor
 * @param {HTMLElement | null} layer where the particles go (position fixed, full screen)
 * @param {number} [count]
 */
export function burst(anchor, layer, count = 16) {
  if (!layer || reducedMotion() || typeof anchor.animate !== "function") return;
  const rect = anchor.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (let k = 0; k < count; k++) {
    const p = document.createElement("span");
    p.className = `particle particle-${k % 4}`;
    p.style.setProperty("left", `${cx}px`);
    p.style.setProperty("top", `${cy}px`);
    layer.append(p);
    const angle = (k / count) * Math.PI * 2 + Math.random() * 0.35;
    const distance = 70 + Math.random() * 70;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    const anim = p.animate(
      [
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.3)`, opacity: 0 },
      ],
      { duration: 650 + Math.random() * 300, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
    );
    anim.onfinish = () => p.remove();
  }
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
