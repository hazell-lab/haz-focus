// task cards, the board and the lists
import { pagesWithoutTasks, statuses, statusLabels } from "./config.js";
import {
  dayHeading,
  daysFromToday,
  formatDate,
  formatShortDate,
  getTodayString,
  headingDate,
  shortDayDate
} from "./dates.js";
import { boardView, emptyAddBtn, emptyState, emptyText, taskGrid, taskListView } from "./dom.js";
import { filters, getVisibleTasks, hasActiveFilters, isNarrowed } from "./filters.js";
import { getFocusByTask } from "./sessions.js";
import { app } from "./state.js";
import { isDueToday, isOverdue, isPlannedToday } from "./tasks.js";
import { capitalize, escapeHtml, formatMinutes, icon } from "./utils.js";

// describe when a task is due, like today, tomorrow or 3 days overdue
function describeDue(task) {
  if (!task.dueDate) {
    return "";
  }
  const today = new Date(getTodayString());
  const due = new Date(task.dueDate);
  const days = Math.round((due - today) / 86400000);

  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Tomorrow";
  }
  if (days === -1) {
    return "Yesterday";
  }
  return formatShortDate(task.dueDate);
}

// build html for one task card
function createTaskCard(task, canDrag, focusByTask) {
  const isDone = task.status === "completed";
  let dueClass = "";
  let dueText = describeDue(task);

  if (isOverdue(task)) {
    dueClass = "due-overdue";
    dueText = dueText + " · Overdue";
  } else if (isDueToday(task) && !isDone) {
    dueClass = "due-today";
  }

  const description = task.description
    ? `<p class="task-desc">${escapeHtml(task.description)}</p>`
    : "";

  const dueMeta = task.dueDate
    ? `<span class="meta ${dueClass}" title="Due ${formatDate(task.dueDate)}">${icon("i-calendar")}${dueText}</span>`
    : "";

  const focusMinutes = focusByTask[task.id] || 0;
  let focusMeta = "";
  if (focusMinutes > 0 && task.estimate > 0) {
    focusMeta = `<span class="meta ${focusMinutes > task.estimate ? "is-over" : ""}" title="Focused so far, of the time planned">${icon("i-focus")}${formatMinutes(focusMinutes)}<span class="visually-hidden"> focused</span> of ${formatMinutes(task.estimate)}</span>`;
  } else if (focusMinutes > 0) {
    focusMeta = `<span class="meta" title="Finished focus time on this task">${icon("i-focus")}${formatMinutes(focusMinutes)}<span class="visually-hidden"> focused</span></span>`;
  } else if (task.estimate > 0) {
    focusMeta = `<span class="meta" title="Time planned for this task">${icon("i-focus")}${formatMinutes(task.estimate)}<span class="visually-hidden"> planned</span></span>`;
  }

  // on the today page a due task can go straight into the plan
  const planButton = app.view === "today" && !isDone && !isPlannedToday(task)
    ? `<button type="button" class="action-btn action-plan" data-action="plan" data-id="${task.id}" aria-label="Add to today's plan: ${escapeHtml(task.title)}" title="Add to today's plan">${icon("i-plan")}</button>`
    : "";

  const completeAction = isDone ? "restore" : "complete";
  const completeLabel = isDone ? "Restore task" : "Complete task";
  const draggableAttr = canDrag ? 'draggable="true"' : "";

  // options for the move select box
  const moveOptions = statuses
    .map(function (status) {
      const selected = status === task.status ? "selected" : "";
      return `<option value="${status}" ${selected}>${statusLabels[status]}</option>`;
    })
    .join("");

  return `
    <article class="task-card ${isDone ? "is-completed" : ""}" data-id="${task.id}" data-priority="${task.priority}" ${draggableAttr}>
      <button type="button" class="check" data-action="${completeAction}" data-id="${task.id}" aria-label="${completeLabel}: ${escapeHtml(task.title)}" title="${completeLabel}">
        ${icon("i-check")}
      </button>

      <div class="task-body">
        <h3 class="task-title"><span class="task-title-text">${escapeHtml(task.title)}</span></h3>
        ${description}

        <div class="card-meta">
          <span class="meta prio-${task.priority}" title="${capitalize(task.priority)} priority">
            <span class="prio-bars" aria-hidden="true"><i></i><i></i><i></i></span>${capitalize(task.priority)}
          </span>
          ${dueMeta}
          ${focusMeta}
          <span class="meta meta-cat"><span class="category-dot dot-${task.category}"></span>${capitalize(task.category)}</span>
          <label class="visually-hidden" for="move-${task.id}">Status of ${escapeHtml(task.title)}</label>
          <select class="move-select" id="move-${task.id}" data-id="${task.id}">
            ${moveOptions}
          </select>
        </div>
      </div>

      <div class="card-actions ${planButton ? "has-plan" : ""}">
        ${planButton}
        <button type="button" class="action-btn action-edit" data-action="edit" data-id="${task.id}" aria-label="Edit task: ${escapeHtml(task.title)}" title="Edit">
          ${icon("i-edit")}
        </button>
        <button type="button" class="action-btn action-delete" data-action="delete" data-id="${task.id}" aria-label="Delete task: ${escapeHtml(task.title)}" title="Delete">
          ${icon("i-trash")}
        </button>
      </div>
    </article>
  `;
}

// show tasks in the kanban columns
function renderBoard(visibleTasks) {
  const focusByTask = getFocusByTask();
  statuses.forEach(function (status) {
    const columnTasks = visibleTasks.filter(function (task) {
      return task.status === status;
    });

    const listElement = document.getElementById("list-" + status);
    const countElement = document.getElementById("column-count-" + status);

    countElement.textContent = columnTasks.length;

    if (columnTasks.length === 0) {
      listElement.innerHTML = '<p class="column-empty">Nothing here yet. Drag a task in.</p>';
      return;
    }

    listElement.innerHTML = columnTasks
      .map(function (task) {
        return createTaskCard(task, true, focusByTask);
      })
      .join("");
  });
}

// show tasks in a simple grid
function renderList(visibleTasks) {
  const focusByTask = getFocusByTask();
  // today, and lists sorted by due date, read like a schedule with day headings
  const groupByDay = app.view === "today" || (filters.sort === "due" && app.view !== "completed");

  if (!groupByDay) {
    taskGrid.innerHTML = visibleTasks
      .map(function (task) {
        return createTaskCard(task, false, focusByTask);
      })
      .join("");
    return;
  }

  const groups = [];
  visibleTasks.forEach(function (task) {
    let key = "none";
    let title = "No due date";
    let date = "";
    if (task.dueDate && isOverdue(task)) {
      key = "overdue";
      title = "Overdue";
    } else if (task.dueDate) {
      key = task.dueDate;
      title = dayHeading(task.dueDate);
      // days far away read better as a date
      if (daysFromToday(task.dueDate) > 6 || daysFromToday(task.dueDate) < 0) {
        title = shortDayDate(task.dueDate);
      } else {
        date = headingDate(task.dueDate);
      }
    }
    let group = groups.find(function (item) {
      return item.key === key;
    });
    if (!group) {
      group = { key: key, title: title, date: date, tasks: [] };
      groups.push(group);
    }
    group.tasks.push(task);
  });

  // overdue comes first, the rest keeps the chosen order
  groups.sort(function (a, b) {
    return Number(b.key === "overdue") - Number(a.key === "overdue");
  });

  taskGrid.innerHTML = groups
    .map(function (group) {
      return `
        <section class="schedule-group ${group.key === "overdue" ? "is-overdue" : ""}" aria-label="${group.title}">
          <h3 class="schedule-day"><span>${group.title}</span>${group.date ? `<span class="agenda-date">${group.date}</span>` : ""}<span class="schedule-count">${group.tasks.length}</span></h3>
          <div class="schedule-items">${group.tasks.map(function (task) { return createTaskCard(task, false, focusByTask); }).join("")}</div>
        </section>
      `;
    })
    .join("");
}

// get the empty state message
function getEmptyMessage() {
  if (app.tasks.length === 0) {
    return "No tasks yet. Create your first task.";
  }
  if (filters.search.trim() !== "") {
    return "No matching tasks found.";
  }
  if (!hasActiveFilters()) {
    if (app.view === "today") {
      return "Nothing due today and nothing overdue.";
    }
    if (app.view === "completed") {
      return "You haven't completed any tasks yet.";
    }
    if (app.view === "upcoming") {
      return "No upcoming tasks.";
    }
  }
  return "No matching tasks found.";
}

// show tasks
export function renderTasks() {
  if (pagesWithoutTasks.includes(app.view)) {
    boardView.hidden = true;
    taskListView.hidden = true;
    emptyState.hidden = true;
    return;
  }

  const visibleTasks = getVisibleTasks();
  const useBoard = app.view === "dashboard" || app.view === "all";

  // the plan already says what is left for today
  if (visibleTasks.length === 0 && app.view === "today" && !isNarrowed() && app.tasks.some(isPlannedToday)) {
    boardView.hidden = true;
    taskListView.hidden = true;
    emptyState.hidden = true;
    return;
  }

  // nothing to show
  if (visibleTasks.length === 0) {
    boardView.hidden = true;
    taskListView.hidden = true;
    emptyState.hidden = false;
    emptyText.textContent = getEmptyMessage();
    emptyAddBtn.hidden = app.tasks.length !== 0;
    return;
  }

  emptyState.hidden = true;

  if (useBoard) {
    boardView.hidden = false;
    taskListView.hidden = true;
    renderBoard(visibleTasks);
  } else {
    boardView.hidden = true;
    taskListView.hidden = false;
    renderList(visibleTasks);
  }
}
