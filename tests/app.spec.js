// installable app, offline use and accessibility
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const AxeBuilder = require("@axe-core/playwright").default;
const { openApp, goTo } = require("./helpers");

test("the web app manifest is valid", async ({ page, request }) => {
  await openApp(page);
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(href)).json();
  expect(manifest).toMatchObject({ name: "HazFocus", display: "standalone", start_url: "./" });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok(), icon.src).toBe(true);
  }
  expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
});

test("every module is saved for offline use and loaded early", async () => {
  const root = path.join(__dirname, "..");
  const modules = fs.readdirSync(path.join(root, "js")).map((name) => "js/" + name);
  const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const name of modules) {
    expect(worker, name).toContain(`"${name}"`);
    expect(html, name).toContain(`rel="modulepreload" href="${name}"`);
  }
});

test("the app opens offline after the first visit", async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // reload once so the service worker controls the page
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#greeting-text")).not.toBeEmpty();
  await goTo(page, "all");
  await expect(page.locator(".task-card").first()).toBeVisible();
  await context.setOffline(false);
});

test("the page does not jump while it loads", async ({ page }) => {
  // modules arrive a little after the page, like on a real connection
  await page.route("**/js/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });
  await page.addInitScript(() => {
    window.layoutShift = 0;
    new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => { window.layoutShift += entry.value; });
    }).observe({ type: "layout-shift", buffered: true });
  });
  await openApp(page);
  await expect(page.locator("#content")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.layoutShift)).toBeLessThan(0.02);
});

test("the page shows up even when the script never arrives", async ({ page }) => {
  await page.route("**/js/main.js", (route) => route.abort());
  await page.goto("./");
  await expect(page.locator("#content")).toBeVisible({ timeout: 8000 });
});

test("the focus shortcut opens the timer", async ({ page }) => {
  await openApp(page);
  await page.goto("./#focus");
  await expect(page.locator("#focus-view")).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  for (const view of ["dashboard", "all", "today", "focus", "review", "settings"]) {
    test(`no accessibility problems on ${view} in ${theme}`, async ({ page }) => {
      await openApp(page, { "HazFocus-theme": theme });
      await goTo(page, view);
      if (view === "today") await page.click("#plan-fill");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const problems = results.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(" ")})`);
      expect(problems).toEqual([]);
    });
  }
}
