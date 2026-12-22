// light and dark theme
import { THEME_KEY } from "./config.js";
import { themeBtn, themeIcon, themeSwitch } from "./dom.js";
import { readStorage, writeStorage } from "./storage.js";

// apply light or dark theme
export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);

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
  const isDark = root.getAttribute("data-theme") === "dark";
  const newTheme = isDark ? "light" : "dark";

  // fade colours only while switching, so normal hovers stay fast
  root.classList.add("theme-transition");
  applyTheme(newTheme);
  clearTimeout(toggleTheme.timer);
  toggleTheme.timer = setTimeout(function () {
    root.classList.remove("theme-transition");
  }, 360);
  writeStorage(THEME_KEY, newTheme);
}
