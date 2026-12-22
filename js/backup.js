// downloading and restoring a backup file
import { NAME_KEY, THEME_KEY } from "./config.js";
import { getTodayString } from "./dates.js";
import { openConfirm } from "./dialogs.js";
import { importInput } from "./dom.js";
import { cleanDayMinutes, getDayMinutes, setDayMinutes } from "./plan.js";
import { getUserName, showUserName } from "./profile.js";
import { renderApp } from "./render.js";
import { cleanSessions, saveSessions } from "./sessions.js";
import { app } from "./state.js";
import { writeStorage } from "./storage.js";
import { normalizeTask, saveTasks } from "./tasks.js";
import { applyTheme } from "./theme.js";
import { clampMinutes, focusSettings, getFocusHistory, restoreFocus } from "./timer.js";
import { showToast } from "./toast.js";
import { plural } from "./utils.js";

const BACKUP_VERSION = 1;
const BACKUP_MAX_BYTES = 5 * 1024 * 1024;
const BACKUP_MAX_TASKS = 5000;

// everything worth keeping, not filters or a running timer
function buildBackup() {
  return {
    app: "HazFocus",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    tasks: app.tasks,
    name: getUserName(),
    theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
    focusSettings: focusSettings,
    focusHistory: getFocusHistory(),
    focusSessions: app.sessions,
    dayMinutes: getDayMinutes()
  };
}

// save the backup as a json file
export function downloadBackup() {
  const json = JSON.stringify(buildBackup(), null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "hazfocus-backup-" + getTodayString() + ".json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () {
    URL.revokeObjectURL(link.href);
  }, 1000);
  showToast("Backup downloaded");
}

// check a parsed file, returns a clean backup or an error message
function readBackup(data) {
  if (!data || typeof data !== "object" || data.app !== "HazFocus" || !Array.isArray(data.tasks)) {
    return { error: "This is not a HazFocus backup file." };
  }
  if (Number(data.version) > BACKUP_VERSION) {
    return { error: "This backup is from a newer version of HazFocus." };
  }
  if (data.tasks.length > BACKUP_MAX_TASKS) {
    return { error: "This backup has too many tasks to restore." };
  }

  const cleanTasks = data.tasks
    .filter(function (task) {
      return task && typeof task === "object";
    })
    .map(normalizeTask);

  // give tasks with the same id a new one, so edits do not hit two tasks
  const seen = new Set();
  cleanTasks.forEach(function (task, index) {
    while (seen.has(task.id)) {
      task.id = Date.now() + index + seen.size;
    }
    seen.add(task.id);
  });

  const settings = data.focusSettings && typeof data.focusSettings === "object" ? data.focusSettings : {};
  const history = {};
  if (data.focusHistory && typeof data.focusHistory === "object" && !Array.isArray(data.focusHistory)) {
    Object.keys(data.focusHistory).forEach(function (key) {
      const minutes = Number(data.focusHistory[key]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && minutes > 0) {
        history[key] = Math.round(minutes);
      }
    });
  }

  const exported = new Date(data.exportedAt);

  return {
    tasks: cleanTasks,
    name: typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ").slice(0, 40) : null,
    theme: data.theme === "dark" || data.theme === "light" ? data.theme : null,
    focusSettings: {
      focus: clampMinutes(settings.focus, 120, 25),
      short: clampMinutes(settings.short, 60, 5),
      long: clampMinutes(settings.long, 60, 15),
      sound: settings.sound !== false,
      notify: settings.notify === true
    },
    focusHistory: history,
    focusSessions: cleanSessions(data.focusSessions),
    dayMinutes: cleanDayMinutes(data.dayMinutes),
    exportedAt: isNaN(exported) ? "" : exported.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
  };
}

// read the chosen file and ask before replacing anything
export function handleBackupFile() {
  const file = importInput.files[0];
  // clear it so choosing the same file again still fires change
  importInput.value = "";
  if (!file) {
    return;
  }
  if (file.size > BACKUP_MAX_BYTES) {
    showToast("That file is too large to be a HazFocus backup.", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = function () {
    let data;
    try {
      data = JSON.parse(reader.result);
    } catch (error) {
      showToast("That file could not be read as a backup.", "error");
      return;
    }

    const backup = readBackup(data);
    if (backup.error) {
      showToast(backup.error, "error");
      return;
    }

    const from = backup.exportedAt ? " from " + backup.exportedAt : "";
    const message = `Replace your ${plural(app.tasks.length, "task")} with the ${plural(backup.tasks.length, "task")} in this backup${from}? Your name, theme and focus timer settings and history will be replaced too.`;
    openConfirm("Restore backup", message, "Restore", function () {
      restoreBackup(backup);
    }, false);
  };
  reader.onerror = function () {
    showToast("That file could not be read as a backup.", "error");
  };
  reader.readAsText(file);
}

// put a checked backup in place
function restoreBackup(backup) {
  app.tasks = backup.tasks;
  saveTasks();

  if (backup.name !== null) {
    writeStorage(NAME_KEY, backup.name);
  }
  showUserName();

  if (backup.theme) {
    writeStorage(THEME_KEY, backup.theme);
    applyTheme(backup.theme);
  }

  app.sessions = backup.focusSessions;
  saveSessions();
  setDayMinutes(backup.dayMinutes);
  restoreFocus(backup.focusSettings, backup.focusHistory);

  renderApp();
  showToast("Backup restored");
}
