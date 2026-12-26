// adding a task from one line, like: lab report fri #study !high ~2
import { addTask } from "./actions.js";
import { categories } from "./config.js";
import { addDays, dayHeading, daysFromToday, formatDateInput, shortDayDate } from "./dates.js";
import { quickAddForm, quickAddInput, quickAddPreview } from "./dom.js";
import { filters } from "./filters.js";
import { app } from "./state.js";
import { focusSettings } from "./timer.js";
import { capitalize, escapeHtml, formatMinutes } from "./utils.js";

const HINT = "Try: <span>Lab report fri #study !high ~2</span> where ~2 is two focus sessions";
const MAX_ESTIMATE = 24 * 60;

const priorityWords = { h: "high", high: "high", m: "medium", med: "medium", medium: "medium", l: "low", low: "low" };
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// #study, also shortened like #stu when only one category fits
function readCategory(word) {
  const name = word.slice(1).toLowerCase();
  const matches = categories.filter(function (category) { return category.startsWith(name); });
  return name && matches.length === 1 ? matches[0] : "";
}

// ~2 sessions, ~45m, ~2h or ~1h30m, returns minutes
function readEstimate(word) {
  const text = word.slice(1).toLowerCase();
  let minutes = 0;
  if (/^\d{1,2}$/.test(text)) {
    minutes = Number(text) * focusSettings.focus;
  } else {
    const parts = text.match(/^(?:(\d{1,2}(?:\.5)?)h)?(?:(\d{1,3})m?)?$/);
    if (parts && (parts[1] || parts[2])) {
      minutes = Number(parts[1] || 0) * 60 + Number(parts[2] || 0);
    }
  }
  return minutes > 0 && minutes <= MAX_ESTIMATE ? minutes : 0;
}

// the place of a day or month in its list, also shortened to three letters or more, -1 when it is another word
function findName(names, word) {
  return word.length < 3 ? -1 : names.findIndex(function (name) { return name.startsWith(word); });
}

// the next monday, tuesday and so on, never today
function readWeekday(word) {
  const index = findName(weekdays, word);
  if (index === -1) {
    return "";
  }
  const days = (index - new Date().getDay() + 7) % 7 || 7;
  return addDays(days);
}

// a day and month in the next twelve months, blank when it does not exist
function readDayMonth(day, month) {
  const now = new Date();
  for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
    const date = new Date(year, month, day);
    if (date.getMonth() !== month || date.getDate() !== day) {
      continue;
    }
    const text = formatDateInput(date);
    if (daysFromToday(text) >= 0) {
      return text;
    }
  }
  return "";
}

// a date at the end of the words, returns the date and how many words it used
function readDate(words) {
  const last = (words[words.length - 1] || "").toLowerCase();
  const before = (words[words.length - 2] || "").toLowerCase();

  const names = { today: 0, tonight: 0, tomorrow: 1, tmr: 1, tmrw: 1 };
  if (Object.hasOwn(names, last)) {
    return { date: addDays(names[last]), used: 1 };
  }

  const weekday = readWeekday(last);
  if (weekday) {
    return { date: weekday, used: 1 };
  }

  // 25/12, day first
  const slash = last.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (slash) {
    return { date: readDayMonth(Number(slash[1]), Number(slash[2]) - 1), used: 1 };
  }

  // 25 dec or dec 25
  const pair = [[before, last], [last, before]].find(function (item) {
    return /^\d{1,2}$/.test(item[0]) && findName(months, item[1]) !== -1;
  });
  if (pair) {
    return { date: readDayMonth(Number(pair[0]), findName(months, pair[1])), used: 2 };
  }
  return { date: "", used: 0 };
}

// split one line into the parts of a task
function parseQuickAdd(text) {
  const result = { title: "", category: "", priority: "", dueDate: "", estimate: 0 };
  let words = text.trim().split(/\s+/).filter(Boolean).filter(function (word) {
    if (word[0] === "#" && readCategory(word)) {
      result.category = readCategory(word);
      return false;
    }
    if (word[0] === "!" && Object.hasOwn(priorityWords, word.slice(1).toLowerCase())) {
      result.priority = priorityWords[word.slice(1).toLowerCase()];
      return false;
    }
    if (word[0] === "~" && readEstimate(word)) {
      result.estimate = readEstimate(word);
      return false;
    }
    return true;
  });

  // only at the end and never the whole title, so "Monday notes" keeps its name
  const found = readDate(words);
  if (found.date && words.length > found.used) {
    let rest = words.slice(0, -found.used);
    if (rest.length > 1 && /^(on|by|due|for)$/i.test(rest[rest.length - 1])) {
      rest = rest.slice(0, -1);
    }
    result.dueDate = found.date;
    words = rest;
  }
  result.title = words.join(" ");
  return result;
}

// friday 25 dec style text for a due date
function describeDate(date) {
  return daysFromToday(date) <= 1 ? dayHeading(date) : shortDayDate(date);
}

// show what was understood while typing
function showPreview() {
  quickAddInput.removeAttribute("aria-invalid");
  quickAddPreview.classList.remove("is-error");
  if (quickAddInput.value.trim() === "") {
    quickAddPreview.innerHTML = HINT;
    return;
  }
  const data = parseQuickAdd(quickAddInput.value);
  const parts = [
    data.dueDate ? `Due ${describeDate(data.dueDate)}` : "",
    data.category ? capitalize(data.category) : "",
    data.priority ? `${capitalize(data.priority)} priority` : "",
    data.estimate ? formatMinutes(data.estimate) : ""
  ].filter(Boolean);
  quickAddPreview.innerHTML = [`<strong>${escapeHtml(data.title || "Add a title")}</strong>`]
    .concat(parts.map(function (part) { return `<span class="quick-part">${part}</span>`; }))
    .join("");
}

function showError(message) {
  quickAddInput.setAttribute("aria-invalid", "true");
  quickAddPreview.classList.add("is-error");
  quickAddPreview.textContent = message;
}

function handleSubmit(event) {
  event.preventDefault();
  const data = parseQuickAdd(quickAddInput.value);
  if (data.title.length < 3) {
    showError("Title must be at least 3 characters.");
    return;
  }
  if (data.title.length > 80) {
    showError("Title must be 80 characters or less.");
    return;
  }

  // on today, a task without a date goes into today's plan instead of disappearing
  const planToday = app.view === "today" && !data.dueDate;
  let message = "Task added";
  if (planToday) {
    message = "Added to today's plan";
  } else if (data.dueDate) {
    message = `Task added for ${describeDate(data.dueDate).replace(/^To/, "to")}`;
  }

  addTask({
    title: data.title,
    description: "",
    category: data.category || (filters.category !== "all" ? filters.category : "personal"),
    priority: data.priority || "medium",
    dueDate: data.dueDate,
    status: "todo",
    estimate: data.estimate,
    planToday: planToday
  }, message);
  quickAddInput.value = "";
  showPreview();
}

export function setupQuickAdd() {
  quickAddForm.addEventListener("submit", handleSubmit);
  quickAddInput.addEventListener("input", showPreview);
  quickAddInput.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && quickAddInput.value !== "") {
      event.stopPropagation();
      quickAddInput.value = "";
      showPreview();
    }
  });
  showPreview();
}
