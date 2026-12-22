// every element the app reads or changes

// sidebar elements
export const sidebar = document.getElementById("sidebar");
export const overlay = document.getElementById("overlay");
export const menuBtn = document.getElementById("menu-btn");
export const navItems = document.querySelectorAll(".nav-item");
export const categoryButtons = document.querySelectorAll(".category-item");
export const navCountAll = document.getElementById("nav-count-all");
export const navCountToday = document.getElementById("nav-count-today");
export const navCountUpcoming = document.getElementById("nav-count-upcoming");
export const navCountCompleted = document.getElementById("nav-count-completed");
export const categoryCounts = document.querySelectorAll("[data-category-count]");

// header elements
export const pageTitle = document.getElementById("page-title");
export const greetingText = document.getElementById("greeting-text");
export const currentDateText = document.getElementById("current-date");
export const searchInput = document.getElementById("search-input");
export const themeBtn = document.getElementById("theme-btn");
export const themeIcon = document.getElementById("theme-icon");
export const addTaskBtn = document.getElementById("add-task-btn");
export const mobileAddBtn = document.getElementById("mobile-add-btn");
export const header = document.querySelector(".header");
export const content = document.getElementById("content");

// dashboard elements
export const hero = document.getElementById("hero");
export const dashboardSection = document.getElementById("dashboard-section");
export const statToday = document.getElementById("stat-today");
export const statCompleted = document.getElementById("stat-completed");
export const statPending = document.getElementById("stat-pending");
export const statOverdue = document.getElementById("stat-overdue");
export const progressText = document.getElementById("progress-text");
export const progressPercent = document.getElementById("progress-percent");
export const progressBar = document.getElementById("progress-bar");
export const progressFill = document.getElementById("progress-fill");
export const productivityMessage = document.getElementById("productivity-message");
export const statOverdueWrap = document.getElementById("stat-overdue-wrap");
export const agenda = document.getElementById("agenda");
export const areaList = document.getElementById("area-list");
export const areasBlock = document.getElementById("areas-block");
export const weekChart = document.getElementById("week-chart");
export const weekSummary = document.getElementById("week-summary");
export const weekTableBody = document.querySelector("#week-table tbody");
export const areaSummary = document.getElementById("area-summary");

// toolbar elements
export const toolbar = document.getElementById("toolbar");
export const filterStatus = document.getElementById("filter-status");
export const filterPriority = document.getElementById("filter-priority");
export const filterCategory = document.getElementById("filter-category");
export const filterDue = document.getElementById("filter-due");
export const sortSelect = document.getElementById("sort-select");
export const clearFiltersBtn = document.getElementById("clear-filters-btn");
export const filterToggle = document.getElementById("filter-toggle");
export const filterBadge = document.getElementById("filter-badge");
export const toolbarTitle = document.getElementById("toolbar-title");
export const filterSelects = [filterStatus, filterPriority, filterCategory, filterDue];

// task area elements
export const boardView = document.getElementById("board-view");
export const taskListView = document.getElementById("task-list-view");
export const taskGrid = document.getElementById("task-grid");
export const emptyState = document.getElementById("empty-state");
export const emptyText = document.getElementById("empty-text");
export const emptyAddBtn = document.getElementById("empty-add-btn");
export const dropLists = document.querySelectorAll(".task-list");

// settings elements
export const accountSection = document.getElementById("account-section");
export const accountTitle = document.getElementById("account-title");
export const accountStatus = document.getElementById("account-status");
export const accountLive = document.getElementById("account-live");
export const accountSignInBtn = document.getElementById("account-sign-in");
export const accountSyncBtn = document.getElementById("account-sync");
export const accountSignOutBtn = document.getElementById("account-sign-out");
export const accountOther = document.getElementById("account-other");
export const accountReplaceBtn = document.getElementById("account-replace");
export const accountDeleteRow = document.getElementById("account-delete-row");
export const accountDeleteBtn = document.getElementById("account-delete");
export const settingsView = document.getElementById("settings-view");
export const themeSwitch = document.getElementById("theme-switch");
export const resetSamplesBtn = document.getElementById("reset-samples-btn");
export const deleteAllBtn = document.getElementById("delete-all-btn");
export const exportBtn = document.getElementById("export-btn");
export const importBtn = document.getElementById("import-btn");
export const importInput = document.getElementById("import-input");
export const nameForm = document.getElementById("name-form");
export const nameInput = document.getElementById("name-input");
export const heroName = document.getElementById("hero-name");
export const profileName = document.getElementById("profile-name");
export const profileAvatar = document.getElementById("profile-avatar");

// task modal elements
export const taskModal = document.getElementById("task-modal");
export const taskForm = document.getElementById("task-form");
export const modalTitle = document.getElementById("task-modal-title");
export const titleInput = document.getElementById("task-title");
export const descriptionInput = document.getElementById("task-description");
export const categoryInput = document.getElementById("task-category");
export const priorityInput = document.getElementById("task-priority");
export const dueInput = document.getElementById("task-due");
export const statusInput = document.getElementById("task-status");
export const estimateInput = document.getElementById("task-estimate");
export const estimateTip = document.getElementById("estimate-tip");
export const planTodayInput = document.getElementById("task-plan");
export const titleError = document.getElementById("title-error");
export const dueError = document.getElementById("due-error");
export const submitBtn = document.getElementById("submit-btn");
export const closeModalBtn = document.getElementById("close-modal-btn");
export const cancelBtn = document.getElementById("cancel-btn");

// confirm modal elements
export const confirmModal = document.getElementById("confirm-modal");
export const confirmTitle = document.getElementById("confirm-title");
export const confirmMessage = document.getElementById("confirm-message");
export const confirmOkBtn = document.getElementById("confirm-ok-btn");
export const confirmCancelBtn = document.getElementById("confirm-cancel-btn");

// toast container
export const toastContainer = document.getElementById("toast-container");

// quick add elements
export const quickAddForm = document.getElementById("quick-add");
export const quickAddInput = document.getElementById("quick-input");
export const quickAddPreview = document.getElementById("quick-preview");

// plan my day elements
export const planView = document.getElementById("plan-view");
export const planTimeSelect = document.getElementById("plan-time");
export const dayView = document.getElementById("day-view");
export const dayClock = document.getElementById("day-clock");
export const dayNext = document.getElementById("day-next");
export const dayDetail = document.getElementById("day-detail");
export const dayPlanBtn = document.getElementById("day-plan-btn");
export const dayLine = document.getElementById("day-line");
export const dayBand = document.getElementById("day-band");
export const planSummary = document.getElementById("plan-summary");
export const planList = document.getElementById("plan-list");
export const planFillBtn = document.getElementById("plan-fill");
export const planClearBtn = document.getElementById("plan-clear");
export const planAddRow = document.getElementById("plan-add-row");
export const planAddSelect = document.getElementById("plan-add-select");
export const planAddBtn = document.getElementById("plan-add-btn");
export const planLeftover = document.getElementById("plan-leftover");
export const planLeftoverText = document.getElementById("plan-leftover-text");
export const planLive = document.getElementById("plan-live");

// weekly review elements
export const reviewView = document.getElementById("review-view");
export const reviewRange = document.getElementById("review-range");
export const reviewPrev = document.getElementById("review-prev");
export const reviewNext = document.getElementById("review-next");
export const reviewBody = document.getElementById("review-body");

// focus timer elements
export const focusView = document.getElementById("focus-view");
export const modeButtons = document.querySelectorAll(".mode-btn");
export const dialNumbers = document.getElementById("dial-numbers");
export const ringProgress = document.getElementById("ring-progress");
export const timerTime = document.getElementById("timer-time");
export const timerLabel = document.getElementById("timer-label");
export const cycleDots = document.getElementById("cycle-dots");
export const timerToggle = document.getElementById("timer-toggle");
export const timerToggleIcon = document.getElementById("timer-toggle-icon");
export const timerToggleText = document.getElementById("timer-toggle-text");
export const timerReset = document.getElementById("timer-reset");
export const timerSkip = document.getElementById("timer-skip");
export const focusTaskSelect = document.getElementById("focus-task-select");
export const focusTaskDone = document.getElementById("focus-task-done");
export const focusTaskTime = document.getElementById("focus-task-time");
export const focusToday = document.getElementById("focus-today");
export const immersiveBtn = document.getElementById("immersive-btn");
export const immersiveText = document.getElementById("immersive-text");
export const navTimer = document.getElementById("nav-timer");
export const focusMinutesInput = document.getElementById("focus-minutes");
export const shortMinutesInput = document.getElementById("short-minutes");
export const longMinutesInput = document.getElementById("long-minutes");
export const soundSwitch = document.getElementById("sound-switch");
export const notifySwitch = document.getElementById("notify-switch");
