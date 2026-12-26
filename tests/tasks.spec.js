// creating, editing, completing, searching and deleting tasks
const { test, expect } = require("@playwright/test");
const { openApp, localDate, goTo, savedTasks } = require("./helpers");

test("first visit shows the sample tasks", async ({ page }) => {
  const errors = await openApp(page);
  const tasks = await savedTasks(page);
  expect(tasks.length).toBe(10);
  expect(tasks.filter((t) => t.status === "completed").length).toBe(6);
  expect(errors).toEqual([]);
});

test("the task form checks the title and due date", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("n");
  await expect(page.locator("#task-modal")).toBeVisible();

  await page.fill("#task-title", "ab");
  await page.fill("#task-due", localDate(-3));
  await page.click("#submit-btn");
  await expect(page.locator("#title-error")).toHaveText("Title must be at least 3 characters.");
  await expect(page.locator("#due-error")).toHaveText("Due date cannot be in the past.");
  await expect(page.locator("#task-title")).toHaveAttribute("aria-invalid", "true");
});

test("add, complete, search and delete a task", async ({ page }) => {
  const errors = await openApp(page, { "HazFocus-tasks": [] });

  // add
  await page.keyboard.press("n");
  await page.fill("#task-title", "Write the test plan");
  await page.selectOption("#task-priority", "high");
  await page.fill("#task-due", localDate(0));
  await page.click("#submit-btn");
  await expect(page.locator("#task-modal")).toBeHidden();
  let tasks = await savedTasks(page);
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({ title: "Write the test plan", priority: "high", dueDate: localDate(0), status: "todo" });

  // complete from the card
  await goTo(page, "all");
  await page.getByRole("button", { name: "Complete task: Write the test plan" }).click();
  tasks = await savedTasks(page);
  expect(tasks[0].status).toBe("completed");
  expect(tasks[0].completedAt).toBe(localDate(0));

  // search
  await page.fill("#search-input", "test plan");
  await expect(page.locator(".task-card:visible")).toHaveCount(1);
  await page.fill("#search-input", "nothing matches this");
  await expect(page.locator(".task-card:visible")).toHaveCount(0);
  await expect(page.getByText("No matching tasks found.")).toBeVisible();
  await page.fill("#search-input", "");

  // delete with confirmation
  await page.getByRole("button", { name: "Delete task: Write the test plan" }).click();
  await page.click("#confirm-ok-btn");
  expect(await savedTasks(page)).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("the status menu on a card moves it between lanes", async ({ page }) => {
  await openApp(page);
  await goTo(page, "all");
  const card = page.locator("#list-todo .task-card").first();
  const id = Number(await card.getAttribute("data-id"));
  await card.locator("select").selectOption("inprogress");
  await expect(page.locator(`#list-inprogress .task-card[data-id="${id}"]`)).toHaveCount(1);
  const tasks = await savedTasks(page);
  expect(tasks.find((t) => t.id === id).status).toBe("inprogress");
});

test("broken saved data does not break the app", async ({ page }) => {
  const errors = await openApp(page, {
    "HazFocus-tasks": [{ id: 1, title: "<img src=x onerror=alert(1)>", status: "nope", priority: "urgent" }, null, "text"],
    "HazFocus-filters": "{broken",
    "HazFocus-focus": "{broken"
  });
  await goTo(page, "all");
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator(".task-card img")).toHaveCount(0);
  await expect(page.locator(".task-card .task-title")).toHaveText("<img src=x onerror=alert(1)>");
  expect(errors).toEqual([]);
});

test("dates that are not real dates are left out", async ({ page }) => {
  const errors = await openApp(page, {
    "HazFocus-tasks": [{ id: 1, title: "Odd dates", status: "todo", dueDate: "soon", createdAt: 5 }]
  });
  await expect(page.locator('.task-card[data-id="1"]')).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Invalid Date");
  expect((await savedTasks(page))[0].title).toBe("Odd dates");
  expect(errors).toEqual([]);
});

test("the date and greeting keep up while the page stays open", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-14T11:30:00") });
  await openApp(page, { "HazFocus-tasks": [{ id: 1, title: "Due later", status: "todo", dueDate: "2026-10-15" }] });
  await expect(page.locator("#greeting-text")).toHaveText("Good morning");
  await expect(page.locator("#nav-count-today")).toHaveText("0");
  await page.clock.fastForward("01:00:00");
  await expect(page.locator("#greeting-text")).toHaveText("Good afternoon");
  await page.clock.fastForward("12:00:00");
  await expect(page.locator("#current-date")).toContainText("15 October");
  await expect(page.locator("#nav-count-today")).toHaveText("1");
});

test("the page never scrolls sideways", async ({ page, isMobile }) => {
  await openApp(page);
  for (const width of isMobile ? [320, 412] : [1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const view of ["dashboard", "all", "today", "upcoming", "completed", "focus", "review", "settings"]) {
      await goTo(page, view);
      if (view === "today") await page.click("#plan-fill");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${view} overflows at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("empty pages fit the screen as well", async ({ page }) => {
  await openApp(page, { "HazFocus-tasks": [] });
  for (const view of ["dashboard", "all", "today", "review"]) {
    await goTo(page, view);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${view} overflows`).toBeLessThanOrEqual(0);
  }
});

test("the theme fades as a whole and quick clicks end on the right one", async ({ page }) => {
  const errors = await openApp(page, { "HazFocus-theme": "light" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const html = page.locator("html");
  // one fade for the page, not one for every element
  const animations = await page.evaluate(async () => {
    document.querySelector("#theme-btn").click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    return document.getAnimations().filter((animation) => animation instanceof CSSTransition).length;
  });
  expect(animations).toBe(0);
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).not.toHaveClass(/theme-switching/);

  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) document.querySelector("#theme-btn").click();
  });
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(html).not.toHaveClass(/theme-switching/);
  expect(await page.evaluate(() => localStorage.getItem("HazFocus-theme"))).toBe("light");
  await expect(page.locator("#theme-btn")).toHaveAttribute("aria-label", "switch to dark theme");
  expect(errors).toEqual([]);
});

test("the browser bar has the colour of the chosen theme", async ({ page }) => {
  // a phone set to light with the app in dark
  await page.emulateMedia({ colorScheme: "light" });
  await openApp(page, { "HazFocus-theme": "light" });
  const matches = () => page.evaluate(() => {
    const bar = [...document.querySelectorAll('meta[name="theme-color"]')].find((meta) => matchMedia(meta.media).matches);
    const probe = document.createElement("i");
    probe.style.color = bar.content;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color === getComputedStyle(document.body).backgroundColor;
  });
  await expect.poll(matches).toBe(true);
  await page.click("#theme-btn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(matches).toBe(true);
  await page.goto("./case-study.html");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(matches).toBe(true);
});

test("dark mode is black and its switches show their state", async ({ page }) => {
  await openApp(page, { "HazFocus-theme": "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await goTo(page, "settings");
  const track = page.locator("#theme-switch");
  await expect(track).toHaveClass(/\bon\b/);
  await expect(track).toHaveCSS("background-color", "rgb(240, 240, 238)");
  await expect(track.locator(".switch-knob")).toHaveCSS("background-color", "rgb(10, 10, 10)");
});

test("the theme switch is remembered", async ({ page }) => {
  await openApp(page, { "HazFocus-theme": "light" });
  await page.click("#theme-btn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("today shows open tasks that are due or overdue, overdue first", async ({ page }) => {
  await openApp(page, {
    "HazFocus-tasks": [
      { id: 1, title: "Late task", dueDate: localDate(-2), status: "todo" },
      { id: 2, title: "Task for today", dueDate: localDate(0), status: "inprogress" },
      { id: 3, title: "Finished today", dueDate: localDate(0), status: "completed", completedAt: localDate(0) },
      { id: 4, title: "Task for tomorrow", dueDate: localDate(1), status: "todo" }
    ]
  });
  await expect(page.locator("#productivity-message")).toHaveText("2 tasks need you today, 1 of them overdue.");
  await expect(page.locator("#nav-count-today")).toHaveText("2");
  await goTo(page, "today");
  await expect(page.locator(".schedule-group .task-title")).toHaveText(["Late task", "Task for today"]);
  await expect(page.locator(".schedule-day").first()).toContainText("Overdue");
});

test("changing a task records when, and new tasks never share an id", async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  await openApp(page, { "HazFocus-tasks": [{ id: 1, title: "Old task", status: "todo" }] });
  for (const title of ["First new task", "Second new task"]) {
    await page.locator("body").press("n");
    await page.fill("#task-title", title);
    await page.click("#submit-btn");
  }
  let tasks = await savedTasks(page);
  expect(new Set(tasks.map((t) => t.id)).size).toBe(3);
  expect(tasks[0].updatedAt || "").toBe("");
  await goTo(page, "all");
  await page.locator('.task-card[data-id="1"] select').selectOption("inprogress");
  tasks = await savedTasks(page);
  expect(Date.parse(tasks.find((t) => t.id === 1).updatedAt)).toBeGreaterThan(0);
});

test("controls are at least 44px to tap on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch screens only");
  await openApp(page);
  const controls = {
    all: ["#menu-btn", "#theme-btn", "#search-input", "#filter-toggle", ".check", ".move-select", ".action-edit", ".action-delete", ".footer a >> nth=0", ".footer a >> nth=1", ".footer a >> nth=2"],
    focus: [".mode-btn", "#timer-reset", "#focus-task-select", "#immersive-btn"],
    today: ["#quick-input", "#quick-add .btn", "#plan-time", "#plan-add-select", "#plan-add-btn", ".action-plan", "#plan-fill", '[data-plan="focus"]', '[data-plan="down"]', '[data-plan="remove"]'],
    review: ["#review-prev"],
    settings: ["#theme-switch", "#name-input", "#name-form .btn", "#focus-minutes", "#export-btn"]
  };
  for (const [view, selectors] of Object.entries(controls)) {
    await goTo(page, view);
    for (const selector of selectors) {
      if (selector === '[data-plan="focus"]') await page.click("#plan-fill");
      // what a finger hits 21px from the middle, because some targets are larger than they look
      const missed = await page.locator(selector).locator("visible=true").first().evaluate((node) => {
        node.scrollIntoView({ block: "center", behavior: "instant" });
        const box = node.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        return [[0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => !node.contains(document.elementFromPoint(x + dx, y + dy)));
      });
      expect.soft(missed, `${view} ${selector}`).toEqual([]);
    }
  }

  await page.click("#mobile-add-btn");
  for (const selector of ["#task-title", "#task-category", "#task-priority", "#task-due", "#task-status", "#task-estimate", "#close-modal-btn", "#submit-btn"]) {
    expect.soft((await page.locator(selector).boundingBox()).height, selector).toBeGreaterThanOrEqual(44);
  }
});

test("the status menu and card buttons never overlap", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch screens only");
  await openApp(page);
  for (const width of [320, 360, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const view of ["all", "today"]) {
      await goTo(page, view);
      const overlaps = await page.locator(".task-card:visible").evaluateAll((cards) => cards.filter((card) => {
        const menu = card.querySelector(".move-select").getBoundingClientRect();
        const edit = card.querySelector(".card-actions .action-btn").getBoundingClientRect();
        return menu.right > edit.left && menu.bottom > edit.top && menu.top < edit.bottom;
      }).length);
      expect(overlaps, `${view} at ${width}px`).toBe(0);
    }
  }
});
