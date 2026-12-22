// changing views, the phone menu, search and filters
import { pagesWithoutTasks } from "./config.js";
import {
  content,
  filterCategory,
  filterDue,
  filterPriority,
  filterStatus,
  menuBtn,
  overlay,
  searchInput,
  sidebar,
  sortSelect
} from "./dom.js";
import { filters, saveFilters, syncFilterControls } from "./filters.js";
import { renderApp } from "./render.js";
import { app } from "./state.js";

// search while typing
export function handleSearch() {
  filters.search = searchInput.value;

  // leave pages without a task list so results are visible
  if (pagesWithoutTasks.includes(app.view)) {
    app.view = "all";
  }

  renderApp();
}

// read filter boxes
export function handleFilterChange() {
  filters.status = filterStatus.value;
  filters.priority = filterPriority.value;
  filters.category = filterCategory.value;
  filters.due = filterDue.value;
  filters.sort = sortSelect.value;

  saveFilters();
  renderApp();
}

// reset all filters
export function clearFilters() {
  filters.search = "";
  filters.status = "all";
  filters.priority = "all";
  filters.category = "all";
  filters.due = "all";
  filters.sort = app.view === "upcoming" ? "due" : "newest";

  syncFilterControls();
  saveFilters();
  renderApp();
}

// open the mobile sidebar
export function openSidebar() {
  sidebar.classList.add("open");
  overlay.classList.add("show");
  menuBtn.setAttribute("aria-expanded", "true");

  // move keyboard focus into the menu
  const activeItem = sidebar.querySelector(".nav-item.active, .category-item.active") || sidebar.querySelector("button");
  activeItem.focus();
}

// close the mobile sidebar
export function closeSidebar() {
  const wasOpen = sidebar.classList.contains("open");

  sidebar.classList.remove("open");
  overlay.classList.remove("show");
  menuBtn.setAttribute("aria-expanded", "false");

  // give focus back to the menu button if focus was inside the menu
  if (wasOpen && sidebar.contains(document.activeElement)) {
    menuBtn.focus();
  }
}

// change the current view
export function setView(view) {
  app.view = view;

  // all tasks should show every category again
  if (view === "all") {
    filters.category = "all";
  }

  // upcoming tasks are sorted by nearest due date
  if (view === "upcoming") {
    filters.sort = "due";
  }

  syncFilterControls();
  saveFilters();
  closeSidebar();
  renderApp();
  playViewTransition();
  window.scrollTo(0, 0);
}

// fade the content in after the view changes
function playViewTransition() {
  content.classList.remove("view-enter");
  // force a reflow so the animation can restart
  void content.offsetWidth;
  content.classList.add("view-enter");
}

// filter by a category from the sidebar
export function selectCategory(category) {
  if (app.view === "all" && filters.category === category) {
    filters.category = "all";
  } else {
    filters.category = category;
  }

  app.view = "all";

  syncFilterControls();
  saveFilters();
  closeSidebar();
  renderApp();
  playViewTransition();
  window.scrollTo(0, 0);
}

// start the app
// #focus in the address opens the timer
export function openFromHash() {
  if (location.hash === "#focus") {
    setView("focus");
    history.replaceState(null, "", location.pathname + location.search);
  }
}
