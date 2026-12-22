// the task form and the confirm dialog
import { addTask, editTask } from "./actions.js";
import { getTodayString } from "./dates.js";
import {
  categoryInput,
  confirmMessage,
  confirmModal,
  confirmOkBtn,
  confirmTitle,
  descriptionInput,
  dueError,
  dueInput,
  estimateInput,
  estimateTip,
  modalTitle,
  planTodayInput,
  priorityInput,
  statusInput,
  submitBtn,
  taskForm,
  taskModal,
  titleError,
  titleInput
} from "./dom.js";
import { estimateOptions, getEstimateTip } from "./estimates.js";
import { app } from "./state.js";
import { isPlannedToday } from "./tasks.js";

let editingId = null;

let confirmAction = null;

// remove error messages
export function clearFormErrors() {
  titleError.textContent = "";
  dueError.textContent = "";
  titleInput.classList.remove("input-error");
  dueInput.classList.remove("input-error");
  titleInput.removeAttribute("aria-invalid");
  dueInput.removeAttribute("aria-invalid");
}

// show an error under a field
function showFieldError(input, errorElement, message) {
  errorElement.textContent = message;
  input.classList.add("input-error");
  input.setAttribute("aria-invalid", "true");
}

// open the task modal
export function openTaskModal(taskId) {
  taskForm.reset();
  clearFormErrors();

  if (taskId) {
    // edit mode
    const task = app.tasks.find(function (item) {
      return item.id === taskId;
    });

    if (!task) {
      return;
    }

    editingId = task.id;
    modalTitle.textContent = "Edit task";
    submitBtn.textContent = "Save changes";
    titleInput.value = task.title;
    descriptionInput.value = task.description;
    categoryInput.value = task.category;
    priorityInput.value = task.priority;
    dueInput.value = task.dueDate;
    statusInput.value = task.status;
    fillEstimate(task.estimate);
    planTodayInput.checked = isPlannedToday(task);
  } else {
    // add mode
    editingId = null;
    modalTitle.textContent = "New task";
    submitBtn.textContent = "Add task";
    statusInput.value = "todo";
    fillEstimate(0);
    // a task made on the today page should stay on it
    planTodayInput.checked = app.view === "today";
  }

  // new tasks cannot pick a past date in the calendar
  if (editingId === null) {
    dueInput.min = getTodayString();
  } else {
    dueInput.removeAttribute("min");
  }

  showEstimateTip();
  taskModal.showModal();
  titleInput.focus();
}

function fillEstimate(current) {
  estimateInput.innerHTML = estimateOptions(current)
    .map(function (choice) { return `<option value="${choice.value}">${choice.text}</option>`; })
    .join("");
  estimateInput.value = current;
}

// how earlier tasks in this category went
export function showEstimateTip() {
  const tip = getEstimateTip(categoryInput.value);
  estimateTip.textContent = tip;
  estimateTip.hidden = tip === "";
}

// close the task modal
export function closeTaskModal() {
  taskModal.close();
  editingId = null;
}

// check the form
function validateForm() {
  let isValid = true;
  clearFormErrors();

  const title = titleInput.value.trim();

  if (title === "") {
    showFieldError(titleInput, titleError, "Please enter a task title.");
    isValid = false;
  } else if (title.length < 3) {
    showFieldError(titleInput, titleError, "Title must be at least 3 characters.");
    isValid = false;
  }

  // new tasks cannot have a due date in the past
  if (dueInput.value !== "" && editingId === null && dueInput.value < getTodayString()) {
    showFieldError(dueInput, dueError, "Due date cannot be in the past.");
    isValid = false;
  }

  // focus the first field with an error
  if (!isValid) {
    if (titleInput.classList.contains("input-error")) {
      titleInput.focus();
    } else {
      dueInput.focus();
    }
  }

  return isValid;
}

// save the form
export function handleFormSubmit(event) {
  event.preventDefault();

  if (!validateForm()) {
    return;
  }

  const data = {
    title: titleInput.value.trim(),
    description: descriptionInput.value.trim(),
    category: categoryInput.value,
    priority: priorityInput.value,
    dueDate: dueInput.value,
    status: statusInput.value,
    estimate: Number(estimateInput.value),
    planToday: planTodayInput.checked
  };

  if (editingId !== null) {
    editTask(editingId, data);
  } else {
    addTask(data);
  }

  closeTaskModal();
}

// open the confirm modal
// isDanger makes the button red, use it for delete actions
export function openConfirm(title, message, buttonText, action, isDanger) {
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  confirmOkBtn.textContent = buttonText;
  confirmOkBtn.className = isDanger === false ? "btn btn-primary" : "btn btn-danger";
  confirmAction = action;
  confirmModal.showModal();
}

// run the confirmed action
export function handleConfirmOk() {
  const action = confirmAction;
  confirmAction = null;
  confirmModal.close();

  if (action) {
    action();
  }
}

// remember where the mouse was pressed
// so selecting text in an input and releasing outside does not close the modal
let pressedOnBackdrop = false;

export function handleModalMouseDown(event) {
  pressedOnBackdrop = event.target === event.currentTarget;
}

// close a modal when the dark area is clicked
export function closeOnBackdropClick(event) {
  if (pressedOnBackdrop && event.target === event.currentTarget) {
    event.currentTarget.close();
  }
  pressedOnBackdrop = false;
}
