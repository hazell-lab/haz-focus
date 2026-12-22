// finished focus time, saved per task so it can be compared and reviewed later
import { categories, FOCUS_SESSIONS_KEY } from "./config.js";
import { app } from "./state.js";
import { readJson, writeStorage } from "./storage.js";
import { getFocusHistory } from "./timer.js";

// far more than a year of use, the oldest go first
const MAX_SESSIONS = 5000;

// keep only entries with a real day and length
export function cleanSessions(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter(function (entry) {
      return entry && typeof entry === "object" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && Number(entry.minutes) > 0;
    })
    .map(function (entry) {
      const clean = {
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
  app.sessions = cleanSessions(readJson(FOCUS_SESSIONS_KEY));
}

export function saveSessions() {
  writeStorage(FOCUS_SESSIONS_KEY, JSON.stringify(app.sessions));
}

// save the parts of one finished focus session, one entry per task
export function addSessions(parts, date) {
  const entries = parts.map(function (part) {
    const task = app.tasks.find(function (item) {
      return item.id === part.taskId;
    });
    return { taskId: part.taskId, category: task ? task.category : "", date: date, minutes: part.minutes };
  });
  app.sessions = cleanSessions(app.sessions.concat(entries));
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
