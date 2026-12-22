// safe reading and writing of localstorage
import { showToast } from "./toast.js";

// read from localstorage safely (it can be blocked in private mode)
export function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

// write to localstorage safely
export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    showToast("Could not save. Storage is full or blocked.", "error");
  }
}

export function readJson(key) {
  try {
    return JSON.parse(readStorage(key));
  } catch (error) {
    return null;
  }
}
