// finished focus time, saved per task so it can be compared and reviewed later
import { categories, FOCUS_SESSIONS_KEY } from "./config.js";
import { isDay } from "./dates.js";
import { app } from "./state.js";
import { readJson, writeStorage } from "./storage.js";
import { getFocusHistory } from "./timer.js";

// far more than a year of use, the oldest go first
export const MAX_SESSIONS = 5000;

// keep only entries with a real day and length
export function cleanSessions(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  // sessions saved before they had an id get one from what they contain,
  // so the same backup on two devices does not count twice
  const counts = {};
  function createId(entry) {
    const base = [entry.date, entry.taskId || 0, entry.minutes].join("-");
    counts[base] = (counts[base] || 0) + 1;
    return base + "-" + counts[base];
  }
  return list
    .filter(function (entry) {
      return entry && typeof entry === "object" && isDay(entry.date) && Number(entry.minutes) > 0;
    })
    .map(function (entry) {
      const clean = {
        id: typeof entry.id === "string" && /^[\w-]{1,64}$/.test(entry.id) ? entry.id : createId(entry),
        // blank when the timer ran without a task
        taskId: Number(entry.taskId) || null,
        // kept here too, so the time still counts for its area after the task is deleted
        category: categories.includes(entry.category) ? entry.category : "",
        date: entry.date,
        minutes: Math.round(Number(entry.minutes)) || 1
      };
      if (entry.sample === true) {
        clean.sample = true;
      }
      return clean;
    })
    .slice(-MAX_SESSIONS);
}

export function loadSessions() {
  const saved = readJson(FOCUS_SESSIONS_KEY);
  app.sessions = cleanSessions(saved);
  // keep new ids, they must stay the same from now on
  if (Array.isArray(saved) && saved.some(function (entry) { return entry && !entry.id; })) {
    saveSessions();
  }
}

export function saveSessions() {
  writeStorage(FOCUS_SESSIONS_KEY, JSON.stringify(app.sessions));
}

// unlike crypto.randomUUID this also works on plain http addresses
function createSessionId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

// save the parts of one finished focus session, one entry per task
export function addSessions(parts, date) {
  const entries = parts.map(function (part) {
    const task = app.tasks.find(function (item) {
      return item.id === part.taskId;
    });
    return { id: createSessionId(), taskId: part.taskId, category: task ? task.category : "", date: date, minutes: part.minutes };
  });
  app.sessions = cleanSessions(app.sessions.concat(entries));
  saveSessions();
}

// days from before time was saved per task become sessions without a task, so they can be synced
export function foldHistory() {
  const totals = {};
  app.sessions.forEach(function (entry) {
    if (!entry.sample) {
      totals[entry.date] = (totals[entry.date] || 0) + entry.minutes;
    }
  });
  const history = getFocusHistory();
  const missing = Object.keys(history).filter(function (day) { return Math.round(history[day]) > (totals[day] || 0); });
  if (missing.length === 0) {
    return;
  }
  missing.forEach(function (day) {
    const minutes = Math.round(history[day]) - (totals[day] || 0);
    const id = "history-" + day;
    const saved = app.sessions.find(function (entry) { return entry.id === id; });
    if (saved) {
      saved.minutes += minutes;
    } else {
      app.sessions.push({ id: id, taskId: null, category: "", date: day, minutes: minutes });
    }
  });
  saveSessions();
}

// sample focus time only counts while its sample task is there
export function getSessions() {
  const ids = new Set(app.tasks.map(function (task) { return task.id; }));
  return app.sessions.filter(function (entry) {
    return !entry.sample || ids.has(entry.taskId);
  });
}

// minutes focused on each day, the history also has days from before time was saved per task
export function getFocusByDay() {
  const totals = {};
  getSessions().forEach(function (entry) {
    totals[entry.date] = (totals[entry.date] || 0) + entry.minutes;
  });
  const history = getFocusHistory();
  Object.keys(history).forEach(function (day) {
    totals[day] = Math.max(totals[day] || 0, history[day]);
  });
  return totals;
}

// minutes focused on each task, like { 1734: 50 }
export function getFocusByTask() {
  const totals = {};
  getSessions().forEach(function (entry) {
    if (entry.taskId) {
      totals[entry.taskId] = (totals[entry.taskId] || 0) + entry.minutes;
    }
  });
  return totals;
}

// share a session's whole minutes between the tasks worked on, by the time each one had
export function splitMinutes(parts, minutes) {
  const byTask = new Map();
  parts.forEach(function (part) {
    byTask.set(part.taskId, (byTask.get(part.taskId) || 0) + part.ms);
  });
  const total = parts.reduce(function (sum, part) { return sum + part.ms; }, 0);
  if (total <= 0) {
    return [];
  }

  // rounding running totals keeps the shares adding up to the session
  let elapsed = 0;
  let given = 0;
  const shares = [];
  byTask.forEach(function (ms, taskId) {
    elapsed += ms;
    const share = Math.round((elapsed / total) * minutes) - given;
    given += share;
    if (share > 0) {
      shares.push({ taskId: taskId, minutes: share });
    }
  });
  return shares;
}
