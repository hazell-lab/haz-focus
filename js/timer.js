// the focus timer: focus sessions with short breaks, and a long break after every fourth one
import { completeTask } from "./actions.js";
import { canNotify, notifySessionEnd, playChime, toggleNotifications, unlockAudio } from "./alerts.js";
import { FOCUS_HISTORY_KEY, FOCUS_KEY, FOCUS_LOG_KEY, FOCUS_SETTINGS_KEY, priorityOrder } from "./config.js";
import { formatDateInput, getTodayString, isDay } from "./dates.js";
import {
  cycleDots,
  focusMinutesInput,
  focusTaskDone,
  focusTaskSelect,
  focusTaskTime,
  focusToday,
  focusView,
  immersiveBtn,
  immersiveText,
  longMinutesInput,
  modeButtons,
  navTimer,
  notifySwitch,
  pageTitle,
  dialNumbers,
  ringProgress,
  shortMinutesInput,
  soundSwitch,
  timerLabel,
  timerReset,
  timerSkip,
  timerTime,
  timerToggle,
  timerToggleIcon,
  timerToggleText
} from "./dom.js";
import { renderApp } from "./render.js";
import { addSessions, getFocusByTask, splitMinutes } from "./sessions.js";
import { app } from "./state.js";
import { readJson, writeStorage } from "./storage.js";
import { showToast } from "./toast.js";
import { escapeHtml, formatMinutes, plural } from "./utils.js";

const SESSIONS_PER_CYCLE = 4;
const modeLabels = { focus: "Focus", short: "Short break", long: "Long break" };

export let focusSettings = { focus: 25, short: 5, long: 15, sound: true, notify: false };
let focusState = {
  mode: "focus",
  status: "idle", // idle, running or paused
  endsAt: 0,
  remaining: 0,
  done: 0, // focus sessions finished in this cycle
  taskId: null,
  length: 0, // length of this session in milliseconds
  mark: 0, // time left when the current task was picked
  parts: [] // time already spent on other tasks in this session
};
let focusLog = { date: "", sessions: 0, minutes: 0 };
let timerInterval = null;
// the tab where start was pressed ends the session, it can play the sound. the others wait a moment
let isStarter = false;
const STARTER_HEAD_START = 1000;

// length of a mode in milliseconds
function getModeLength(mode) {
  return focusSettings[mode] * 60000;
}

// time left in milliseconds
function getRemaining() {
  if (focusState.status === "running") {
    return Math.max(0, focusState.endsAt - Date.now());
  }
  return focusState.remaining;
}

// turn milliseconds into mm:ss
function formatClock(ms) {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

// keep a whole number inside a range
function clampMinutes(value, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number < 1) {
    return fallback;
  }
  return Math.min(number, max);
}

// save and load timer data
function saveFocus() {
  writeStorage(FOCUS_KEY, JSON.stringify(focusState));
}

export function saveFocusSettings() {
  writeStorage(FOCUS_SETTINGS_KEY, JSON.stringify(focusSettings));
}

function saveFocusLog() {
  writeStorage(FOCUS_LOG_KEY, JSON.stringify(focusLog));
}

// timer settings with a valid value for everything
export function cleanFocusSettings(data) {
  const settings = data && typeof data === "object" ? data : {};
  return {
    focus: clampMinutes(settings.focus, 120, 25),
    short: clampMinutes(settings.short, 60, 5),
    long: clampMinutes(settings.long, 60, 15),
    sound: settings.sound !== false,
    notify: settings.notify === true
  };
}

// today's finished sessions
function readFocusLog() {
  const log = readJson(FOCUS_LOG_KEY);
  if (log && log.date === getTodayString()) {
    focusLog = {
      date: log.date,
      sessions: Number(log.sessions) || 0,
      minutes: Number(log.minutes) || 0
    };
  } else {
    focusLog = { date: getTodayString(), sessions: 0, minutes: 0 };
  }
}

// the session that is set up, running or paused
function readFocusState() {
  const state = readJson(FOCUS_KEY);
  if (state && modeLabels[state.mode] && ["idle", "running", "paused"].includes(state.status)) {
    focusState = {
      mode: state.mode,
      status: state.status,
      endsAt: Number(state.endsAt) || 0,
      remaining: Number(state.remaining) || 0,
      done: Math.min(Math.max(Number(state.done) || 0, 0), SESSIONS_PER_CYCLE),
      taskId: state.taskId || null,
      length: Number(state.length) || getModeLength(state.mode),
      mark: Number(state.mark) || getModeLength(state.mode),
      parts: Array.isArray(state.parts)
        ? state.parts.filter(function (part) { return part && Number(part.ms) > 0; })
        : []
    };
  }
}

export function loadFocus() {
  focusSettings = cleanFocusSettings(readJson(FOCUS_SETTINGS_KEY));
  readFocusLog();

  // keep today's minutes in the history as well
  const history = getFocusHistory();
  if (focusLog.minutes > (history[focusLog.date] || 0)) {
    history[focusLog.date] = focusLog.minutes;
    writeStorage(FOCUS_HISTORY_KEY, JSON.stringify(history));
  }

  readFocusState();

  if (focusState.status === "idle") {
    focusState.remaining = getModeLength(focusState.mode);
  }

  syncFocusSettingControls();

  // a session that ended while the page was closed
  if (focusState.status === "running") {
    if (getRemaining() === 0) {
      finishSession(false);
    } else {
      startTicking();
    }
  }
  updateTimerDisplay();
}

// another tab used the timer, show the same here
export function followOtherTab() {
  stopTicking();
  isStarter = false;
  focusSettings = cleanFocusSettings(readJson(FOCUS_SETTINGS_KEY));
  syncFocusSettingControls();
  readFocusLog();
  readFocusState();
  if (focusState.status === "running") {
    startTicking();
  }
  updateTimerDisplay();
  renderFocusTasks();
}

// true when another tab already ended or changed the session that runs here
function isChangedElsewhere() {
  const saved = readJson(FOCUS_KEY);
  return Boolean(saved) && (saved.status !== "running" || saved.endsAt !== focusState.endsAt);
}

// use the timer settings and history from a backup
export function restoreFocus(settings, history) {
  focusSettings = settings;
  saveFocusSettings();
  writeStorage(FOCUS_HISTORY_KEY, JSON.stringify(history));
  if (focusState.status === "idle") {
    focusState.remaining = getModeLength(focusState.mode);
  }
  // the working-on task may not exist in the backup
  if (focusState.taskId !== null && !app.tasks.some(function (task) { return task.id === focusState.taskId; })) {
    setFocusTask(null);
  }
  saveFocus();
  syncFocusSettingControls();
  updateTimerDisplay();
}

// minutes focused per day, like { "2026-11-14": 50 }
export function getFocusHistory() {
  const saved = readJson(FOCUS_HISTORY_KEY);
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return {};
  }
  const clean = {};
  Object.keys(saved).forEach(function (key) {
    const minutes = Number(saved[key]);
    if (isDay(key) && minutes > 0) {
      clean[key] = minutes;
    }
  });
  return clean;
}

// add finished focus minutes to a day, only the last 60 days are kept
function addFocusHistory(day, minutes) {
  const history = getFocusHistory();
  history[day] = (history[day] || 0) + minutes;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 60);
  const oldest = formatDateInput(cutoff);
  Object.keys(history).forEach(function (key) {
    if (key < oldest) {
      delete history[key];
    }
  });
  writeStorage(FOCUS_HISTORY_KEY, JSON.stringify(history));
}

// show the saved lengths in settings
export function syncFocusSettingControls() {
  focusMinutesInput.value = focusSettings.focus;
  shortMinutesInput.value = focusSettings.short;
  longMinutesInput.value = focusSettings.long;
  soundSwitch.classList.toggle("on", focusSettings.sound);
  soundSwitch.setAttribute("aria-checked", String(focusSettings.sound));
  // off if the browser blocks it, even when it was turned on before
  const notifyOn = focusSettings.notify && canNotify();
  notifySwitch.classList.toggle("on", notifyOn);
  notifySwitch.setAttribute("aria-checked", String(notifyOn));
}

// read new lengths from settings
function handleDurationChange() {
  focusSettings.focus = clampMinutes(focusMinutesInput.value, 120, focusSettings.focus);
  focusSettings.short = clampMinutes(shortMinutesInput.value, 60, focusSettings.short);
  focusSettings.long = clampMinutes(longMinutesInput.value, 60, focusSettings.long);
  syncFocusSettingControls();
  saveFocusSettings();

  // an idle timer picks up the new length straight away
  if (focusState.status === "idle") {
    focusState.remaining = getModeLength(focusState.mode);
    saveFocus();
    updateTimerDisplay();
  }
}

// start, pause or resume
export function toggleTimer() {
  // the time is already up, count it instead of pausing at zero
  if (focusState.status === "running" && getRemaining() === 0) {
    completeSession();
    return;
  }
  if (focusState.status === "running") {
    focusState.remaining = getRemaining();
    focusState.status = "paused";
    stopTicking();
  } else {
    if (focusState.remaining <= 0) {
      focusState.remaining = getModeLength(focusState.mode);
    }
    if (focusState.status === "idle") {
      startCounting();
    }
    focusState.endsAt = Date.now() + focusState.remaining;
    focusState.status = "running";
    isStarter = true;
    unlockAudio();
    startTicking();
  }
  saveFocus();
  updateTimerDisplay();
}

// start a fresh count of the time each task gets
function startCounting() {
  focusState.length = focusState.remaining;
  focusState.mark = focusState.remaining;
  focusState.parts = [];
}

// give the time since the last switch to the current task
function countTaskTime() {
  const left = getRemaining();
  if (focusState.mark > left) {
    focusState.parts.push({ taskId: focusState.taskId, ms: focusState.mark - left });
  }
  focusState.mark = left;
}

// change the task being worked on, also in the middle of a session
function setFocusTask(taskId) {
  if (taskId === focusState.taskId) {
    return;
  }
  if (focusState.mode === "focus" && focusState.status !== "idle") {
    countTaskTime();
  }
  focusState.taskId = taskId;
  saveFocus();
}

// go back to the start of the current session
export function resetTimer() {
  stopTicking();
  focusState.status = "idle";
  focusState.remaining = getModeLength(focusState.mode);
  saveFocus();
  updateTimerDisplay();
}

// switch to another mode
function setTimerMode(mode) {
  stopTicking();
  // a full cycle starts again with the next focus session
  if (mode === "focus" && focusState.done >= SESSIONS_PER_CYCLE) {
    focusState.done = 0;
  }
  focusState.mode = mode;
  focusState.status = "idle";
  focusState.remaining = getModeLength(mode);
  saveFocus();
  updateTimerDisplay();
}

// pick the mode that follows the current one
function getNextMode() {
  if (focusState.mode !== "focus") {
    return "focus";
  }
  return focusState.done + 1 >= SESSIONS_PER_CYCLE ? "long" : "short";
}

// end the current session, completed is false when it is skipped
function finishSession(completed) {
  const finishedMode = focusState.mode;
  const nextMode = getNextMode();

  if (finishedMode === "focus") {
    if (completed !== false || getRemaining() === 0) {
      // only count focus time that really happened, on the day it ended
      const today = getTodayString();
      const day = focusState.endsAt > 0 ? formatDateInput(new Date(focusState.endsAt)) : today;
      if (focusLog.date !== today) {
        focusLog = { date: today, sessions: 0, minutes: 0 };
      }
      // the length it started with, settings may have changed since
      const minutes = Math.round(focusState.length / 60000) || focusSettings.focus;
      if (day === today) {
        focusLog.sessions += 1;
        focusLog.minutes += minutes;
      }
      saveFocusLog();
      addFocusHistory(day, minutes);
      countTaskTime();
      addSessions(splitMinutes(focusState.parts, minutes), day);
    }
    focusState.done = Math.min(focusState.done + 1, SESSIONS_PER_CYCLE);
  } else if (finishedMode === "long") {
    focusState.done = 0;
  }

  setTimerMode(nextMode);
  return finishedMode;
}

// skip to the next session without counting it
function skipSession() {
  finishSession(false);
}

// the clock reached zero
function completeSession() {
  if (isChangedElsewhere()) {
    followOtherTab();
    return;
  }
  const finished = finishSession(true);
  // the finished time shows on the cards and in the week chart
  renderApp();
  playChime();
  const message = finished === "focus"
    ? "Focus session done. Time for a break."
    : "Break over. Ready to focus?";
  showToast(message);
  notifySessionEnd(message);
}

// update the clock four times a second
function startTicking() {
  stopTicking();
  timerInterval = setInterval(function () {
    const wait = isStarter ? 0 : STARTER_HEAD_START;
    if (Date.now() >= focusState.endsAt + wait) {
      completeSession();
      return;
    }
    updateTimerDisplay();
  }, 250);
}

function stopTicking() {
  clearInterval(timerInterval);
  timerInterval = null;
}

// text for the browser tab while the timer runs
export function getTimerTitlePrefix() {
  if (focusState.status !== "running") {
    return "";
  }
  return formatClock(getRemaining()) + " · ";
}

// the dial is a real hour like a kitchen timer, longer sessions get two hours
function drawDial(remaining, total) {
  const dialMinutes = Math.max(total, remaining) > 60 * 60000 ? 120 : 60;
  if (dialNumbers.dataset.minutes !== String(dialMinutes)) {
    dialNumbers.dataset.minutes = dialMinutes;
    let numbers = "";
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * 2 * Math.PI;
      const x = 120 + 108 * Math.sin(angle);
      const y = 120 - 108 * Math.cos(angle);
      numbers += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${(i * dialMinutes) / 12}</text>`;
    }
    dialNumbers.innerHTML = numbers;
  }
  const share = (remaining / 60000 / dialMinutes) * 100;
  ringProgress.style.strokeDasharray = `${share.toFixed(3)} 100`;
}

// draw the clock, ring, buttons and labels
export function updateTimerDisplay() {
  const remaining = getRemaining();
  const total = getModeLength(focusState.mode);
  const clock = formatClock(remaining);
  const running = focusState.status === "running";

  timerTime.textContent = clock;
  drawDial(remaining, total);
  focusView.dataset.mode = focusState.mode;
  focusView.dataset.status = focusState.status;

  // label like focus 2 of 4
  if (focusState.mode === "focus") {
    timerLabel.textContent = `Focus ${focusState.done + 1} of ${SESSIONS_PER_CYCLE}`;
  } else {
    timerLabel.textContent = modeLabels[focusState.mode];
  }

  // one dot per focus session in the cycle
  let dots = "";
  for (let i = 0; i < SESSIONS_PER_CYCLE; i++) {
    let state = "";
    if (i < focusState.done) {
      state = "is-done";
    } else if (i === focusState.done && focusState.mode === "focus") {
      state = "is-current";
    }
    dots += `<li class="${state}"></li>`;
  }
  cycleDots.innerHTML = dots;
  cycleDots.setAttribute("aria-label", `${focusState.done} of ${SESSIONS_PER_CYCLE} focus sessions done in this cycle`);

  modeButtons.forEach(function (button) {
    button.setAttribute("aria-checked", String(button.dataset.mode === focusState.mode));
  });

  timerToggleIcon.setAttribute("href", running ? "#i-pause" : "#i-play");
  if (running) {
    timerToggleText.textContent = "Pause";
  } else if (focusState.status === "paused") {
    timerToggleText.textContent = "Resume";
  } else {
    timerToggleText.textContent = "Start";
  }

  // small clock next to focus in the sidebar
  navTimer.hidden = focusState.status === "idle";
  navTimer.textContent = clock;

  // today's real focus time
  if (focusLog.date !== getTodayString() || focusLog.sessions === 0) {
    focusToday.textContent = "No focus sessions finished today yet.";
  } else {
    focusToday.textContent = `Today: ${plural(focusLog.sessions, "session")} · ${focusLog.minutes} min focused`;
  }

  document.title = getTimerTitlePrefix() + pageTitle.textContent + " | HazFocus";
}

// fill the working on list with unfinished tasks
export function renderFocusTasks() {
  const open = app.tasks
    .filter(function (task) {
      return task.status !== "completed";
    })
    .sort(function (a, b) {
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

  const options = open
    .map(function (task) {
      const selected = task.id === focusState.taskId ? "selected" : "";
      return `<option value="${task.id}" ${selected}>${escapeHtml(task.title)}</option>`;
    })
    .join("");

  focusTaskSelect.innerHTML = `<option value="">Nothing in particular</option>${options}`;
  showFocusTaskTime();
}

// show how much focus time the chosen task has so far
function showFocusTaskTime() {
  const minutes = getFocusByTask()[focusState.taskId] || 0;
  const task = app.tasks.find(function (item) { return item.id === focusState.taskId; });
  const planned = task && task.estimate > 0 ? `, planned ${formatMinutes(task.estimate)}` : "";
  focusTaskDone.hidden = !focusState.taskId;
  focusTaskTime.hidden = !focusState.taskId;
  focusTaskTime.textContent = minutes > 0
    ? `${formatMinutes(minutes)} focused on this task so far${planned}`
    : `No finished focus time on this task yet${planned}`;
}

// start focusing on a task from the plan
export function focusOnTask(taskId) {
  setFocusTask(taskId);
  if (focusState.mode !== "focus" && focusState.status === "idle") {
    setTimerMode("focus");
  }
  // a running break is left alone
  if (focusState.mode === "focus" && focusState.status !== "running") {
    toggleTimer();
  }
}

// stop working on a task that was finished or deleted
export function dropClosedFocusTask() {
  const isOpen = app.tasks.some(function (task) {
    return task.id === focusState.taskId && task.status !== "completed";
  });
  if (focusState.taskId && !isOpen) {
    setFocusTask(null);
  }
}

// remember the chosen task
function handleFocusTaskChange() {
  setFocusTask(focusTaskSelect.value ? Number(focusTaskSelect.value) : null);
  showFocusTaskTime();
}

// complete the task being worked on
function completeFocusTask() {
  if (focusState.taskId) {
    completeTask(focusState.taskId);
  }
}

// hide the sidebar, header and footer around the timer
export function setImmersive(on) {
  document.body.classList.toggle("immersive", on);
  immersiveBtn.setAttribute("aria-pressed", String(on));
  immersiveText.textContent = on ? "Show everything (Esc)" : "Hide distractions";
}

// timer listeners
export function setupFocusListeners() {
  timerToggle.addEventListener("click", toggleTimer);
  timerReset.addEventListener("click", resetTimer);
  timerSkip.addEventListener("click", skipSession);

  modeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setTimerMode(button.dataset.mode);
    });
  });

  focusTaskSelect.addEventListener("change", handleFocusTaskChange);
  focusTaskDone.addEventListener("click", completeFocusTask);

  immersiveBtn.addEventListener("click", function () {
    setImmersive(!document.body.classList.contains("immersive"));
  });

  [focusMinutesInput, shortMinutesInput, longMinutesInput].forEach(function (input) {
    input.addEventListener("change", handleDurationChange);
  });

  soundSwitch.addEventListener("click", function () {
    focusSettings.sound = !focusSettings.sound;
    syncFocusSettingControls();
    saveFocusSettings();
  });

  notifySwitch.addEventListener("click", toggleNotifications);

  // get sound ready on the first click or key press, also after a reload
  document.addEventListener("pointerdown", unlockAudio);
  document.addEventListener("keydown", unlockAudio);

  // the timer keeps time even in a background tab, this catches up the display
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && focusState.status === "running") {
      if (getRemaining() === 0) {
        completeSession();
      } else {
        updateTimerDisplay();
      }
    }
  });
}
