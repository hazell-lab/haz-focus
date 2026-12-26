// starts the app
import { getSyncWarning, setupAccount } from "./account.js";
import { handleCardClick, handleMoveChange } from "./actions.js";
import { downloadBackup, handleBackupFile } from "./backup.js";
import {
  clearFormErrors,
  closeOnBackdropClick,
  closeTaskModal,
  handleConfirmOk,
  handleFormSubmit,
  handleModalMouseDown,
  openConfirm,
  openTaskModal,
  showEstimateTip
} from "./dialogs.js";
import {
  addTaskBtn,
  agenda,
  areaList,
  boardView,
  cancelBtn,
  categoryButtons,
  categoryInput,
  clearFiltersBtn,
  closeModalBtn,
  confirmCancelBtn,
  confirmModal,
  confirmOkBtn,
  deleteAllBtn,
  dropLists,
  dueInput,
  emptyAddBtn,
  exportBtn,
  filterCategory,
  filterDue,
  filterPriority,
  filterStatus,
  filterToggle,
  header,
  importBtn,
  importInput,
  menuBtn,
  mobileAddBtn,
  nameForm,
  navItems,
  overlay,
  quickAddForm,
  quickAddInput,
  resetSamplesBtn,
  searchInput,
  sortSelect,
  taskForm,
  taskListView,
  taskModal,
  themeBtn,
  themeSwitch,
  titleInput,
  toolbar
} from "./dom.js";
import {
  cancelTouchDrag,
  clearDragState,
  handleDragLeave,
  handleDragOver,
  handleDragStart,
  handleDrop,
  handleTouchEnd,
  handleTouchMove,
  handleTouchStart
} from "./drag.js";
import { loadFilters, syncFilterControls } from "./filters.js";
import {
  clearFilters,
  closeSidebar,
  handleFilterChange,
  handleSearch,
  openFromHash,
  openSidebar,
  selectCategory,
  setView
} from "./navigation.js";
import { FOCUS_KEY, FOCUS_SESSIONS_KEY, TASKS_KEY } from "./config.js";
import { getTodayString } from "./dates.js";
import { setupDay } from "./day.js";
import { setupPlan } from "./plan.js";
import { handleNameSubmit, showGreeting, showUserName } from "./profile.js";
import { setupQuickAdd } from "./quickadd.js";
import { renderApp } from "./render.js";
import { setupReview } from "./review.js";
import { loadSessions } from "./sessions.js";
import { app } from "./state.js";
import { getSampleTasks, loadTasks, normalizeTask, saveTasks } from "./tasks.js";
import { loadTheme, toggleTheme } from "./theme.js";
import {
  followOtherTab,
  loadFocus,
  resetTimer,
  setImmersive,
  setupFocusListeners,
  toggleTimer,
  updateTimerDisplay
} from "./timer.js";
import { showToast } from "./toast.js";

// add all event listeners
function setupEventListeners() {
  // sidebar
  menuBtn.addEventListener("click", openSidebar);
  overlay.addEventListener("click", closeSidebar);

  navItems.forEach(function (item) {
    item.addEventListener("click", function () {
      setView(item.dataset.view);
    });
  });

  categoryButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      selectCategory(button.dataset.category);
    });
  });

  // header
  searchInput.addEventListener("input", handleSearch);
  themeBtn.addEventListener("click", toggleTheme);
  themeSwitch.addEventListener("click", toggleTheme);

  addTaskBtn.addEventListener("click", function () {
    openTaskModal();
  });

  emptyAddBtn.addEventListener("click", function () {
    openTaskModal();
  });

  mobileAddBtn.addEventListener("click", function () {
    openTaskModal();
  });

  // dashboard links like view today
  document.querySelectorAll("[data-goto]").forEach(function (button) {
    button.addEventListener("click", function () {
      setView(button.dataset.goto);
    });
  });

  // agenda rows open the task
  agenda.addEventListener("click", handleCardClick);

  // area rows open the category
  areaList.addEventListener("click", function (event) {
    const row = event.target.closest("[data-area]");
    if (row) {
      selectCategory(row.dataset.area);
    }
  });

  // show a hairline under the header once the page scrolls
  window.addEventListener("scroll", function () {
    header.classList.toggle("scrolled", window.scrollY > 4);
  }, { passive: true });

  // open and close the filter panel on small screens
  filterToggle.addEventListener("click", function () {
    const isOpen = toolbar.classList.toggle("filters-open");
    filterToggle.setAttribute("aria-expanded", String(isOpen));
  });

  // filters
  [filterStatus, filterPriority, filterCategory, filterDue, sortSelect].forEach(function (select) {
    select.addEventListener("change", handleFilterChange);
  });

  clearFiltersBtn.addEventListener("click", clearFilters);

  // task cards
  boardView.addEventListener("click", handleCardClick);
  taskListView.addEventListener("click", handleCardClick);
  boardView.addEventListener("change", handleMoveChange);
  taskListView.addEventListener("change", handleMoveChange);

  // drag and drop
  boardView.addEventListener("dragstart", handleDragStart);
  boardView.addEventListener("dragend", clearDragState);

  // touch drag and drop
  boardView.addEventListener("touchstart", handleTouchStart, { passive: true });
  boardView.addEventListener("touchmove", handleTouchMove, { passive: false });
  boardView.addEventListener("touchend", handleTouchEnd);
  boardView.addEventListener("touchcancel", cancelTouchDrag);

  dropLists.forEach(function (list) {
    list.addEventListener("dragover", handleDragOver);
    list.addEventListener("dragleave", handleDragLeave);
    list.addEventListener("drop", handleDrop);
  });

  // task form
  taskForm.addEventListener("submit", handleFormSubmit);
  closeModalBtn.addEventListener("click", closeTaskModal);
  cancelBtn.addEventListener("click", closeTaskModal);
  titleInput.addEventListener("input", clearFormErrors);
  dueInput.addEventListener("change", clearFormErrors);
  categoryInput.addEventListener("change", showEstimateTip);
  taskModal.addEventListener("mousedown", handleModalMouseDown);
  taskModal.addEventListener("click", closeOnBackdropClick);

  // confirm modal
  confirmOkBtn.addEventListener("click", handleConfirmOk);
  confirmCancelBtn.addEventListener("click", function () {
    confirmModal.close();
  });
  confirmModal.addEventListener("mousedown", handleModalMouseDown);
  confirmModal.addEventListener("click", closeOnBackdropClick);

  // settings
  resetSamplesBtn.addEventListener("click", function () {
    openConfirm("Load sample tasks", "This will replace all your tasks with the sample tasks." + getSyncWarning(), "Load samples", function () {
      app.tasks = getSampleTasks().map(normalizeTask);
      saveTasks();
      renderApp();
      showToast("Sample tasks loaded");
    }, false);
  });

  deleteAllBtn.addEventListener("click", function () {
    openConfirm("Delete all tasks", "Are you sure you want to delete every task?" + getSyncWarning(), "Delete all", function () {
      app.tasks = [];
      saveTasks();
      renderApp();
      showToast("All tasks deleted", "delete");
    });
  });

  // backup
  exportBtn.addEventListener("click", downloadBackup);
  importBtn.addEventListener("click", function () {
    importInput.click();
  });
  importInput.addEventListener("change", handleBackupFile);

  // profile name
  nameForm.addEventListener("submit", handleNameSubmit);

  // keyboard shortcuts
  document.addEventListener("keydown", handleShortcuts);
}

// views for the number keys
const shortcutViews = ["dashboard", "all", "today", "upcoming", "completed", "focus", "review"];

// handle keyboard shortcuts
function handleShortcuts(event) {
  if (event.key === "Escape") {
    // leave distraction-free mode first
    if (document.body.classList.contains("immersive") && !taskModal.open && !confirmModal.open) {
      setImmersive(false);
      return;
    }
    // clear the search box first, then close the menu
    if (document.activeElement === searchInput && searchInput.value !== "") {
      searchInput.value = "";
      handleSearch();
      return;
    }
    closeSidebar();
    return;
  }

  // ignore shortcuts while typing, with modifier keys or when a dialog is open
  const target = event.target;
  const isTyping = target.closest("input, textarea, select, [contenteditable]");
  if (isTyping || event.ctrlKey || event.metaKey || event.altKey || taskModal.open || confirmModal.open) {
    return;
  }

  if (event.key === "n" || event.key === "N") {
    event.preventDefault();
    openTaskModal();
  } else if ((event.key === "q" || event.key === "Q") && !quickAddForm.hidden) {
    event.preventDefault();
    quickAddInput.focus();
  } else if (event.key === "/") {
    event.preventDefault();
    searchInput.focus();
  } else if (/^[1-7]$/.test(event.key)) {
    setView(shortcutViews[Number(event.key) - 1]);
  } else if (app.view === "focus") {
    // timer keys, buttons keep their own space and enter behaviour
    if (event.key === " " && !target.closest("button")) {
      event.preventDefault();
      toggleTimer();
    } else if (event.key === "r" || event.key === "R") {
      resetTimer();
    } else if (event.key === "f" || event.key === "F") {
      setImmersive(!document.body.classList.contains("immersive"));
    }
  }
}

// install support and offline use, only works over http or https
function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) {
    return;
  }
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {
      // the app still works without it, just not offline
    });
  });
}

function init() {
  loadTheme();
  loadSessions();
  loadTasks();
  loadFilters();
  syncFilterControls();
  showGreeting();
  showUserName();
  setupEventListeners();
  setupFocusListeners();
  setupQuickAdd();
  setupPlan();
  setupDay();
  setupReview();
  loadFocus();
  // the focus timer shortcut from the installed app
  openFromHash();
  window.addEventListener("hashchange", openFromHash);
  renderApp();
  document.querySelector(".app").classList.remove("is-loading");
  registerServiceWorker();
  setupAccount();

  // another tab saved something, show it here too so an old copy never overwrites it
  window.addEventListener("storage", function (event) {
    if (event.newValue === null) {
      return;
    }
    if (event.key === TASKS_KEY) {
      loadTasks();
      renderApp();
    } else if (event.key === FOCUS_SESSIONS_KEY) {
      loadSessions();
      renderApp();
    } else if (event.key === FOCUS_KEY) {
      followOtherTab();
    }
  });

  // refresh dates when the user comes back to the tab,
  // so "due today" and "overdue" stay correct after midnight
  let shownDay = getTodayString();
  function refreshDates() {
    shownDay = getTodayString();
    showGreeting();
    renderApp();
    updateTimerDisplay();
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      refreshDates();
    }
  });
  // also when the page stays open all day
  setInterval(function () {
    if (document.hidden) {
      return;
    }
    if (shownDay === getTodayString()) {
      showGreeting();
    } else {
      refreshDates();
    }
  }, 60000);
}

init();
