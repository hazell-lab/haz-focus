// adding, editing, moving and deleting tasks
import { toastMessages } from "./config.js";
import { getTodayString } from "./dates.js";
import { openConfirm, openTaskModal } from "./dialogs.js";
import { planTask } from "./plan.js";
import { renderApp } from "./render.js";
import { app } from "./state.js";
import { createTaskId, isPlannedToday, markChanged, saveTasks, setPlanned, setTaskStatus } from "./tasks.js";
import { showToast } from "./toast.js";
import { prefersReducedMotion } from "./utils.js";

// add new task
export function addTask(data, message) {
  const newTask = {
    id: createTaskId(),
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    dueDate: data.dueDate,
    status: data.status,
    createdAt: getTodayString(),
    completedAt: data.status === "completed" ? getTodayString() : "",
    updatedAt: "",
    estimate: data.estimate || 0,
    plannedFor: "",
    planOrder: 0
  };
  if (data.planToday) {
    setPlanned(newTask, true);
  }
  markChanged(newTask);

  app.tasks.push(newTask);
  saveTasks();
  renderApp();
  showToast(message || "Task added");
}

// update task
export function editTask(id, data) {
  const task = app.tasks.find(function (item) {
    return item.id === id;
  });

  if (!task) {
    return;
  }

  task.title = data.title;
  task.description = data.description;
  task.category = data.category;
  task.priority = data.priority;
  task.dueDate = data.dueDate;
  task.estimate = data.estimate;
  if (data.planToday !== isPlannedToday(task)) {
    setPlanned(task, data.planToday);
  }
  setTaskStatus(task, data.status);
  markChanged(task);

  saveTasks();
  renderApp();
  showToast("Task updated");
}

// delete task
function deleteTask(id) {
  app.tasks = app.tasks.filter(function (task) {
    return task.id !== id;
  });

  saveTasks();
  renderApp();
  showToast("Task deleted", "delete");
}

// move task to another column
export function moveTask(id, newStatus) {
  const task = app.tasks.find(function (item) {
    return item.id === id;
  });

  if (!task || task.status === newStatus) {
    return;
  }

  const wasCompleted = task.status === "completed";
  setTaskStatus(task, newStatus);
  markChanged(task);

  saveTasks();
  renderApp();

  if (newStatus === "completed") {
    showToast(toastMessages.completed);
  } else if (wasCompleted) {
    showToast("Task restored");
  } else {
    showToast(toastMessages[newStatus]);
  }
}

// complete task
export function completeTask(id) {
  moveTask(id, "completed");
}

// restore a completed task
function restoreTask(id) {
  moveTask(id, "todo");
}

// ask before deleting a task
function confirmDeleteTask(id) {
  openConfirm("Delete task", "Are you sure you want to delete this task?", "Delete", function () {
    deleteTask(id);
  });
}

// handle clicks on card buttons
export function handleCardClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === "complete") {
    const card = button.closest(".task-card");
    if (card && !prefersReducedMotion()) {
      // let the check and strike animation play before the card moves
      card.classList.add("is-completing");
      button.disabled = true;
      setTimeout(function () {
        completeTask(id);
      }, 380);
    } else {
      completeTask(id);
    }
  } else if (action === "restore") {
    restoreTask(id);
  } else if (action === "edit") {
    openTaskModal(id);
  } else if (action === "plan") {
    planTask(id);
  } else if (action === "delete") {
    confirmDeleteTask(id);
  }
}

// handle the move select box on a card
export function handleMoveChange(event) {
  if (!event.target.classList.contains("move-select")) {
    return;
  }
  moveTask(Number(event.target.dataset.id), event.target.value);
}
