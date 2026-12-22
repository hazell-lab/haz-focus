// the chime and notification when a session ends
import { focusSettings, saveFocusSettings, syncFocusSettingControls } from "./timer.js";
import { showToast } from "./toast.js";

let audioContext = null;

// true when the browser allows notifications for this site
export function canNotify() {
  return "Notification" in window && Notification.permission === "granted";
}

// ask for permission the first time the switch is turned on
export function toggleNotifications() {
  if (focusSettings.notify && canNotify()) {
    focusSettings.notify = false;
    saveFocusSettings();
    syncFocusSettingControls();
    return;
  }
  if (!("Notification" in window)) {
    showToast("This browser does not support notifications.", "error");
    return;
  }
  if (Notification.permission === "denied") {
    showToast("Notifications are blocked. Allow them for this site in your browser settings.", "error");
    return;
  }
  Promise.resolve(Notification.requestPermission()).then(function (permission) {
    focusSettings.notify = permission === "granted";
    saveFocusSettings();
    syncFocusSettingControls();
    if (focusSettings.notify) {
      showToast("Notifications on");
    } else {
      showToast("Notifications were not allowed.", "error");
    }
  });
}

// only when the page is in the background, the toast covers the rest
export function notifySessionEnd(message) {
  if (!focusSettings.notify || !canNotify() || !document.hidden) {
    return;
  }
  const options = { body: message, icon: "assets/icons/icon-192.png", tag: "hazfocus-timer" };
  // phones only show notifications through the service worker
  if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then(function (registration) {
      registration.showNotification("HazFocus", options);
    });
    return;
  }
  try {
    const note = new Notification("HazFocus", options);
    note.onclick = function () {
      window.focus();
      note.close();
    };
  } catch (error) {
    // some browsers only allow notifications from a service worker
  }
}

// browsers only allow sound after a click, so the audio starts on the first start
export function unlockAudio() {
  // only create the audio inside a real click or key press
  const userActive = !navigator.userActivation || navigator.userActivation.isActive;
  if (!focusSettings.sound || !userActive) {
    return;
  }
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      // nothing left to unlock once the audio is running
      document.removeEventListener("pointerdown", unlockAudio);
      document.removeEventListener("keydown", unlockAudio);
    }
    if (audioContext.state === "suspended") {
      // firefox rejects this when the page is left right away, like when signing in
      Promise.resolve(audioContext.resume()).catch(function () {});
    }
  } catch (error) {
    audioContext = null;
  }
}

// two soft notes made in the browser, no sound file needed
export function playChime() {
  if (!focusSettings.sound || !audioContext) {
    return;
  }
  try {
    const now = audioContext.currentTime;
    [659.25, 880].forEach(function (frequency, index) {
      const start = now + index * 0.18;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.2);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.25);
    });
  } catch (error) {
    // sound is optional
  }
}
