// the day as a line of real hours, with the time now and today's plan on it
import { dayBand, dayClock, dayDetail, dayLine, dayNext, dayPlanBtn, dayView } from "./dom.js";
import { isNarrowed } from "./filters.js";
import { clockTime, getDayMinutes, getFocusedToday, getOpenPlan, getPlan, getSchedule } from "./plan.js";
import { app } from "./state.js";
import { escapeHtml, formatMinutes, plural } from "./utils.js";

const wideScreen = window.matchMedia("(min-width: 721px)");

// the hours around now: half a day on wide screens, less on phones
function getHours(now, end) {
  if (wideScreen.matches) {
    const start = Math.floor(now) - 2;
    return { from: start, to: Math.min(Math.max(start + 12, Math.ceil(end)), start + 20) };
  }
  const from = Math.floor(now - 0.25);
  return { from: from, to: Math.min(Math.max(from + 6, Math.ceil(end)), from + 10) };
}

function drawLine(schedule, now, left) {
  const last = schedule.length > 0 ? schedule[schedule.length - 1].end : 0;
  const hours = getHours(now, now + last / 60);
  const span = hours.to - hours.from;
  function place(hour) {
    return ((hour - hours.from) / span) * 100;
  }
  function box(from, to) {
    return `left: ${place(from)}%; width: ${((to - from) / span) * 100}%`;
  }

  const parts = [];
  for (let hour = hours.from; hour < hours.to; hour++) {
    // the marker stands where the number of this hour would be, and the clock already says it
    const number = hour === Math.floor(now) ? "" : (hour + 24) % 24;
    parts.push(`<span class="day-hour" style="${box(hour, hour + 1)}">${number}</span>`);
  }
  if (left > 0) {
    parts.push(`<span class="day-free" style="${box(now, now + left / 60)}"></span>`);
  }
  schedule.forEach(function (item) {
    const from = now + item.start / 60;
    const to = now + item.end / 60;
    parts.push(`<span class="day-block dot-${item.task.category}" style="${box(from, to)}"><span>${escapeHtml(item.task.title)}</span></span>`);
  });
  parts.push(`<span class="day-now" style="left: ${place(now)}%"></span>`);
  dayLine.innerHTML = parts.join("");
}

function describeDay(schedule, left) {
  if (schedule.length > 0) {
    const end = clockTime(schedule[schedule.length - 1].end);
    dayNext.textContent = "Next: " + schedule[0].task.title;
    dayDetail.textContent = `${plural(schedule.length, "task")} planned, done around ${end} if you start now.`;
    return;
  }
  dayNext.textContent = getPlan().length > 0 ? "Your plan is finished" : "Nothing planned yet";
  dayDetail.textContent = left > 0 ? `${formatMinutes(left)} free today.` : "Your time for today is used.";
}

export function renderDay() {
  const isToday = app.view === "today" && !isNarrowed();
  dayView.hidden = app.view !== "dashboard" && !isToday;
  if (dayView.hidden) {
    return;
  }
  const date = new Date();
  const now = date.getHours() + date.getMinutes() / 60;
  const schedule = getSchedule(getOpenPlan());
  const left = getDayMinutes() - getFocusedToday();

  dayClock.textContent = clockTime(0);
  describeDay(schedule, left);
  drawLine(schedule, now, left);
  dayBand.hidden = left <= 0;
  dayBand.textContent = left > 0 ? `The lighter band is the ${formatMinutes(left)} you have left.` : "";
  dayPlanBtn.hidden = isToday;
  dayPlanBtn.textContent = schedule.length > 0 ? "Open plan" : "Plan my day";
}

export function setupDay() {
  wideScreen.addEventListener("change", renderDay);
  setInterval(function () {
    if (!document.hidden) {
      renderDay();
    }
  }, 15000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      renderDay();
    }
  });
}
