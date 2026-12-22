// draws the whole page for the current view
import { renderTasks } from "./cards.js";
import { pagesWithoutTasks, pageTitles } from "./config.js";
import { renderAgenda, renderAreas, renderAreaSummary, renderWeek, updateStatistics } from "./dashboard.js";
import {
  categoryButtons,
  categoryCounts,
  dashboardSection,
  filterBadge,
  filterSelects,
  focusView,
  hero,
  navCountAll,
  navCountCompleted,
  navCountToday,
  navCountUpcoming,
  navItems,
  pageTitle,
  quickAddForm,
  settingsView,
  toolbar,
  toolbarTitle
} from "./dom.js";
import { filters, getVisibleTasks, isNarrowed } from "./filters.js";
import { renderPlan } from "./plan.js";
import { renderReview } from "./review.js";
import { app } from "./state.js";
import { isUpcoming, needsToday } from "./tasks.js";
import { dropClosedFocusTask, getTimerTitlePrefix, renderFocusTasks, setImmersive } from "./timer.js";
import { capitalize, plural } from "./utils.js";

// show or hide sections for the current view
function updateViewLayout() {
  hero.hidden = app.view !== "dashboard";
  dashboardSection.hidden = app.view !== "dashboard";
  quickAddForm.hidden = pagesWithoutTasks.includes(app.view) || app.view === "completed";
  settingsView.hidden = app.view !== "settings";
  focusView.hidden = app.view !== "focus";
  toolbar.hidden = pagesWithoutTasks.includes(app.view)
    || (app.view === "today" && !isNarrowed() && getVisibleTasks().length === 0);

  // distraction-free mode only makes sense on the focus page
  if (app.view !== "focus") {
    setImmersive(false);
  }
}

// highlight the active menu item
function updateSidebar() {
  const categoryMode = app.view === "all" && filters.category !== "all";

  navItems.forEach(function (item) {
    const isActive = item.dataset.view === app.view && !categoryMode;
    item.classList.toggle("active", isActive);
    if (isActive) {
      item.setAttribute("aria-current", "page");
    } else {
      item.removeAttribute("aria-current");
    }
  });

  categoryButtons.forEach(function (button) {
    button.classList.toggle("active", categoryMode && button.dataset.category === filters.category);
  });
}

// update the page title
function updatePageTitle() {
  let title = pageTitles[app.view];

  if (app.view === "all" && filters.category !== "all") {
    title = capitalize(filters.category) + " tasks";
  }

  pageTitle.textContent = title;
  document.title = getTimerTitlePrefix() + title + " | HazFocus";
}

// update sidebar counts
function updateCounts() {
  navCountAll.textContent = app.tasks.length;
  navCountToday.textContent = app.tasks.filter(needsToday).length;
  navCountUpcoming.textContent = app.tasks.filter(isUpcoming).length;
  navCountCompleted.textContent = app.tasks.filter(function (task) {
    return task.status === "completed";
  }).length;

  // count tasks in each category
  const counts = app.tasks.reduce(function (result, task) {
    result[task.category] = (result[task.category] || 0) + 1;
    return result;
  }, {});

  categoryCounts.forEach(function (element) {
    element.textContent = counts[element.dataset.categoryCount] || 0;
  });
}

// update the whole page
export function renderApp() {
  dropClosedFocusTask();
  updateViewLayout();
  updateSidebar();
  updatePageTitle();
  updateStatistics();
  updateCounts();
  updateFilterState();
  if (app.view === "dashboard") {
    renderAgenda();
    renderAreas();
    renderWeek();
  }
  renderAreaSummary();
  if (app.view === "focus") {
    renderFocusTasks();
  }
  renderPlan();
  renderReview();
  renderTasks();
}

// show which filters are active
function updateFilterState() {
  let active = 0;
  filterSelects.forEach(function (select) {
    const isSet = select.value !== "all";
    select.parentElement.classList.toggle("is-set", isSet);
    if (isSet) {
      active += 1;
    }
  });
  filterBadge.textContent = active;
  filterBadge.hidden = active === 0;

  const useBoard = app.view === "dashboard" || app.view === "all";
  const hasPlan = app.view === "today" && !isNarrowed();
  toolbarTitle.textContent = useBoard ? "Board" : plural(getVisibleTasks().length, "task") + (hasPlan ? " due, not in your plan" : "");
}
