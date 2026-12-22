// the clock face: the day as a line of hours and the focus dial
const { test, expect } = require("@playwright/test");
const { openApp, goTo } = require("./helpers");

const focusSettings = { focus: 25, short: 5, long: 15, sound: false };
const task = (id, title, estimate) => ({
  id, title, description: "", category: "study", priority: "medium", dueDate: "2026-10-14", status: "todo", createdAt: id, estimate
});

async function openAt(page, hour, minute, saved = {}) {
  await page.clock.install({ time: new Date(2026, 9, 14, hour, minute) });
  return openApp(page, {
    "HazFocus-tasks": [task(1, "Essay", 50), task(2, "Lab report", 25)],
    "HazFocus-focus-settings": focusSettings,
    ...saved
  });
}

test("the dashboard shows the time and leads to the plan", async ({ page }) => {
  await openAt(page, 10, 0);
  await expect(page.locator("#day-clock")).toHaveText("10:00");
  await expect(page.locator("#day-next")).toHaveText("Nothing planned yet");
  await expect(page.locator(".day-block")).toHaveCount(0);

  await page.locator("#day-plan-btn").click();
  await expect(page.locator("#page-title")).toHaveText("Today");
  await expect(page.locator("#day-plan-btn")).toBeHidden();
  await page.locator("#plan-fill").click();
  await expect(page.locator(".day-block")).toHaveCount(2);
  await expect(page.locator("#day-next")).toHaveText("Next: Essay");

  await goTo(page, "dashboard");
  await expect(page.locator("#day-plan-btn")).toHaveText("Open plan");
  await expect(page.locator(".day-block")).toHaveCount(2);
});

test("planned tasks sit at their time on the line", async ({ page }) => {
  await openAt(page, 10, 0);
  await goTo(page, "today");
  await page.locator("#plan-fill").click();
  await expect(page.locator(".day-block")).toHaveCount(2);

  // turn positions back into hours with the hour ticks, the first task runs 10:00 to 10:55
  const hours = await page.evaluate(() => {
    const ticks = [...document.querySelectorAll(".day-hour")].map((tick) => tick.getBoundingClientRect());
    const eleven = [...document.querySelectorAll(".day-hour")].findIndex((tick) => tick.textContent === "11");
    return [...document.querySelectorAll(".day-block")].map((block) => {
      const box = block.getBoundingClientRect();
      return [box.left, box.right].map((x) => 11 + (x - ticks[eleven].left) / ticks[eleven].width);
    });
  });
  expect(hours[0][0]).toBeCloseTo(10, 1);
  expect(hours[0][1]).toBeCloseTo(10 + 55 / 60, 1);
  expect(hours[1][0]).toBeCloseTo(11, 1);
  expect(hours[1][1]).toBeCloseTo(11 + 25 / 60, 1);
});

test("the clock moves on and the line works past midnight", async ({ page }) => {
  await openAt(page, 23, 50);
  await expect(page.locator("#day-clock")).toHaveText("23:50");
  await expect(page.locator(".day-hour").filter({ hasText: /^0$/ })).toHaveCount(1);
  await expect(page.locator(".day-hour").filter({ hasText: /^2[4-9]$/ })).toHaveCount(0);
  await page.clock.fastForward(16 * 60000);
  await expect(page.locator("#day-clock")).toHaveText("00:06");
  await expect(page.locator(".day-now")).toBeVisible();
});

test("the day hides while searching", async ({ page }) => {
  await openAt(page, 10, 0);
  await goTo(page, "today");
  await expect(page.locator("#day-view")).toBeVisible();
  await page.locator("#search-input").fill("Lab");
  await expect(page.locator("#day-view")).toBeHidden();
});

const dialShare = (page) => page.locator("#ring-progress").evaluate((ring) => parseFloat(ring.style.strokeDasharray));

test("the dial fills the minutes that are left", async ({ page }) => {
  await openAt(page, 10, 0);
  await goTo(page, "focus");
  await expect(page.locator("#dial-numbers text")).toHaveCount(12);
  await expect(page.locator("#dial-numbers text").last()).toHaveText("55");
  expect(await dialShare(page)).toBeCloseTo((25 / 60) * 100, 1);

  await page.locator("#timer-toggle").click();
  await page.clock.fastForward(10 * 60000);
  expect(await dialShare(page)).toBeCloseTo((15 / 60) * 100, 0);
});

test("sessions over an hour use a two hour dial", async ({ page }) => {
  await openAt(page, 10, 0, { "HazFocus-focus-settings": { ...focusSettings, focus: 90 } });
  await goTo(page, "focus");
  await expect(page.locator("#dial-numbers text").last()).toHaveText("110");
  expect(await dialShare(page)).toBeCloseTo(75, 1);
});
