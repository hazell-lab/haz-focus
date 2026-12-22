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

// called with the key after every write, sync uses it to notice changes
let writeListener = null;
export function onStorageWrite(listener) {
  writeListener = listener;
}

export function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // blocked storage has nothing to remove
  }
}

// write to localstorage safely
export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
    if (writeListener) {
      writeListener(key);
    }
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
