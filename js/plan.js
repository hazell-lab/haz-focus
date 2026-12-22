// plan my day: choose tasks for today and see if they fit in the time there is
import { handleCardClick } from "./actions.js";
import { DAY_MINUTES_KEY, priorityOrder } from "./config.js";
import { dayHeading, daysFromToday, getTodayString, shortDayDate } from "./dates.js";
import {
  planAddBtn,
  planAddRow,
  planAddSelect,
  planBar,
  planClearBtn,
  planFillBtn,
  planLeftover,
  planLeftoverText,
  planList,
  planLive,
  planSummary,
  planTimeSelect,
  planView
} from "./dom.js";
import { getMinutesLeft } from "./estimates.js";
import { isNarrowed } from "./filters.js";
import { setView } from "./navigation.js";
import { renderApp } from "./render.js";
import { getFocusByDay, getFocusByTask } from "./sessions.js";
import { app } from "./state.js";
import { readStorage, writeStorage } from "./storage.js";
import { isOverdue, isPlannedToday, markChanged, saveTasks, setPlanned } from "./tasks.js";
import { focusOnTask, focusSettings } from "./timer.js";
import { showToast } from "./toast.js";
import { capitalize, escapeHtml, formatMinutes, icon, plural } from "./utils.js";

const timeChoices = [30, 60, 90, 120, 180, 240, 300, 360, 420, 480, 600, 720];
const DEFAULT_MINUTES = 240;
let dayMinutes = DEFAULT_MINUTES;

// only the choices in the list are valid
export function cleanDayMinutes(value) {
  return timeChoices.includes(Number(value)) ? Number(value) : DEFAULT_MINUTES;
}

export function getDayMinutes() {
  return dayMinutes;
}

export function setDayMinutes(value) {
  dayMinutes = cleanDayMinutes(value);
  planTimeSelect.value = dayMinutes;
  writeStorage(DAY_MINUTES_KEY, String(dayMinutes));
}

// ---- the tasks in the plan

function getPlan() {
  return app.tasks.filter(isPlannedToday).sort(function (a, b) {
    return a.planOrder - b.planOrder;
  });
}

function getOpenPlan() {
  return getPlan().filter(function (task) { return task.status !== "completed"; });
}

// unfinished tasks that were planned for an earlier day
function getLeftover() {
  return app.tasks.filter(function (task) {
    return task.status !== "completed" && task.plannedFor !== "" && task.plannedFor < getTodayString();
  });
}

// open tasks that could be added, most pressing first
function getCandidates() {
  function rank(task) {
    if (isOverdue(task)) {
      return 0;
    }
    if (task.dueDate && daysFromToday(task.dueDate) === 0) {
      return 1;
    }
    return task.status === "inprogress" ? 2 : 3;
  }
  return app.tasks
    .filter(function (task) { return task.status !== "completed" && !isPlannedToday(task); })
    .sort(function (a, b) {
      return rank(a) - rank(b)
        || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
        || priorityOrder[a.priority] - priorityOrder[b.priority];
    });
}

// ---- time

// minutes on the clock after some focus minutes, with the timer's breaks in between
// a task that starts right after a full session starts after the break
function toClock(focusMinutes, isStart) {
  const sessions = focusMinutes / focusSettings.focus;
  const breaks = Math.max(isStart ? Math.floor(sessions) : Math.ceil(sessions) - 1, 0);
  const longBreaks = Math.floor(breaks / 4);
  return focusMinutes + (breaks - longBreaks) * focusSettings.short + longBreaks * focusSettings.long;
}

// when each task starts and ends, in minutes from now
function getSchedule(list) {
  const focusByTask = getFocusByTask();
  let total = 0;
  return list.map(function (task) {
    const start = toClock(total, true);
    total += getMinutesLeft(task, focusByTask);
    return { task: task, start: start, end: toClock(total, false) };
  });
}

function getPlannedMinutes(list) {
  const schedule = getSchedule(list);
  return schedule.length > 0 ? schedule[schedule.length - 1].end : 0;
}

function getFocusedToday() {
  return getFocusByDay()[getTodayString()] || 0;
}

// a time on the clock, some minutes from now
function clockTime(offset) {
  const date = new Date(Date.now() + offset * 60000);
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}

// ---- changing the plan

function changePlan(list, isPlanned) {
  list.forEach(function (task) {
    setPlanned(task, isPlanned);
    markChanged(task);
  });
  saveTasks();
  renderApp();
}

function findTask(id) {
  return app.tasks.find(function (task) { return task.id === id; });
}

export function planTask(id) {
  const task = findTask(id);
  if (task && !isPlannedToday(task)) {
    changePlan([task], true);
    showToast("Added to today's plan");
  }
}

// swap a task with the one before or after it
function moveInPlan(id, step) {
  const list = getOpenPlan();
  const index = list.findIndex(function (task) { return task.id === id; });
  const other = list[index + step];
  if (index === -1 || !other) {
    return;
  }
  const order = list[index].planOrder;
  list[index].planOrder = other.planOrder;
  other.planOrder = order;
  markChanged(list[index]);
  markChanged(other);
  saveTasks();
  renderPlan();
  planLive.textContent = `Moved to place ${index + step + 1} of ${list.length}`;
}

// add pressing tasks while they still fit
function fillDay() {
  const candidates = getCandidates();
  if (candidates.length === 0) {
    showToast("Every open task is already in your plan");
    return;
  }
  const plan = getOpenPlan();
  const focused = getFocusedToday();
  const added = [];
  let missed = 0;
  candidates.forEach(function (task) {
    if (focused + getPlannedMinutes(plan.concat(added, task)) <= dayMinutes) {
      added.push(task);
    } else if (task.dueDate && daysFromToday(task.dueDate) <= 0) {
      missed += 1;
    }
  });

  const missedText = missed > 0 ? `, ${plural(missed, "due task")} did not fit` : "";
  if (added.length === 0) {
    showToast("Nothing more fits in the time you have", "error");
    return;
  }
  changePlan(added, true);
  showToast(`${plural(added.length, "task")} planned${missedText}`);
}

// ---- drawing

function taskNote(task, focusByTask) {
  const focused = focusByTask[task.id] || 0;
  if (task.status === "completed") {
    return focused > 0 ? `Took ${formatMinutes(focused)}${task.estimate ? `, planned ${formatMinutes(task.estimate)}` : ""}` : "Done";
  }
  if (task.estimate === 0) {
    const counted = `No estimate, counted as ${formatMinutes(focusSettings.focus)}`;
    return focused > 0 ? `${formatMinutes(focused)} so far. ${counted}` : counted;
  }
  if (focused >= task.estimate) {
    return `<span class="is-over">${formatMinutes(focused)} so far, planned ${formatMinutes(task.estimate)}</span>`;
  }
  return focused > 0 ? `${formatMinutes(focused)} of ${formatMinutes(task.estimate)}` : formatMinutes(task.estimate);
}

function dueNote(task) {
  if (!task.dueDate || task.status === "completed") {
    return "";
  }
  if (isOverdue(task)) {
    return '<span class="due-overdue">Overdue</span>';
  }
  const days = daysFromToday(task.dueDate);
  return `<span>Due ${days <= 1 ? dayHeading(task.dueDate).toLowerCase() : shortDayDate(task.dueDate)}</span>`;
}

function planRow(item, index, count, focusByTask) {
  const task = item.task;
  const title = escapeHtml(task.title);
  const isDone = task.status === "completed";
  const time = isDone
    ? '<span class="plan-time">Done</span>'
    : `<time class="plan-time" data-offset="${item.start}">${clockTime(item.start)}</time>`;
  const actions = isDone ? "" : `
      <button type="button" class="chip-btn plan-start" data-plan="focus" data-id="${task.id}" aria-label="Focus on ${title}">${icon("i-play")}<span>Focus</span></button>
      <button type="button" class="action-btn" data-plan="up" data-id="${task.id}" aria-label="Move up: ${title}" title="Move up" ${index === 0 ? "disabled" : ""}>${icon("i-up")}</button>
      <button type="button" class="action-btn" data-plan="down" data-id="${task.id}" aria-label="Move down: ${title}" title="Move down" ${index === count - 1 ? "disabled" : ""}>${icon("i-down")}</button>
      <button type="button" class="action-btn" data-plan="remove" data-id="${task.id}" aria-label="Take out of today's plan: ${title}" title="Take out of the plan">${icon("i-close")}</button>`;
  return `
    <li class="plan-item ${isDone ? "is-completed" : ""}">
      ${time}
      <button type="button" class="check" data-action="${isDone ? "restore" : "complete"}" data-id="${task.id}" aria-label="${isDone ? "Restore task" : "Complete task"}: ${title}">${icon("i-check")}</button>
      <div class="plan-body">
        <button type="button" class="plan-title" data-action="edit" data-id="${task.id}">${title}</button>
        <p class="plan-note">
          <span><span class="category-dot dot-${task.category}"></span>${capitalize(task.category)}</span>
          <span>${taskNote(task, focusByTask)}</span>
          ${dueNote(task)}
        </p>
      </div>
      <div class="plan-actions">${actions}</div>
    </li>`;
}

// one bar for the whole day: time already focused, each planned task, then what is left
function renderBar(schedule, focused, planned) {
  const scale = Math.max(dayMinutes, focused + planned);
  const parts = [];
  if (focused > 0) {
    parts.push(`<span class="plan-part is-focused" style="width: ${(focused / scale) * 100}%"></span>`);
  }
  let from = 0;
  schedule.forEach(function (item) {
    parts.push(`<span class="plan-part dot-${item.task.category}" style="width: ${((item.end - from) / scale) * 100}%"></span>`);
    from = item.end;
  });
  if (focused + planned > dayMinutes) {
    parts.push(`<span class="plan-limit" style="left: ${(dayMinutes / scale) * 100}%"></span>`);
  }
  planBar.innerHTML = parts.join("");
}

function renderSummary(focused, planned) {
  const left = dayMinutes - focused - planned;
  const sentences = [];
  if (planned > 0) {
    sentences.push(left >= 0
      ? `<strong>${formatMinutes(planned)} planned</strong>, ${left === 0 ? "exactly the time you have" : formatMinutes(left) + " free"}.`
      : `<strong class="is-over">${formatMinutes(planned)} planned</strong>, ${formatMinutes(-left)} more than you have.`);
    sentences.push(`Done around <time data-offset="${planned}">${clockTime(planned)}</time> if you start now, breaks included.`);
  } else {
    sentences.push(left > 0 ? `<strong>${formatMinutes(left)} free.</strong>` : "<strong>Your time for today is used.</strong>");
  }
  if (focused > 0) {
    sentences.push(`${formatMinutes(focused)} focused so far.`);
  }
  planSummary.innerHTML = sentences.join(" ");
}

function renderAddRow() {
  const candidates = getCandidates();
  const chosen = planAddSelect.value;
  planAddRow.hidden = candidates.length === 0;
  planAddSelect.innerHTML = candidates
    .map(function (task) { return `<option value="${task.id}">${escapeHtml(task.title)}</option>`; })
    .join("");
  if (candidates.some(function (task) { return String(task.id) === chosen; })) {
    planAddSelect.value = chosen;
  }
}

export function renderPlan() {
  // searching and filtering show every match in one list instead
  planView.hidden = app.view !== "today" || isNarrowed();
  if (planView.hidden) {
    return;
  }

  // remember the pressed button, the list is drawn again
  const active = planList.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;

  const plan = getPlan();
  const schedule = getSchedule(getOpenPlan());
  const done = plan
    .filter(function (task) { return task.status === "completed"; })
    .map(function (task) { return { task: task, start: 0, end: 0 }; });
  const planned = schedule.length > 0 ? schedule[schedule.length - 1].end : 0;
  const focused = getFocusedToday();
  const focusByTask = getFocusByTask();

  renderBar(schedule, focused, planned);
  renderSummary(focused, planned);
  renderAddRow();

  const rows = schedule.map(function (item, index) { return planRow(item, index, schedule.length, focusByTask); })
    .concat(done.map(function (item) { return planRow(item, 0, 0, focusByTask); }));
  planList.innerHTML = rows.length > 0
    ? rows.join("")
    : '<li class="plan-empty">Nothing planned yet. Let HazFocus fill your day with what is due first, or add tasks yourself.</li>';
  planClearBtn.hidden = schedule.length === 0;

  const leftover = getLeftover();
  planLeftover.hidden = leftover.length === 0;
  planLeftoverText.textContent = `${plural(leftover.length, "task")} left from an earlier plan: ${leftover.map(function (task) { return task.title; }).slice(0, 3).join(", ")}${leftover.length > 3 ? ` and ${leftover.length - 3} more` : ""}`;

  if (active && active.id) {
    const same = planList.querySelector(`[data-plan="${active.plan}"][data-id="${active.id}"]:not(:disabled)`);
    // at the top or bottom of the list the opposite arrow is still there
    const opposite = { up: "down", down: "up" }[active.plan];
    const target = same
      || planList.querySelector(`[data-plan="${opposite}"][data-id="${active.id}"]:not(:disabled)`)
      || planList.querySelector(`[data-id="${active.id}"]:not(:disabled)`)
      || planFillBtn;
    target.focus();
  }
}

// keep the clock times right while the page stays open
function updateTimes() {
  if (app.view !== "today" || document.hidden) {
    return;
  }
  planView.querySelectorAll("[data-offset]").forEach(function (element) {
    element.textContent = clockTime(Number(element.dataset.offset));
  });
}

// ---- events

function handlePlanClick(event) {
  const button = event.target.closest("button[data-plan]");
  if (!button) {
    handleCardClick(event);
    return;
  }
  const id = Number(button.dataset.id);
  const action = button.dataset.plan;
  if (action === "focus") {
    focusOnTask(id);
    setView("focus");
  } else if (action === "up") {
    moveInPlan(id, -1);
  } else if (action === "down") {
    moveInPlan(id, 1);
  } else if (action === "remove") {
    changePlan([findTask(id)], false);
    showToast("Taken out of today's plan");
  }
}

export function setupPlan() {
  dayMinutes = cleanDayMinutes(readStorage(DAY_MINUTES_KEY));
  planTimeSelect.innerHTML = timeChoices
    .map(function (minutes) { return `<option value="${minutes}">${formatMinutes(minutes)}</option>`; })
    .join("");
  planTimeSelect.value = dayMinutes;
  planTimeSelect.addEventListener("change", function () {
    setDayMinutes(planTimeSelect.value);
    renderPlan();
  });

  planList.addEventListener("click", handlePlanClick);
  planFillBtn.addEventListener("click", fillDay);
  planAddBtn.addEventListener("click", function () {
    planTask(Number(planAddSelect.value));
  });
  planClearBtn.addEventListener("click", function () {
    changePlan(getOpenPlan(), false);
    showToast("Plan cleared, your tasks are still here");
    planFillBtn.focus();
  });
  planLeftover.addEventListener("click", function (event) {
    const button = event.target.closest("[data-leftover]");
    if (!button) {
      return;
    }
    const isCarried = button.dataset.leftover === "carry";
    const list = getLeftover();
    changePlan(list, isCarried);
    showToast(isCarried ? `${plural(list.length, "task")} moved to today` : "Left out of today's plan");
    planFillBtn.focus();
  });
  setInterval(updateTimes, 15000);
}
