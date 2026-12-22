// how long tasks should take, and how long they really took
import { app } from "./state.js";
import { getFocusByTask } from "./sessions.js";
import { focusSettings } from "./timer.js";
import { formatMinutes, plural } from "./utils.js";

// estimates are saved as minutes, so changing the session length does not change them
const MAX_SESSIONS = 12;
// fewer finished tasks than this say too little about someone's pace
const MIN_FOR_PACE = 3;

// options for the estimate box in the task form
export function estimateOptions(current) {
  const length = focusSettings.focus;
  const choices = [];
  for (let count = 1; count <= MAX_SESSIONS; count++) {
    choices.push({ value: count * length, text: `${formatMinutes(count * length)} (${plural(count, "session")})` });
  }
  if (current > 0 && !choices.some(function (choice) { return choice.value === current; })) {
    choices.push({ value: current, text: formatMinutes(current) });
    choices.sort(function (a, b) { return a.value - b.value; });
  }
  return [{ value: 0, text: "No estimate" }].concat(choices);
}

// focus minutes a task still needs, at least one session while it is open
export function getMinutesLeft(task, focusByTask) {
  if (task.estimate === 0) {
    return focusSettings.focus;
  }
  const left = task.estimate - (focusByTask[task.id] || 0);
  return left > 0 ? left : focusSettings.focus;
}

// finished tasks that have both an estimate and real focus time
export function getComparedTasks(list) {
  const focusByTask = getFocusByTask();
  return list
    .filter(function (task) {
      return task.status === "completed" && task.estimate > 0 && focusByTask[task.id] > 0;
    })
    .map(function (task) {
      return { task: task, planned: task.estimate, took: focusByTask[task.id] };
    });
}

// real time divided by planned time, like 1.5
export function getPace(compared) {
  const planned = compared.reduce(function (sum, item) { return sum + item.planned; }, 0);
  const took = compared.reduce(function (sum, item) { return sum + item.took; }, 0);
  return planned > 0 ? Math.round((took / planned) * 10) / 10 : 0;
}

// say how a pace compares to the plan
export function describePace(pace) {
  if (pace >= 0.95 && pace <= 1.05) {
    return "about as long as you planned";
  }
  return `${pace}× as long as you planned`;
}

// a tip for the task form, based on finished tasks in the same category
export function getEstimateTip(category) {
  const compared = getComparedTasks(app.tasks.filter(function (task) {
    return task.category === category;
  }));
  if (compared.length < MIN_FOR_PACE) {
    return "";
  }
  return `Your last ${compared.length} ${category} tasks took ${describePace(getPace(compared))}.`;
}
