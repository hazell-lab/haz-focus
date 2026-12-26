// the pomodoro focus timer, using a fake clock so tests do not wait 25 minutes
const { test, expect } = require("@playwright/test");
const { openApp, goTo } = require("./helpers");

// a fixed morning, so a session never runs past midnight when the tests start late in the day
const TODAY = "2026-10-14";

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(TODAY + "T10:00:00") });
});

test("start, pause and reset", async ({ page }) => {
  await openApp(page);
  await goTo(page, "focus");
  await expect(page.locator("#timer-time")).toHaveText("25:00");

  await page.click("#timer-toggle");
  await page.clock.fastForward("01:05");
  await expect(page.locator("#timer-time")).toHaveText("23:55");
  await expect(page.locator("#timer-toggle-text")).toHaveText("Pause");

  await page.click("#timer-toggle");
  await page.clock.fastForward("02:00");
  await expect(page.locator("#timer-time")).toHaveText("23:55");
  await expect(page.locator("#timer-toggle-text")).toHaveText("Resume");

  await page.click("#timer-reset");
  await expect(page.locator("#timer-time")).toHaveText("25:00");
});

test("a finished session is counted and a break follows", async ({ page }) => {
  await openApp(page);
  await goTo(page, "focus");
  await page.click("#timer-toggle");
  await page.clock.fastForward("25:01");
  await expect(page.locator("#timer-label")).toHaveText(/short break/i);
  await expect(page.locator("#focus-today")).toHaveText("Today: 1 session · 25 min focused");
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("HazFocus-focus-history")));
  expect(history[TODAY]).toBe(25);
});

test("a long break comes after the fourth focus session", async ({ page }) => {
  await openApp(page, { "HazFocus-focus-settings": { focus: 1, short: 1, long: 2, sound: false } });
  await goTo(page, "focus");
  for (let i = 0; i < 4; i++) {
    await page.click("#timer-toggle");
    await page.clock.fastForward("01:01");
    if (i < 3) {
      await page.click("#timer-toggle");
      await page.clock.fastForward("01:01");
    }
  }
  await expect(page.locator("#timer-label")).toHaveText(/long break/i);
  await expect(page.locator("#cycle-dots .is-done")).toHaveCount(4);
});

test("skipping a session does not count it", async ({ page }) => {
  await openApp(page);
  await goTo(page, "focus");
  await page.click("#timer-skip");
  await expect(page.locator("#timer-label")).toHaveText(/short break/i);
  await expect(page.locator("#focus-today")).toHaveText("No focus sessions finished today yet.");
});

test("keyboard shortcuts control the timer", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have no keyboard shortcuts");
  await openApp(page);
  await page.keyboard.press("6");
  await page.keyboard.press("Space");
  await expect(page.locator("#timer-toggle-text")).toHaveText("Pause");
  await page.keyboard.press("r");
  await expect(page.locator("#timer-toggle-text")).toHaveText("Start");
  await page.keyboard.press("f");
  await expect(page.locator("body")).toHaveClass(/immersive/);
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/immersive/);
});

test("session lengths in settings are kept within limits", async ({ page }) => {
  await openApp(page);
  await goTo(page, "settings");
  await page.fill("#focus-minutes", "500");
  await page.locator("#focus-minutes").dispatchEvent("change");
  await expect(page.locator("#focus-minutes")).toHaveValue("120");
});

// two open tasks to time
const timedTasks = [
  { id: 1, title: "Write report", category: "study", status: "todo" },
  { id: 2, title: "Fix the menu", category: "coding", status: "inprogress" }
];

function savedSessions(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("HazFocus-focus-sessions") || "[]"));
}

test("a finished session is saved on the task and shown on its card", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "1");
  await expect(page.locator("#focus-task-time")).toHaveText("No finished focus time on this task yet");
  await page.click("#timer-toggle");
  await page.clock.fastForward("25:01");
  await expect(page.locator("#focus-task-time")).toHaveText("25 min focused on this task so far");
  expect(await savedSessions(page)).toMatchObject([{ taskId: 1, category: "study", date: TODAY, minutes: 25 }]);

  // still there after a reload
  await page.reload();
  await goTo(page, "all");
  await expect(page.locator('.task-card[data-id="1"]')).toContainText("25 min focused");
  await expect(page.locator('.task-card[data-id="2"]')).not.toContainText("focused");
});

test("switching task in the middle splits the time, also after a pause and reload", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "1");
  await page.click("#timer-toggle");
  await page.clock.fastForward("10:00");
  await page.click("#timer-toggle");
  await page.clock.fastForward("30:00");
  await page.reload();
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "2");
  await page.click("#timer-toggle");
  await page.clock.fastForward("15:01");
  await expect.poll(async () => (await savedSessions(page)).map((s) => [s.taskId, s.minutes])).toEqual([[1, 10], [2, 15]]);
});

test("finishing a task in the middle keeps its time", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "1");
  await page.click("#timer-toggle");
  await page.clock.fastForward("20:00");
  await page.click("#focus-task-done");
  await page.clock.fastForward("05:01");
  const sessions = await savedSessions(page);
  expect(sessions.map((s) => [s.taskId, s.minutes])).toEqual([[1, 20], [null, 5]]);
});

test("skipped and reset sessions save no time", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "1");
  await page.click("#timer-toggle");
  await page.clock.fastForward("10:00");
  await page.click("#timer-reset");
  await page.click("#timer-toggle");
  await page.clock.fastForward("10:00");
  await page.click("#timer-skip");
  expect(await savedSessions(page)).toMatchObject([]);
});

test("a session that ends while the page is closed is still saved", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.selectOption("#focus-task-select", "2");
  await page.click("#timer-toggle");
  await page.goto("about:blank");
  await page.clock.fastForward("40:00");
  await page.goto("./");
  await expect.poll(async () => (await savedSessions(page)).map((s) => [s.taskId, s.minutes])).toEqual([[2, 25]]);
});

test("a session that ended yesterday counts for yesterday", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  await page.click("#timer-toggle");
  await page.goto("about:blank");
  await page.clock.fastForward("24:00:00");
  await page.goto("./");
  await expect.poll(async () => (await savedSessions(page)).map((s) => [s.date, s.minutes])).toEqual([[TODAY, 25]]);
  await goTo(page, "focus");
  await expect(page.locator("#focus-today")).toHaveText("No focus sessions finished today yet.");
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("HazFocus-focus-history")));
  expect(history).toEqual({ [TODAY]: 25 });
});

test("two open tabs share one timer and count a session once", async ({ page, context }) => {
  await openApp(page, { "HazFocus-tasks": timedTasks });
  await goTo(page, "focus");
  const other = await context.newPage();
  await other.clock.install({ time: new Date(TODAY + "T10:00:00") });
  await other.goto("./");
  await goTo(other, "focus");

  // starting and pausing in one tab shows in the other
  await page.click("#timer-toggle");
  await expect(other.locator("#timer-toggle-text")).toHaveText("Pause");
  await other.click("#timer-toggle");
  await expect(page.locator("#timer-toggle-text")).toHaveText("Resume");
  await page.click("#timer-toggle");
  await expect(other.locator("#timer-toggle-text")).toHaveText("Pause");

  await page.clock.fastForward("25:02");
  await other.clock.fastForward("25:02");
  for (const tab of [page, other]) {
    await expect(tab.locator("#timer-label")).toHaveText(/short break/i);
    await expect(tab.locator("#focus-today")).toHaveText("Today: 1 session · 25 min focused");
  }
  expect((await savedSessions(page)).map((s) => s.minutes)).toEqual([25]);
});
