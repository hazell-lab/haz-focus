// keeps this browser and the account the same
// everything is saved here first, this compares it with what was last synced
// and sends only the difference. the newest change wins.
import { CloudError, callCloud, getAccount } from "./cloud.js";
import { DAY_MINUTES_KEY, FOCUS_SESSIONS_KEY, FOCUS_SETTINGS_KEY, FOCUS_HISTORY_KEY, NAME_KEY, SYNC_KEY, TASKS_KEY } from "./config.js";
import { confirmModal, taskModal } from "./dom.js";
import { cleanDayMinutes, setDayMinutes } from "./plan.js";
import { showUserName } from "./profile.js";
import { renderApp } from "./render.js";
import { cleanSessions, foldHistory, MAX_SESSIONS } from "./sessions.js";
import { app } from "./state.js";
import { onStorageWrite, readJson, readStorage, removeStorage, writeStorage } from "./storage.js";
import { isUntouchedSample, normalizeTask } from "./tasks.js";
import { cleanFocusSettings, focusSettings, getFocusHistory, restoreFocus } from "./timer.js";

const PAGE_SIZE = 1000;
const BATCH_SIZE = 200;
const LONG_AGO = "1970-01-01T00:00:00.000Z";
const syncedKeys = [TASKS_KEY, FOCUS_SESSIONS_KEY, FOCUS_SETTINGS_KEY, NAME_KEY, DAY_MINUTES_KEY];

// what the account section shows: off, syncing, synced, offline, signedout, failed or other
// isQuiet: it started by itself, so a screen reader does not have to hear about it
let status = { name: "off", at: 0, isQuiet: false };
let statusListener = function () {};
let timer = null;

export function onSyncStatus(listener) {
  statusListener = listener;
}

export function getSyncStatus() {
  return status;
}

function setStatus(name) {
  status = { name: name, at: name === "synced" ? Date.now() : status.at, isQuiet: isQuiet };
  statusListener();
}

// ---- what was last synced
// known: record key to [fingerprint, time of the change], pending: changes that still have to go out

function loadState(userId) {
  const saved = readJson(SYNC_KEY);
  if (saved && saved.known && saved.pending && saved.userId) {
    return saved;
  }
  return { userId: userId, cursor: 0, started: false, known: {}, pending: {} };
}

function saveState(state) {
  writeStorage(SYNC_KEY, JSON.stringify(state));
}

export function forgetSync() {
  removeStorage(SYNC_KEY);
}

// a short fingerprint of a record (cyrb53)
function fingerprint(data) {
  const text = JSON.stringify(data);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// ---- what is saved in this browser

function cleanSettings(data) {
  const focus = cleanFocusSettings(data.focus);
  return {
    name: String(data.name || "").slice(0, 40),
    dayMinutes: cleanDayMinutes(data.dayMinutes),
    focus: { focus: focus.focus, short: focus.short, long: focus.long, sound: focus.sound }
  };
}

// read from storage and not from memory, another tab may have saved something newer
// returns null when the tasks can not be read, so a storage problem never looks like deleting everything
function readLocal() {
  const tasks = readJson(TASKS_KEY);
  if (!Array.isArray(tasks)) {
    return null;
  }
  const local = new Map();
  tasks.forEach(function (item, index) {
    const task = normalizeTask(item || {}, index);
    if (!isUntouchedSample(task)) {
      local.set("task:" + task.id, task);
    }
  });
  cleanSessions(readJson(FOCUS_SESSIONS_KEY)).forEach(function (entry) {
    if (!entry.sample) {
      local.set("session:" + entry.id, entry);
    }
  });
  local.set("settings:main", cleanSettings({
    name: readStorage(NAME_KEY),
    dayMinutes: readStorage(DAY_MINUTES_KEY),
    focus: readJson(FOCUS_SETTINGS_KEY)
  }));
  return local;
}

// when a record was changed, always after the version it was based on
function changeTime(state, key, data) {
  if (!state.started) {
    // the first time an account meets this browser, only real dates can win from the account
    if (key.startsWith("task:")) {
      return data.updatedAt || LONG_AGO;
    }
    return key.startsWith("session:") ? data.date + "T00:00:00.000Z" : LONG_AGO;
  }
  const known = state.known[key];
  return new Date(Math.max(Date.now(), known ? Date.parse(known[1]) + 1 : 0)).toISOString();
}

// compare with what was last synced and note the changes, returns if there are any
function noteChanges(state, local) {
  local.forEach(function (data, key) {
    const print = fingerprint(data);
    const known = state.known[key];
    if (known && known[0] === print) {
      delete state.pending[key];
    } else if (!state.pending[key] || state.pending[key].print !== print) {
      state.pending[key] = { print: print, at: changeTime(state, key, data) };
    }
  });

  // the oldest sessions are dropped here when the list is full, that is not deleting them
  const isFull = [...local.keys()].filter(function (key) { return key.startsWith("session:"); }).length >= MAX_SESSIONS;
  Object.keys(state.known).forEach(function (key) {
    if (local.has(key) || (isFull && key.startsWith("session:"))) {
      return;
    }
    if (!state.pending[key] || state.pending[key].print !== "") {
      state.pending[key] = { print: "", at: changeTime(state, key) };
    }
  });
  Object.keys(state.pending).forEach(function (key) {
    if (!local.has(key) && !state.known[key]) {
      delete state.pending[key];
    }
  });
  return Object.keys(state.pending).length > 0;
}

// ---- changes from the account

function cleanRecord(kind, id, data) {
  if (kind === "task") {
    return normalizeTask({ ...data, id: id }, 0);
  }
  if (kind === "session") {
    return cleanSessions([{ ...data, id: id, sample: false }])[0] || null;
  }
  return cleanSettings(data);
}

// save and check that it really was saved
function store(key, value) {
  const text = JSON.stringify(value);
  writeStorage(key, text);
  if (readStorage(key) !== text) {
    throw new CloudError("failed", "storage");
  }
}

function applyRows(state, rows) {
  const local = readLocal();
  if (!local) {
    throw new CloudError("failed", "storage");
  }
  noteChanges(state, local);
  const changed = new Set();

  rows.forEach(function (row) {
    const key = row.kind + ":" + row.id;
    const mine = state.pending[key];
    state.cursor = Math.max(state.cursor, Number(row.rev));
    const lead = mine ? Date.parse(mine.at) - Date.parse(row.changed_at) : -1;
    // on the first meeting a tie goes to the account, so a new browser's defaults do not replace real settings
    if (lead > 0 || (lead === 0 && state.started)) {
      // the change made here is newer, it goes out next
      state.known[key] = ["", row.changed_at];
      return;
    }
    delete state.pending[key];
    if (row.deleted) {
      delete state.known[key];
      if (local.delete(key)) {
        changed.add(row.kind);
      }
      return;
    }
    const data = cleanRecord(row.kind, row.id, row.data || {});
    if (!data) {
      return;
    }
    const print = fingerprint(data);
    if (row.kind === "settings" && !state.started && data.name === "") {
      // a name typed here before signing in is worth keeping, it goes out with the next push
      data.name = local.get(key).name;
    }
    if (!local.has(key) || fingerprint(local.get(key)) !== fingerprint(data)) {
      local.set(key, data);
      changed.add(row.kind);
    }
    state.known[key] = [print, row.changed_at];
  });

  saveLocal(local, changed, !state.started && rows.some(function (row) { return row.kind === "task" && !row.deleted; }));
  saveState(state);
}

function saveLocal(local, changed, dropSamples) {
  function list(kind) {
    return [...local].filter(function (entry) { return entry[0].startsWith(kind + ":"); }).map(function (entry) { return entry[1]; });
  }
  if (changed.has("task") || dropSamples) {
    // the untouched samples only make way when the account brings real tasks
    const samples = dropSamples ? [] : readJson(TASKS_KEY).map(normalizeTask).filter(isUntouchedSample);
    app.tasks = samples.concat(list("task")).sort(function (a, b) { return a.id - b.id; });
    store(TASKS_KEY, app.tasks);
  }
  if (changed.has("session")) {
    const samples = cleanSessions(readJson(FOCUS_SESSIONS_KEY)).filter(function (entry) { return entry.sample; });
    app.sessions = cleanSessions(samples.concat(list("session")).sort(function (a, b) { return a.date.localeCompare(b.date); }));
    store(FOCUS_SESSIONS_KEY, app.sessions);
  }
  if (changed.has("settings")) {
    const settings = local.get("settings:main");
    writeStorage(NAME_KEY, settings.name);
    showUserName();
    setDayMinutes(settings.dayMinutes);
    // notifications are allowed per device
    restoreFocus({ ...settings.focus, notify: focusSettings.notify }, getFocusHistory());
  }
  if (changed.size > 0 || dropSamples) {
    renderApp();
  }
}

// ---- the two directions

async function pull(state) {
  let rows;
  do {
    rows = await callCloud(`/rest/v1/records?select=kind,id,data,deleted,changed_at,rev&rev=gt.${state.cursor}&order=rev.asc&limit=${PAGE_SIZE}`);
    // do not change the page under an open form, syncNow tries again a little later
    if (isBusy()) {
      throw new CloudError("busy");
    }
    applyRows(state, rows);
  } while (rows.length === PAGE_SIZE);
}

async function push(state) {
  const local = readLocal();
  if (!local) {
    throw new CloudError("failed", "storage");
  }
  noteChanges(state, local);
  const keys = Object.keys(state.pending);
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const batch = keys.slice(i, i + BATCH_SIZE).map(function (key) {
      const { print, at } = state.pending[key];
      const split = key.indexOf(":");
      return { key: key, print: print, row: {
        kind: key.slice(0, split),
        id: key.slice(split + 1),
        data: print === "" ? null : local.get(key),
        deleted: print === "",
        changed_at: at
      } };
    });
    await callCloud("/rest/v1/records?on_conflict=user_id,kind,id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: batch.map(function (item) { return item.row; })
    });
    batch.forEach(function (item) {
      if (item.print === "") {
        delete state.known[item.key];
      } else {
        state.known[item.key] = [item.print, item.row.changed_at];
      }
      delete state.pending[item.key];
    });
    saveState(state);
  }
}

function isBusy() {
  return taskModal.open || confirmModal.open || document.querySelector(".dragging, .drag-ghost") !== null;
}

// only one tab talks to the account at a time
export function withLock(action) {
  return navigator.locks ? navigator.locks.request("hazfocus-sync", action) : action();
}

async function runSync() {
  const account = getAccount();
  if (!account) {
    return;
  }
  const state = loadState(account.userId);
  if (state.userId !== account.userId) {
    setStatus("other");
    return;
  }
  setStatus("syncing");
  foldHistory();
  await pull(state);
  state.started = true;
  saveState(state);
  await push(state);
  setStatus("synced");
}

let running = null;
let isQuiet = false;

// a sync that starts by itself
function syncQuietly() {
  if (!running) {
    isQuiet = true;
  }
  return startSync();
}

// a sync someone asked for
export function syncNow() {
  isQuiet = false;
  return startSync();
}

function startSync() {
  clearTimeout(timer);
  if (!getAccount()) {
    return Promise.resolve();
  }
  if (running) {
    return running;
  }
  // say so right away, it may have to wait for another tab first
  if (status.name !== "other") {
    setStatus("syncing");
  }
  running = withLock(runSync).catch(function (error) {
    const kind = error instanceof CloudError ? error.kind : "failed";
    if (kind === "busy") {
      syncSoon(3000);
    } else {
      setStatus(kind);
    }
    if (kind === "failed") {
      console.warn("sync failed:", error.message);
    }
  }).finally(function () {
    running = null;
  });
  return running;
}

function syncSoon(delay) {
  clearTimeout(timer);
  timer = setTimeout(syncQuietly, delay);
}

// note a change right away, so it keeps its own time when it can only be sent later
function handleLocalChange() {
  const account = getAccount();
  if (!account) {
    return;
  }
  withLock(async function () {
    const state = loadState(account.userId);
    const local = readLocal();
    if (!state.started || state.userId !== account.userId || !local) {
      return;
    }
    const before = JSON.stringify(state.pending);
    const hasChanges = noteChanges(state, local);
    if (JSON.stringify(state.pending) !== before) {
      saveState(state);
    }
    if (hasChanges) {
      syncSoon(1500);
    }
  });
}

export function setupSync() {
  onStorageWrite(function (key) {
    if (syncedKeys.includes(key) || key === FOCUS_HISTORY_KEY) {
      // several keys are often saved together
      queueChange();
    }
  });
  window.addEventListener("online", syncQuietly);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      syncQuietly();
    }
  });
  setInterval(function () {
    if (!document.hidden && status.name !== "signedout") {
      syncQuietly();
    }
  }, 60000);
}

let queued = false;
function queueChange() {
  if (queued) {
    return;
  }
  queued = true;
  setTimeout(function () {
    queued = false;
    handleLocalChange();
  }, 0);
}
