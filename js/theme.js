// light and dark theme
import { THEME_KEY } from "./config.js";
import { themeBtn, themeIcon, themeSwitch } from "./dom.js";
import { readStorage, writeStorage } from "./storage.js";

let currentTheme = "light";
let latestFade = null;

// apply light or dark theme
export function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  // the browser bar on phones, the same as --bg in style.css
  document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
    meta.content = theme === "dark" ? "#000000" : "#eef2ee";
  });

  if (theme === "dark") {
    themeIcon.setAttribute("href", "#i-sun");
    themeBtn.setAttribute("aria-label", "switch to light theme");
    themeSwitch.classList.add("on");
    themeSwitch.setAttribute("aria-checked", "true");
  } else {
    themeIcon.setAttribute("href", "#i-moon");
    themeBtn.setAttribute("aria-label", "switch to dark theme");
    themeSwitch.classList.remove("on");
    themeSwitch.setAttribute("aria-checked", "false");
  }
}

// get saved theme, or follow the device setting on the first visit
export function loadTheme() {
  const saved = readStorage(THEME_KEY);
  if (saved === "dark" || saved === "light") {
    applyTheme(saved);
    return;
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light");
}

// switch theme and save it
export function toggleTheme() {
  const root = document.documentElement;
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  writeStorage(THEME_KEY, currentTheme);

  // browsers without view transitions, and people who want less motion, get the new colours at once
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduceMotion) {
    applyTheme(currentTheme);
    return;
  }

  root.classList.add("theme-switching");
  const fade = document.startViewTransition(function () {
    // the browser calls this a moment later, a quick second click may have changed the theme again
    applyTheme(currentTheme);
  });
  latestFade = fade;
  // a second click ends the first fade early, that is fine
  fade.ready.catch(function () {});
  fade.finished.finally(function () {
    if (latestFade === fade) {
      root.classList.remove("theme-switching");
    }
  });
}
