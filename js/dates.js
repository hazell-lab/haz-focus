// date helpers, days are kept as yyyy-mm-dd text

// turn a date object into yyyy-mm-dd
export function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// get today's date as yyyy-mm-dd
export function getTodayString() {
  return formatDateInput(new Date());
}

// get a date a few days from today
export function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatDateInput(date);
}

// show a friendly date like 15 oct 2026
export function formatDate(dateString) {
  if (!dateString) {
    return "No due date";
  }
  const parts = dateString.split("-");
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

// get a greeting for the time of day
export function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

// short date for cards, like 15 nov (year only when it is not this year)
export function formatShortDate(dateString) {
  const parts = dateString.split("-");
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const options = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) {
    options.year = "numeric";
  }
  return date.toLocaleDateString("en-GB", options);
}

// turn yyyy-mm-dd into a local date
function parseDate(dateString) {
  const parts = dateString.split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

// whole days from today, negative for the past
export function daysFromToday(dateString) {
  return Math.round((parseDate(dateString) - parseDate(getTodayString())) / 86400000);
}

// a heading like today, tomorrow or monday
export function dayHeading(dateString) {
  const days = daysFromToday(dateString);
  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Tomorrow";
  }
  return weekdayName(dateString);
}

export function weekdayName(dateString) {
  return parseDate(dateString).toLocaleDateString("en-GB", { weekday: "long" });
}

// the seven days of a week from monday, 0 is this week and -1 the one before
export function getWeekDays(offset) {
  const sinceMonday = (new Date().getDay() + 6) % 7;
  return [0, 1, 2, 3, 4, 5, 6].map(function (day) {
    return addDays(day - sinceMonday + offset * 7);
  });
}

// date shown next to a day heading, without repeating the weekday
export function headingDate(dateString, isPlain) {
  const days = daysFromToday(dateString);
  if (!isPlain && (days === 0 || days === 1)) {
    return shortDayDate(dateString);
  }
  return parseDate(dateString).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// a short date like sun 15 nov
export function shortDayDate(dateString) {
  return parseDate(dateString).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
