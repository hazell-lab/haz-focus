// filtering, searching and sorting
import { FILTERS_KEY, priorityOrder } from "./config.js";
import { filterCategory, filterDue, filterPriority, filterStatus, searchInput, sortSelect } from "./dom.js";
import { app } from "./state.js";
import { readStorage, writeStorage } from "./storage.js";
import { isDueToday, isOverdue, isPlannedToday, isUpcoming, needsToday } from "./tasks.js";

export let filters = {
  search: "",
  status: "all",
  priority: "all",
  category: "all",
  due: "all",
  sort: "newest"
};

// save selected filters
export function saveFilters() {
  const data = {
    status: filters.status,
    priority: filters.priority,
    category: filters.category,
    due: filters.due,
    sort: filters.sort
  };
  writeStorage(FILTERS_KEY, JSON.stringify(data));
}

// get saved filters
export function loadFilters() {
  const saved = readStorage(FILTERS_KEY);
  if (!saved) {
    return;
  }

  try {
    const data = JSON.parse(saved);
    filters = Object.assign({}, filters, data, { search: "" });
  } catch (error) {
    // ignore broken data
  }
}

// show saved filters in the select boxes
export function syncFilterControls() {
  filterStatus.value = filters.status;
  filterPriority.value = filters.priority;
  filterCategory.value = filters.category;
  filterDue.value = filters.due;
  sortSelect.value = filters.sort;
  searchInput.value = filters.search;
}

// pick tasks for the current view
function filterByView(list) {
  if (app.view === "today") {
    return list.filter(function (task) {
      // planned tasks are in the plan above the list
      return needsToday(task) && (isNarrowed() || !isPlannedToday(task));
    });
  }
  if (app.view === "upcoming") {
    return list.filter(isUpcoming);
  }
  if (app.view === "completed") {
    return list.filter(function (task) {
      return task.status === "completed";
    });
  }
  return list;
}

// search tasks
function searchTasks(list) {
  const text = filters.search.trim().toLowerCase();
  if (text === "") {
    return list;
  }

  return list.filter(function (task) {
    return (
      task.title.toLowerCase().includes(text) ||
      task.description.toLowerCase().includes(text) ||
      task.category.toLowerCase().includes(text)
    );
  });
}

// filter tasks
function filterTasks(list) {
  return list.filter(function (task) {
    if (filters.status !== "all" && task.status !== filters.status) {
      return false;
    }
    if (filters.priority !== "all" && task.priority !== filters.priority) {
      return false;
    }
    if (filters.category !== "all" && task.category !== filters.category) {
      return false;
    }
    if (filters.due === "today" && !isDueToday(task)) {
      return false;
    }
    if (filters.due === "upcoming" && !isUpcoming(task)) {
      return false;
    }
    if (filters.due === "overdue" && !isOverdue(task)) {
      return false;
    }
    return true;
  });
}

// sort tasks
function sortTasks(list) {
  const sorted = list.slice();

  sorted.sort(function (a, b) {
    if (filters.sort === "oldest") {
      return a.id - b.id;
    }

    if (filters.sort === "due") {
      // tasks without a due date go last
      if (!a.dueDate && !b.dueDate) {
        return 0;
      }
      if (!a.dueDate) {
        return 1;
      }
      if (!b.dueDate) {
        return -1;
      }
      return a.dueDate.localeCompare(b.dueDate);
    }

    if (filters.sort === "priority") {
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    }

    if (filters.sort === "alphabetical") {
      return a.title.localeCompare(b.title);
    }

    // newest first
    return b.id - a.id;
  });

  return sorted;
}

// get the tasks that should be shown
export function getVisibleTasks() {
  let list = app.tasks;
  list = filterByView(list);
  list = searchTasks(list);
  list = filterTasks(list);
  list = sortTasks(list);
  return list;
}

// check if a search or filter hides some tasks
export function isNarrowed() {
  return filters.search.trim() !== "" || hasActiveFilters();
}

// check if any filter is active
export function hasActiveFilters() {
  return (
    filters.status !== "all" ||
    filters.priority !== "all" ||
    filters.category !== "all" ||
    filters.due !== "all"
  );
}
