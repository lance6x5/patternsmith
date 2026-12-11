/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The app shell: theme, sound, switching between the two tools, saved state,
// and the offline service worker.
import { chime, reducedMotion } from "../fx.js";
import { MatchRunner } from "../regex/runner.js";
import { addHistory, loadState, saveState } from "../store.js";
import { byId, withTransition } from "./dom.js";
import { initJsonView } from "./json-view.js";
import { initRegexView } from "./regex-view.js";

/** @typedef {import("../store.js").State} State */

/** @returns {Storage | null} */
function localStorageOrNull() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Starts the app. Called once, from src/main.js. */
export function startApp() {
  const storage = localStorageOrNull();
  /** @type {State} */
  let state = loadState(storage);
  const save = () => saveState(storage, state);
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  // Theme: the system setting until the user picks one, then their choice is remembered.
  const themeButton = byId("theme-toggle");
  const themeLabel = themeButton.querySelector(".btn-label") ?? themeButton;
  const currentTheme = () => state.theme ?? (systemDark.matches ? "dark" : "light");
  const applyTheme = () => {
    const theme = currentTheme();
    document.documentElement.dataset.theme = theme;
    themeLabel.textContent = theme === "dark" ? "Light theme" : "Dark theme";
  };
  themeButton.addEventListener("click", () => {
    state = { ...state, theme: currentTheme() === "dark" ? "light" : "dark" };
    save();
    applyTheme();
  });
  systemDark.addEventListener("change", () => {
    if (state.theme === null) applyTheme();
  });
  applyTheme();

  // Sound: off until the user switches it on, because a chime that repeats is not welcome everywhere.
  const soundButton = byId("sound-toggle");
  const soundLabel = soundButton.querySelector(".btn-label") ?? soundButton;
  const applySound = () => {
    soundButton.setAttribute("aria-pressed", String(state.sound));
    soundLabel.textContent = state.sound ? "Sound on" : "Sound off";
  };
  soundButton.addEventListener("click", () => {
    state = { ...state, sound: !state.sound };
    save();
    applySound();
    chime(state.sound);
  });
  applySound();

  // Switching tools, with a view transition where the browser supports it.
  /** @type {("regex" | "json")[]} */
  const views = ["regex", "json"];
  /** @param {"regex" | "json"} name */
  const showView = (name) => {
    withTransition(() => {
      for (const v of views) {
        byId(`view-${v}`).hidden = v !== name;
        byId(`tab-${v}`).setAttribute("aria-current", v === name ? "page" : "false");
      }
    }, reducedMotion());
    history.replaceState(null, "", `#${name}`);
  };
  for (const v of views) byId(`tab-${v}`).addEventListener("click", () => showView(v));
  window.addEventListener("hashchange", () => {
    const name = location.hash.slice(1);
    if (name === "regex" || name === "json") showView(name);
  });

  // The two tools.
  const runner = new MatchRunner();
  const regex = initRegexView({
    runner,
    history: () => state.history,
    recordTest: (test) => {
      state = addHistory(state, test);
      save();
    },
    clearHistory: () => {
      state = { ...state, history: [] };
      save();
    },
    soundOn: () => state.sound,
  });
  const json = initJsonView(() => state.sound);
  regex.start();
  json.start();

  const hash = location.hash.slice(1);
  showView(hash === "json" ? "json" : "regex");

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // Offline support is optional; the app works without it.
    });
  }
}
