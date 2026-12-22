// the case study page
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const AxeBuilder = require("@axe-core/playwright").default;

const root = path.join(__dirname, "..");

for (const theme of ["light", "dark"]) {
  test(`the case study is accessible and complete in ${theme}`, async ({ page }) => {
    const errors = [];
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.addInitScript((value) => localStorage.setItem("HazFocus-theme", value), theme);
    await page.goto("./case-study.html");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    for (const image of await page.locator("main img").all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0);
    }
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((item) => item.id)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the case study fits a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./case-study.html");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("the app and the case study link to each other", async ({ page }) => {
  await page.goto("./");
  await page.locator(".footer").getByRole("link", { name: "Case study" }).click();
  await expect(page).toHaveURL(/case-study\.html$/);
  await page.getByRole("link", { name: "Open the app" }).first().click();
  await expect(page.locator("#greeting-text")).not.toBeEmpty();
});

test("the pages and files the case study uses exist and are published", () => {
  const html = fs.readFileSync(path.join(root, "case-study.html"), "utf8");
  const files = [...html.matchAll(/(?:src|href|poster)="((?:assets|css)\/[^"]+)"/g)].map((match) => match[1]);
  expect(files.length).toBeGreaterThan(5);
  files.forEach((file) => expect(fs.existsSync(path.join(root, file)), file).toBe(true));
  const workflow = fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8");
  expect(workflow).toContain("case-study.html");
});
