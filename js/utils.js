// small helpers

// make text safe before adding it to html
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// make the first letter big
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// build an svg icon from the sprite
export function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
}

// check if the user asked for less motion
export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// pick singular or plural words
export function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}
