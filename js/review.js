// the weekly review: what got done, where the time went and how good the estimates were
import { categories } from "./config.js";
import { getTodayString, getWeekDays, headingDate, shortDayDate, weekdayName } from "./dates.js";
import { reviewBody, reviewNext, reviewPrev, reviewRange, reviewView } from "./dom.js";
import { describePace, getComparedTasks, getPace } from "./estimates.js";
import { planTask } from "./plan.js";
import { getFocusByDay, getSessions } from "./sessions.js";
import { app } from "./state.js";
import { isPlannedToday } from "./tasks.js";
import { capitalize, escapeHtml, formatMinutes, plural } from "./utils.js";

// 0 is this week, -1 the week before
let weekOffset = 0;

// everything about one week, monday to sunday
function getWeek(offset) {
  const days = getWeekDays(offset);
  const focusByDay = getFocusByDay();
  const finished = app.tasks.filter(function (task) {
    return task.status === "completed" && days.includes(task.completedAt);
  });
  const minutesByDay = days.map(function (day) { return focusByDay[day] || 0; });
  return {
    days: days,
    finished: finished,
    minutesByDay: minutesByDay,
    minutes: minutesByDay.reduce(function (sum, minutes) { return sum + minutes; }, 0)
  };
}

function getHeadline(week) {
  if (week.finished.length === 0 && week.minutes === 0) {
    return weekOffset === 0 ? "Nothing finished yet this week" : "Nothing was recorded this week";
  }
  const parts = [`${plural(week.finished.length, "task")} finished`];
  if (week.minutes > 0) {
    parts.push(`${formatMinutes(week.minutes)} focused`);
  }
  return parts.join(", ");
}

// a week that is still going is not compared, that would always look worse
function getComparison(week) {
  if (weekOffset === 0) {
    return "So far this week.";
  }
  const before = getWeek(weekOffset - 1);
  if (before.minutes === 0 || week.minutes === 0) {
    return "";
  }
  const change = week.minutes - before.minutes;
  if (change === 0) {
    return "The same focus time as the week before.";
  }
  return `${formatMinutes(Math.abs(change))} ${change > 0 ? "more" : "less"} focus than the week before.`;
}

function renderEstimates(week) {
  const compared = getComparedTasks(week.finished);
  if (compared.length === 0) {
    return `
      <section class="review-part review-estimates">
        <h3 class="section-title">Planned and real time</h3>
        <p class="review-empty">Give a task an estimate, focus on it with the timer and finish it. The comparison shows up here.</p>
      </section>`;
  }
  const longest = Math.max(...compared.map(function (item) { return Math.max(item.planned, item.took); }));
  const rows = compared
    .sort(function (a, b) { return (b.took - b.planned) - (a.took - a.planned); })
    .map(function (item) {
      const change = item.took - item.planned;
      const label = change === 0 ? "On time" : `${formatMinutes(Math.abs(change))} ${change > 0 ? "longer" : "shorter"}`;
      return `
        <li class="compare">
          <p class="compare-title">${escapeHtml(item.task.title)}<span class="${change > 0 ? "is-over" : ""}">${label}</span></p>
          <p class="compare-row"><span>Planned</span><i class="compare-bar is-planned" style="--size: ${(item.planned / longest) * 100}%"></i><span>${formatMinutes(item.planned)}</span></p>
          <p class="compare-row"><span>Took</span><i class="compare-bar" style="--size: ${(item.took / longest) * 100}%"></i><span>${formatMinutes(item.took)}</span></p>
        </li>`;
    })
    .join("");
  const without = week.finished.length - compared.length;
  return `
    <section class="review-part review-estimates">
      <h3 class="section-title">Planned and real time</h3>
      <p class="review-lede">${compared.length === 1 ? "This task" : "These tasks"} took ${describePace(getPace(compared))}.</p>
      <ul class="compare-list">${rows}</ul>
      ${without > 0 ? `<p class="review-note">${plural(without, "finished task")} without an estimate or focus time ${without === 1 ? "is" : "are"} not shown.</p>` : ""}
    </section>`;
}

function renderDays(week) {
  const most = Math.max(...week.minutesByDay, 1);
  const today = getTodayString();
  const columns = week.days
    .map(function (day, index) {
      const minutes = week.minutesByDay[index];
      const count = week.finished.filter(function (task) { return task.completedAt === day; }).length;
      const tip = `${shortDayDate(day)}: ${minutes > 0 ? formatMinutes(minutes) : "no"} focus, ${plural(count, "task")} finished`;
      return `
        <div class="week-day ${day === today ? "is-today" : ""}" tabindex="0" role="img" aria-label="${tip}" data-tip="${tip}">
          <div class="week-plot">
            ${minutes > 0 && minutes === most ? `<span class="week-value">${formatMinutes(minutes)}</span>` : ""}
            <span class="week-bar" style="height: ${minutes === 0 ? 0 : Math.max(6, (minutes / most) * 80)}%"></span>
          </div>
          <span class="week-label">${weekdayName(day).slice(0, 3)}</span>
        </div>`;
    })
    .join("");
  return `
    <section class="review-part">
      <h3 class="section-title">Focus by day</h3>
      <div class="week-chart">${columns}</div>
    </section>`;
}

function renderCategories(week) {
  const totals = {};
  let linked = 0;
  getSessions().forEach(function (entry) {
    if (week.days.includes(entry.date) && entry.category) {
      totals[entry.category] = (totals[entry.category] || 0) + entry.minutes;
      linked += entry.minutes;
    }
  });
  if (week.minutes === 0) {
    return "";
  }
  const rows = categories
    .filter(function (category) { return totals[category]; })
    .sort(function (a, b) { return totals[b] - totals[a]; })
    .map(function (category) { return { name: capitalize(category), dot: "dot-" + category, minutes: totals[category] }; });
  if (week.minutes > linked) {
    rows.push({ name: "Without a task", dot: "dot-none", minutes: week.minutes - linked });
  }
  const most = Math.max(...rows.map(function (row) { return row.minutes; }));
  return `
    <section class="review-part">
      <h3 class="section-title">Where the time went</h3>
      <ul class="area-list">${rows.map(function (row) {
        return `
          <li class="spent">
            <span class="area-name"><span class="category-dot ${row.dot}"></span>${row.name}</span>
            <span class="area-count">${formatMinutes(row.minutes)}</span>
            <span class="area-bar" aria-hidden="true"><span class="area-fill ${row.dot}" style="width: ${(row.minutes / most) * 100}%"></span></span>
          </li>`;
      }).join("")}</ul>
    </section>`;
}

// due in this week, but not finished
function renderOpen(week) {
  const today = getTodayString();
  const open = app.tasks.filter(function (task) {
    return task.status !== "completed" && week.days.includes(task.dueDate) && task.dueDate < today;
  });
  if (open.length === 0) {
    return "";
  }
  return `
    <section class="review-part">
      <h3 class="section-title">Not finished</h3>
      <ul class="review-open">${open.map(function (task) {
        const title = escapeHtml(task.title);
        const action = isPlannedToday(task)
          ? '<span class="review-planned">In today\'s plan</span>'
          : `<button type="button" class="btn btn-ghost" data-review-plan="${task.id}" aria-label="Plan for today: ${title}">Plan for today</button>`;
        return `<li><span><strong>${title}</strong><span class="review-due">Was due ${shortDayDate(task.dueDate)}</span></span>${action}</li>`;
      }).join("")}</ul>
    </section>`;
}

export function renderReview() {
  reviewView.hidden = app.view !== "review";
  if (reviewView.hidden) {
    return;
  }
  const week = getWeek(weekOffset);
  const comparison = getComparison(week);
  const names = { 0: "This week", "-1": "Last week" };
  reviewRange.innerHTML = `${names[weekOffset] ? `<strong>${names[weekOffset]}</strong>` : ""}<span>${dateRange(week.days)}</span>`;
  reviewNext.disabled = weekOffset === 0;
  reviewBody.innerHTML = `
    <div class="review-head">
      <h2 class="review-headline">${getHeadline(week)}</h2>
      ${comparison ? `<p class="hero-lede">${comparison}</p>` : ""}
    </div>
    <div class="review-grid">
      ${renderEstimates(week)}
      <div class="review-side">${renderDays(week)}${renderCategories(week)}${renderOpen(week)}</div>
    </div>`;
}

function dateRange(days) {
  return `${headingDate(days[0], true)} to ${headingDate(days[6], true)}`;
}

export function setupReview() {
  function change(step) {
    weekOffset = Math.min(weekOffset + step, 0);
    renderReview();
  }
  reviewPrev.addEventListener("click", function () { change(-1); });
  reviewNext.addEventListener("click", function () {
    change(1);
    // a disabled button loses keyboard focus
    if (reviewNext.disabled) {
      reviewPrev.focus();
    }
  });
  reviewBody.addEventListener("click", function (event) {
    const button = event.target.closest("[data-review-plan]");
    if (button) {
      planTask(Number(button.dataset.reviewPlan));
      reviewPrev.focus();
    }
  });
}
