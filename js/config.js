// fixed labels, limits and storage keys

// storage keys
export const TASKS_KEY = "HazFocus-tasks";
export const FILTERS_KEY = "HazFocus-filters";
export const THEME_KEY = "HazFocus-theme";
export const NAME_KEY = "HazFocus-name";
export const FOCUS_KEY = "HazFocus-focus";
export const FOCUS_SETTINGS_KEY = "HazFocus-focus-settings";
export const FOCUS_LOG_KEY = "HazFocus-focus-log";
export const FOCUS_HISTORY_KEY = "HazFocus-focus-history";
export const FOCUS_SESSIONS_KEY = "HazFocus-focus-sessions";
export const DAY_MINUTES_KEY = "HazFocus-day-minutes";
export const SYNC_KEY = "HazFocus-sync";
export const CLOUD_SESSION_KEY = "HazFocus-cloud-session";
export const CLOUD_VERIFIER_KEY = "HazFocus-cloud-verifier";
export const DEFAULT_NAME = "";

// what belongs to a person next to their tasks and focus sessions
export const personalKeys = [NAME_KEY, FOCUS_KEY, FOCUS_SETTINGS_KEY, FOCUS_LOG_KEY, FOCUS_HISTORY_KEY, DAY_MINUTES_KEY];

// labels and settings
export const statuses = ["todo", "inprogress", "completed"];
export const categories = ["personal", "study", "work", "coding", "fitness"];
export const statusLabels = {
  todo: "To do",
  inprogress: "In progress",
  completed: "Completed"
};
export const toastMessages = {
  todo: "Task moved to todo",
  inprogress: "Task moved to in progress",
  completed: "Task completed"
};
export const priorityOrder = { high: 1, medium: 2, low: 3 };
export const pageTitles = {
  dashboard: "Dashboard",
  all: "All tasks",
  today: "Today",
  upcoming: "Upcoming",
  completed: "Completed",
  focus: "Focus",
  review: "Weekly review",
  settings: "Settings"
};
// pages that do not show a list of tasks
export const pagesWithoutTasks = ["focus", "review", "settings"];
