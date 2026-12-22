// the dashboard: numbers, agenda, areas and the last 7 days
import { categories, priorityOrder } from "./config.js";
import { dayHeading, daysFromToday, formatDateInput, headingDate, shortDayDate } from "./dates.js";
import {
  agenda,
  areaList,
  areasBlock,
  areaSummary,
  productivityMessage,
  progressBar,
  progressFill,
  progressPercent,
  progressText,
  statCompleted,
  statOverdue,
  statOverdueWrap,
  statPending,
  statToday,
  weekChart,
  weekSummary,
  weekTableBody
} from "./dom.js";
import { filters } from "./filters.js";
import { app } from "./state.js";
import { isDueToday, isOverdue } from "./tasks.js";
import { getFocusHistory } from "./timer.js";
import { capitalize, escapeHtml, plural } from "./utils.js";

// get a short summary sentence built from the real task data
function getProductivityMessage(total, pending, overdue) {
  if (total === 0) {
    return "A blank page. Add your first task to begin.";
  }
  if (pending === 0) {
    return "Everything is done. Enjoy the quiet.";
  }

  const dueToday = app.tasks.filter(function (task) {
    return isDueToday(task) && task.status !== "completed";
  }).length;
  const inProgress = app.tasks.filter(function (task) {
    return task.status === "inprogress";
  }).length;
  const attention = dueToday + overdue;

  if (attention > 0) {
    const overdueText = overdue > 0 ? `, ${overdue} of them overdue` : "";
    return `${plural(attention, "task")} ${attention === 1 ? "needs" : "need"} you today${overdueText}.`;
  }
  if (inProgress > 0) {
    return `${plural(inProgress, "task")} in progress, nothing due today.`;
  }
  return `${plural(pending, "task")} waiting, nothing due today.`;
}

// update statistics
export function updateStatistics() {
  const total = app.tasks.length;
  const completed = app.tasks.filter(function (task) {
    return task.status === "completed";
  }).length;
  const pending = total - completed;
  const overdue = app.tasks.filter(isOverdue).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  statToday.textContent = app.tasks.filter(function (task) {
    return isDueToday(task) && task.status !== "completed";
  }).length;
  statCompleted.textContent = completed;
  statPending.textContent = pending;
  statOverdue.textContent = overdue;

  progressText.textContent = `${completed} of ${total} tasks completed`;
  progressPercent.textContent = percent + "%";
  progressFill.style.width = percent + "%";
  progressBar.setAttribute("aria-valuenow", percent);
  productivityMessage.textContent = getProductivityMessage(total, pending, overdue, percent);
  statOverdueWrap.classList.toggle("has-overdue", overdue > 0);
}

// one row in the agenda
function agendaRow(task) {
  return `
    <li>
      <button type="button" class="focus-row" data-action="edit" data-id="${task.id}">
        <span class="meta prio-${task.priority}" title="${capitalize(task.priority)} priority"><span class="prio-bars" aria-hidden="true"><i></i><i></i><i></i></span></span>
        <span class="focus-title">${escapeHtml(task.title)}</span>
        <span class="agenda-cat"><span class="category-dot dot-${task.category}"></span>${capitalize(task.category)}</span>
        <span class="visually-hidden">, ${task.priority} priority</span>
      </button>
    </li>
  `;
}

// overdue, today and the next six days, most important first
const AGENDA_LIMIT = 8;

export function renderAgenda() {
  const open = app.tasks
    .filter(function (task) {
      return task.status !== "completed" && task.dueDate && daysFromToday(task.dueDate) <= 6;
    })
    .sort(function (a, b) {
      if (a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

  if (open.length === 0) {
    agenda.innerHTML = '<p class="focus-empty">Nothing due in the next 7 days.</p>';
    return;
  }

  // group rows under overdue or a day heading
  const groups = [];
  open.slice(0, AGENDA_LIMIT).forEach(function (task) {
    const overdue = isOverdue(task);
    const key = overdue ? "overdue" : task.dueDate;
    let group = groups.find(function (item) {
      return item.key === key;
    });
    if (!group) {
      group = {
        key: key,
        title: overdue ? "Overdue" : dayHeading(task.dueDate),
        date: overdue ? "" : headingDate(task.dueDate),
        overdue: overdue,
        tasks: []
      };
      groups.push(group);
    }
    group.tasks.push(task);
  });

  const more = open.length - AGENDA_LIMIT;
  agenda.innerHTML = groups
    .map(function (group) {
      return `
        <section class="agenda-group ${group.overdue ? "is-overdue" : ""}">
          <h3 class="agenda-day"><span>${group.title}</span>${group.date ? `<span class="agenda-date">${group.date}</span>` : ""}</h3>
          <ol class="focus-list">${group.tasks.map(agendaRow).join("")}</ol>
        </section>
      `;
    })
    .join("") + (more > 0 ? `<p class="agenda-more">${plural(more, "more task")} this week in Upcoming</p>` : "");
}

// progress for each category that has tasks
export function renderAreas() {
  const rows = categories
    .map(function (category) {
      const list = app.tasks.filter(function (task) {
        return task.category === category;
      });
      const done = list.filter(function (task) {
        return task.status === "completed";
      }).length;
      return { category: category, total: list.length, done: done };
    })
    .filter(function (row) {
      return row.total > 0;
    });

  areasBlock.hidden = rows.length === 0;
  areaList.innerHTML = rows
    .map(function (row) {
      const percent = Math.round((row.done / row.total) * 100);
      return `
        <li>
          <button type="button" class="area-row" data-area="${row.category}">
            <span class="area-name"><span class="category-dot dot-${row.category}"></span>${capitalize(row.category)}</span>
            <span class="area-count"><span aria-hidden="true">${row.done}/${row.total}</span><span class="visually-hidden">${row.done} of ${row.total} done</span></span>
            <span class="area-bar" aria-hidden="true"><span class="area-fill dot-${row.category}" style="width: ${percent}%"></span></span>
          </button>
        </li>
      `;
    })
    .join("");
}

// tasks completed and focus minutes for the last seven days
function getWeekActivity() {
  const history = getFocusHistory();
  const days = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const key = formatDateInput(date);
    days.push({
      key: key,
      label: date.toLocaleDateString("en-GB", { weekday: "short" }),
      long: shortDayDate(key),
      tasks: app.tasks.filter(function (task) {
        return task.completedAt === key;
      }).length,
      minutes: history[key] || 0,
      isToday: offset === 0
    });
  }
  return days;
}

// small column chart, one column per day
export function renderWeek() {
  const days = getWeekActivity();
  const totalTasks = days.reduce(function (sum, day) { return sum + day.tasks; }, 0);
  const totalMinutes = days.reduce(function (sum, day) { return sum + day.minutes; }, 0);
  const peak = Math.max.apply(null, days.map(function (day) { return day.tasks; }));
  const scale = Math.max(peak, 1);

  if (totalTasks === 0 && totalMinutes === 0) {
    weekSummary.textContent = "";
  } else {
    const parts = [plural(totalTasks, "task")];
    if (totalMinutes > 0) {
      parts.push(totalMinutes + " min focus");
    }
    weekSummary.textContent = parts.join(" · ");
  }

  // label only the peak and today, the tooltip and table carry the rest
  let peakLabelled = false;
  weekChart.innerHTML = days
    .map(function (day) {
      const height = day.tasks === 0 ? 0 : Math.max(8, Math.round((day.tasks / scale) * 100));
      let label = "";
      if (day.tasks > 0 && (day.isToday || (day.tasks === peak && !peakLabelled))) {
        label = `<span class="week-value">${day.tasks}</span>`;
        if (day.tasks === peak) {
          peakLabelled = true;
        }
      }
      const tip = `${day.long}: ${plural(day.tasks, "task")} completed${day.minutes > 0 ? `, ${day.minutes} min focus` : ""}`;
      return `
        <div class="week-day ${day.isToday ? "is-today" : ""}" tabindex="0" role="img" aria-label="${tip}" data-tip="${tip}">
          <div class="week-plot">
            ${label}
            <span class="week-bar" style="height: ${height}%"></span>
          </div>
          <span class="week-label">${day.isToday ? "Today" : day.label}</span>
        </div>
      `;
    })
    .join("");

  weekTableBody.innerHTML = days
    .map(function (day) {
      return `<tr><th scope="row">${day.long}</th><td>${day.tasks}</td><td>${day.minutes}</td></tr>`;
    })
    .join("");

  weekChart.classList.toggle("is-empty", totalTasks === 0);
}

// summary strip above the board when one category is open
export function renderAreaSummary() {
  const category = app.view === "all" ? filters.category : "all";
  if (category === "all") {
    areaSummary.hidden = true;
    return;
  }

  const list = app.tasks.filter(function (task) {
    return task.category === category;
  });
  const done = list.filter(function (task) {
    return task.status === "completed";
  }).length;
  const open = list.length - done;
  const percent = list.length === 0 ? 0 : Math.round((done / list.length) * 100);
  const next = list
    .filter(function (task) {
      return task.status !== "completed" && task.dueDate;
    })
    .sort(function (a, b) {
      return a.dueDate.localeCompare(b.dueDate);
    })[0];

  let nextText = "No upcoming deadline";
  if (next) {
    nextText = isOverdue(next)
      ? `Overdue: ${escapeHtml(next.title)}`
      : `Next due ${dayHeading(next.dueDate).toLowerCase() === "today" ? "today" : shortDayDate(next.dueDate)}: ${escapeHtml(next.title)}`;
  }

  areaSummary.hidden = false;
  areaSummary.innerHTML = `
    <div class="area-summary-head">
      <span class="category-dot dot-${category}"></span>
      <p class="area-summary-stats"><strong>${open}</strong> open <span aria-hidden="true">·</span> <strong>${done}</strong> done <span aria-hidden="true">·</span> ${percent}%</p>
    </div>
    <div class="area-bar" aria-hidden="true"><span class="area-fill dot-${category}" style="width: ${percent}%"></span></div>
    <p class="area-summary-next ${next && isOverdue(next) ? "is-overdue" : ""}">${nextText}</p>
  `;
}
