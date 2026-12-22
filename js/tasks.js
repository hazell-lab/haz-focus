// the task list: samples, saving, loading and rules
import { categories, priorityOrder, statuses, TASKS_KEY } from "./config.js";
import { addDays, getTodayString } from "./dates.js";
import { app } from "./state.js";
import { readStorage, writeStorage } from "./storage.js";

// check if a task is overdue
export function isOverdue(task) {
  return Boolean(task.dueDate) && task.dueDate < getTodayString() && task.status !== "completed";
}

// check if a task is due today
export function isDueToday(task) {
  return task.dueDate === getTodayString();
}

// check if an open task needs attention today, because it is due or overdue
export function needsToday(task) {
  return task.status !== "completed" && (isDueToday(task) || isOverdue(task));
}

// check if a task is due in the future
export function isUpcoming(task) {
  return Boolean(task.dueDate) && task.dueDate > getTodayString() && task.status !== "completed";
}

// get sample tasks for first visit
export function getSampleTasks() {
  const now = Date.now();
  const today = getTodayString();

  return [
    {
      id: now + 1,
      title: "Finish JavaScript practice",
      description: "Complete the weather dashboard exercises and push them to github.",
      category: "coding",
      priority: "high",
      dueDate: addDays(2),
      status: "inprogress",
      createdAt: today
    },
    {
      id: now + 2,
      title: "Revise database notes",
      description: "Go through sql joins and normalization.",
      category: "study",
      priority: "medium",
      dueDate: addDays(5),
      status: "todo",
      createdAt: today
    },
    {
      id: now + 3,
      title: "Workout",
      description: "30 minute run and stretching.",
      category: "fitness",
      priority: "low",
      dueDate: today,
      status: "completed",
      createdAt: today,
      completedAt: today
    },
    {
      id: now + 4,
      title: "Update portfolio",
      description: "Add the new projects and refresh the about section.",
      category: "coding",
      priority: "high",
      dueDate: today,
      status: "todo",
      createdAt: today
    },
    {
      id: now + 5,
      title: "Prepare internship resume",
      description: "Update skills and add project links.",
      category: "work",
      priority: "high",
      dueDate: addDays(-1),
      status: "todo",
      createdAt: today
    },
    // finished earlier this week, so the last 7 days chart is not empty on a first visit
    sampleDone(now + 6, "Submit networking lab report", "study", "medium", -1),
    sampleDone(now + 7, "Fix navbar on mobile", "coding", "medium", -3),
    sampleDone(now + 8, "Morning run", "fitness", "low", -3),
    sampleDone(now + 9, "Email internship coordinator", "work", "high", -5),
    sampleDone(now + 10, "Read operating systems chapter 4", "study", "low", -6)
  ];
}

// a sample task that was completed a few days ago
function sampleDone(id, title, category, priority, daysAgo) {
  return {
    id: id,
    title: title,
    description: "",
    category: category,
    priority: priority,
    dueDate: addDays(daysAgo),
    status: "completed",
    createdAt: addDays(daysAgo - 2),
    completedAt: addDays(daysAgo)
  };
}

// a new id that no other task uses, even when two are added in the same millisecond
export function createTaskId() {
  let id = Date.now();
  while (app.tasks.some(function (task) { return task.id === id; })) {
    id += 1;
  }
  return id;
}

// remember when a task was last changed
export function markChanged(task) {
  task.updatedAt = new Date().toISOString();
}

// save tasks
export function saveTasks() {
  writeStorage(TASKS_KEY, JSON.stringify(app.tasks));
}

// get saved tasks
export function loadTasks() {
  const saved = readStorage(TASKS_KEY);

  // first visit, use sample tasks
  if (saved === null) {
    app.tasks = getSampleTasks();
    saveTasks();
    return;
  }

  try {
    app.tasks = JSON.parse(saved);
  } catch (error) {
    app.tasks = [];
  }

  if (!Array.isArray(app.tasks)) {
    app.tasks = [];
  }

  // fix tasks with missing or broken fields so the app does not crash
  app.tasks = app.tasks
    .filter(function (task) {
      return task && typeof task === "object";
    })
    .map(normalizeTask);
}

// make sure a task has every field with a valid value
export function normalizeTask(task, index) {
  return {
    id: Number(task.id) || Date.now() + index,
    title: String(task.title || "Untitled task"),
    description: String(task.description || ""),
    category: categories.includes(task.category) ? task.category : "personal",
    priority: priorityOrder[task.priority] ? task.priority : "medium",
    dueDate: typeof task.dueDate === "string" ? task.dueDate : "",
    status: statuses.includes(task.status) ? task.status : "todo",
    createdAt: task.createdAt || getTodayString(),
    // only kept when known, older tasks have no completion date
    completedAt: task.status === "completed" && typeof task.completedAt === "string" ? task.completedAt : "",
    // when it was last changed, blank for tasks saved before this was recorded
    updatedAt: typeof task.updatedAt === "string" && !Number.isNaN(Date.parse(task.updatedAt)) ? task.updatedAt : ""
  };
}

// change status and remember the day a task was completed
export function setTaskStatus(task, newStatus) {
  if (newStatus === "completed" && task.status !== "completed") {
    task.completedAt = getTodayString();
  } else if (newStatus !== "completed") {
    task.completedAt = "";
  }
  task.status = newStatus;
}
