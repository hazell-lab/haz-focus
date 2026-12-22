// the user's name, greeting and date
import { DEFAULT_NAME, NAME_KEY } from "./config.js";
import { getGreeting } from "./dates.js";
import { currentDateText, greetingText, heroName, nameInput, profileAvatar, profileName } from "./dom.js";
import { readStorage, writeStorage } from "./storage.js";
import { showToast } from "./toast.js";

// get the saved name, blank until the user sets one in settings
export function getUserName() {
  const saved = readStorage(NAME_KEY);
  return saved === null ? DEFAULT_NAME : saved;
}

// get initials like ha from hazim aqil
function getInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(function (part) {
      return part.charAt(0).toUpperCase();
    })
    .join("");
}

// show the name in the greeting and the sidebar
export function showUserName() {
  const name = getUserName().trim();
  const firstName = name.split(/\s+/)[0];

  heroName.textContent = firstName ? ", " + firstName + "." : ".";
  profileName.textContent = name;
  profileAvatar.textContent = getInitials(name);
  profileAvatar.parentElement.hidden = name === "";
  nameInput.value = name;
}

// save the name from settings
export function handleNameSubmit(event) {
  event.preventDefault();
  const name = nameInput.value.trim().replace(/\s+/g, " ");
  writeStorage(NAME_KEY, name);
  showUserName();
  showToast(name ? "Name saved" : "Name hidden");
}

// show greeting and date in the header
export function showGreeting() {
  greetingText.textContent = getGreeting();
  currentDateText.textContent = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}
