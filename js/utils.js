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

// minutes as text, like 45 min or 1 h 20 min, with spaces that never break onto a new line
export function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return rest + "\u00a0min";
  }
  return hours + "\u00a0h" + (rest > 0 ? "\u00a0" + rest + "\u00a0min" : "");
}

// pick singular or plural words
export function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}
