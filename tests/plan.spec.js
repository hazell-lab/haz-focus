// time estimates, quick add, plan my day and the weekly review
const { test, expect } = require("@playwright/test");
const { openApp, goTo, savedTasks } = require("./helpers");

// a wednesday, so the days of the week are always the same
const NOW = new Date(2026, 9, 14, 10, 0);
const day = (number) => `2026-10-${String(number).padStart(2, "0")}`;

const focusSettings = { focus: 25, short: 5, long: 15, sound: false };

async function openOnWednesday(page, tasks, saved = {}) {
  await page.clock.install({ time: NOW });
  return openApp(page, { "HazFocus-tasks": tasks, "HazFocus-focus-settings": focusSettings, ...saved });
}

const planTitles = (page) => page.locator(".plan-title");

test.describe("quick add", () => {
  for (const [line, expected] of [
    ["Lab report fri #study !high ~2", { title: "Lab report", dueDate: day(16), category: "study", priority: "high", estimate: 50 }],
    ["Call the bank tomorrow", { title: "Call the bank", dueDate: day(15), category: "personal", priority: "medium", estimate: 0 }],
    ["Essay draft by 25/10 ~1h30m", { title: "Essay draft", dueDate: day(25), estimate: 90 }],
    ["Pay rent nov 2 !l ~45m", { title: "Pay rent", dueDate: "2026-11-02", priority: "low", estimate: 45 }],
    ["Renew passport 3 jan", { title: "Renew passport", dueDate: "2027-01-03" }],
    ["#co Fix header wednesday", { title: "Fix header", dueDate: day(21), category: "coding" }],
    ["Monday meeting notes", { title: "Monday meeting notes", dueDate: "" }],
    ["Read chapter 31/2 #unknown !soon", { title: "Read chapter 31/2 #unknown !soon", dueDate: "" }],
    ["Tomorrow", { title: "Tomorrow", dueDate: "" }],
    ["Submit form thurs", { title: "Submit form", dueDate: day(15) }],
    ["Book flights 4 sept", { title: "Book flights", dueDate: "2027-09-04" }],
    ["Run marathon 10", { title: "Run marathon 10", dueDate: "" }]
  ]) {
    test(`understands "${line}"`, async ({ page }) => {
      await openOnWednesday(page, []);
      await page.fill("#quick-input", line);
      await page.press("#quick-input", "Enter");
      const tasks = await savedTasks(page);
      expect(tasks).toHaveLength(1);
      expect(tasks[0]).toMatchObject(expected);
      await expect(page.locator("#quick-input")).toHaveValue("");
    });
  }

  test("shows what it understood and refuses short titles", async ({ page }) => {
    await openOnWednesday(page, []);
    await page.fill("#quick-input", "<b>Lab</b> report fri #study");
    await expect(page.locator("#quick-preview")).toHaveText("<b>Lab</b> reportDue Fri 16 OctStudy");
    await page.fill("#quick-input", "ab !high");
    await page.press("#quick-input", "Enter");
    await expect(page.locator("#quick-preview")).toHaveText("Title must be at least 3 characters.");
    expect(await savedTasks(page)).toHaveLength(0);
  });

  test("a task without a date added on today lands in the plan", async ({ page }) => {
    await openOnWednesday(page, []);
    await goTo(page, "today");
    await page.fill("#quick-input", "Buy milk");
    await page.press("#quick-input", "Enter");
    await expect(planTitles(page)).toHaveText(["Buy milk"]);
  });
});

test("an estimate is saved from the form and shown on the card", async ({ page }) => {
  await openOnWednesday(page, [{ id: 1, title: "Write report", status: "todo" }]);
  await goTo(page, "all");
  await page.getByRole("button", { name: "Edit task: Write report" }).click();
  await page.selectOption("#task-estimate", "75");
  await page.click("#submit-btn");
  await expect(page.locator(".task-card")).toContainText("1 h 15 min planned");
  expect((await savedTasks(page))[0].estimate).toBe(75);
});

const dayTasks = [
  { id: 1, title: "Due later", dueDate: day(20), estimate: 25, status: "todo" },
  { id: 2, title: "Due today", dueDate: day(14), estimate: 50, status: "todo" },
  { id: 3, title: "Overdue", dueDate: day(12), estimate: 25, status: "todo" },
  { id: 4, title: "Huge", dueDate: day(16), estimate: 600, status: "todo" },
  { id: 5, title: "Finished", dueDate: day(14), status: "completed", completedAt: day(14) }
];

test("fill my day adds what fits, most pressing first, with times and breaks", async ({ page }) => {
  const errors = await openOnWednesday(page, dayTasks);
  await goTo(page, "today");
  await page.selectOption("#plan-time", "120");
  await page.click("#plan-fill");
  await expect(planTitles(page)).toHaveText(["Overdue", "Due today", "Due later"]);
  // 25 min, break, two sessions with a break, break, 25 min
  await expect(page.locator(".plan-time")).toHaveText(["10:00", "10:30", "11:30"]);
  await expect(page.locator("#plan-summary")).toHaveText("1 h 55 min planned, 5 min free. Done around 11:55 if you start now, breaks included.");

  await page.selectOption("#plan-time", "60");
  await expect(page.locator("#plan-summary")).toContainText("55 min more than you have");
  // the clock keeps moving while the page is open
  await page.clock.fastForward(60 * 1000);
  await expect(page.locator(".plan-time").first()).toHaveText("10:01");

  await page.reload();
  await goTo(page, "today");
  await expect(page.locator("#plan-time")).toHaveValue("60");
  await expect(planTitles(page)).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("a day with no room says which due tasks were left out", async ({ page }) => {
  await openOnWednesday(page, dayTasks);
  await goTo(page, "today");
  await page.selectOption("#plan-time", "30");
  await page.click("#plan-fill");
  await expect(planTitles(page)).toHaveText(["Overdue"]);
  await expect(page.locator(".toast").last()).toHaveText(/1 task planned, 1 due task did not fit/);
});

test("the plan can be reordered with the keyboard, finished and emptied", async ({ page }) => {
  await openOnWednesday(page, dayTasks);
  await goTo(page, "today");
  await page.click("#plan-fill");
  const down = page.getByRole("button", { name: "Move down: Overdue" });
  await down.focus();
  await page.keyboard.press("Enter");
  await expect(planTitles(page)).toHaveText(["Due today", "Overdue", "Due later"]);
  await expect(down).toBeFocused();

  await page.locator("#plan-view").getByRole("button", { name: "Complete task: Overdue" }).click();
  await expect(planTitles(page)).toHaveText(["Due today", "Due later", "Overdue"]);
  await expect(page.locator(".plan-time").last()).toHaveText("Done");

  await page.getByRole("button", { name: "Take out of today's plan: Due today" }).click();
  await page.click("#plan-clear");
  await expect(planTitles(page)).toHaveText(["Overdue"]);
  expect(await savedTasks(page)).toHaveLength(5);
});

test("tasks planned on two devices with the same place can still be reordered", async ({ page }) => {
  const planned = { status: "todo", plannedFor: day(14), planOrder: 1 };
  await openOnWednesday(page, [{ id: 1, title: "First task", ...planned }, { id: 2, title: "Second task", ...planned }]);
  await goTo(page, "today");
  await page.click('[data-plan="down"][data-id="1"]');
  await expect(planTitles(page)).toHaveText(["Second task", "First task"]);
});

test("a due task moves from the list into the plan", async ({ page }) => {
  await openOnWednesday(page, dayTasks);
  await goTo(page, "today");
  await page.getByRole("button", { name: "Add to today's plan: Due today" }).click();
  await expect(planTitles(page)).toHaveText(["Due today"]);
  await expect(page.locator("#task-grid .task-title")).toHaveText(["Overdue"]);
  // still counted once in the menu
  await expect(page.locator("#nav-count-today")).toHaveText("2");
});

for (const [choice, titles] of [["Move to today", ["Left behind"]], ["Leave out", []]]) {
  test(`unfinished tasks from an earlier plan: ${choice}`, async ({ page }) => {
    await openOnWednesday(page, [
      { id: 1, title: "Left behind", status: "todo", plannedFor: day(13), planOrder: 1 },
      { id: 2, title: "Done yesterday", status: "completed", completedAt: day(13), plannedFor: day(13), planOrder: 2 }
    ]);
    await goTo(page, "today");
    await expect(page.locator("#plan-leftover")).toContainText("1 task left from an earlier plan: Left behind");
    await page.getByRole("button", { name: choice }).click();
    await expect(page.locator("#plan-leftover")).toBeHidden();
    await expect(planTitles(page)).toHaveText(titles);
  });
}

test("focus from the plan starts the timer and shortens the plan", async ({ page }) => {
  await openOnWednesday(page, [{ id: 2, title: "Due today", dueDate: day(14), estimate: 50, status: "todo" }]);
  await goTo(page, "today");
  await page.click("#plan-fill");
  await page.getByRole("button", { name: "Focus on Due today" }).click();
  await expect(page.locator("#focus-view")).toBeVisible();
  await expect(page.locator("#timer-toggle-text")).toHaveText("Pause");
  await expect(page.locator("#focus-task-select")).toHaveValue("2");
  await page.clock.fastForward("25:01");
  await goTo(page, "today");
  await expect(page.locator(".plan-note")).toContainText("25 min of 50 min");
  await expect(page.locator("#plan-summary")).toContainText("25 min planned");
  await expect(page.locator("#plan-summary")).toContainText("25 min focused so far.");
});

const reviewTasks = [
  { id: 1, title: "Lab report", category: "study", estimate: 50, status: "completed", completedAt: day(13) },
  { id: 2, title: "Essay", category: "study", estimate: 100, status: "completed", completedAt: day(12) },
  { id: 3, title: "No estimate", category: "work", status: "completed", completedAt: day(12) },
  { id: 4, title: "Last week task", category: "study", estimate: 50, status: "completed", completedAt: day(7) },
  { id: 5, title: "Missed", dueDate: day(12), status: "todo" }
];
const reviewSessions = [
  { taskId: 1, category: "study", date: day(13), minutes: 125 },
  { taskId: 2, category: "study", date: day(12), minutes: 100 },
  { taskId: 4, category: "study", date: day(7), minutes: 50 }
];

test("the weekly review compares planned and real time", async ({ page }) => {
  await openOnWednesday(page, reviewTasks, {
    "HazFocus-focus-sessions": reviewSessions,
    "HazFocus-focus-history": { [day(12)]: 125, [day(13)]: 125, [day(7)]: 50 }
  });
  await goTo(page, "review");
  await expect(page.locator(".review-headline")).toHaveText("3 tasks finished, 4 h 10 min focused");
  await expect(page.locator("#review-range")).toHaveText("This week12 Oct to 18 Oct");
  // 225 minutes for 150 planned
  await expect(page.locator(".review-lede")).toHaveText("These tasks took 1.5× as long as you planned.");
  await expect(page.locator(".compare-title")).toHaveText(["Lab report1 h 15 min longer", "EssayOn time"]);
  await expect(page.locator(".review-note")).toContainText("1 finished task");
  await expect(page.locator(".spent")).toHaveText([/Study\s*3\sh\s45\smin/, /Without a task\s*25\smin/]);

  await page.getByRole("button", { name: "Plan for today: Missed" }).click();
  await expect(page.locator(".review-planned")).toBeVisible();

  await page.click("#review-prev");
  await expect(page.locator(".review-headline")).toHaveText("1 task finished, 50 min focused");
  await page.click("#review-next");
  await expect(page.locator("#review-next")).toBeDisabled();
});

test("the task form shares how earlier estimates went", async ({ page }) => {
  await openOnWednesday(page, reviewTasks, { "HazFocus-focus-sessions": reviewSessions });
  await page.locator("body").press("n");
  await expect(page.locator("#estimate-tip")).toBeHidden();
  await page.selectOption("#task-category", "study");
  await expect(page.locator("#estimate-tip")).toHaveText("Your last 3 study tasks took 1.4× as long as you planned.");
});

test("sample focus time disappears with the sample tasks", async ({ page }) => {
  await openApp(page);
  await goTo(page, "settings");
  await page.click("#delete-all-btn");
  await page.click("#confirm-ok-btn");
  await goTo(page, "review");
  await expect(page.locator(".review-headline")).toHaveText("Nothing finished yet this week");
});
