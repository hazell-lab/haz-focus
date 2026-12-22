// sign in and sync: two devices, no connection, errors and the rules in the database
const { test: base, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { createCloud, people } = require("./cloud");
const { openApp, goTo, savedTasks } = require("./helpers");

const test = base.extend({
  cloud: async ({}, use) => {
    const cloud = await createCloud();
    await use(cloud);
    await cloud.db.close();
  },
  // a second device of the same kind with its own storage
  otherPage: async ({ browser, contextOptions, baseURL }, use) => {
    const context = await browser.newContext({ ...contextOptions, baseURL });
    await use(await context.newPage());
    await context.close();
  }
});
test.use({ serviceWorkers: "block" });

const task = (id, title, extra = {}) => ({
  id, title, description: "", category: "study", priority: "medium", dueDate: "", status: "todo",
  createdAt: "2026-10-01", updatedAt: "2026-10-01T10:00:00.000Z", ...extra
});
const row = (id, title, changedAt) => ({ kind: "task", id: String(id), data: title === null ? null : task(id, title), deleted: title === null, changed_at: changedAt });
const status = (page) => page.locator("#account-status");
const titles = async (page) => (await savedTasks(page)).map((item) => item.title).sort();

async function start(page, cloud, tasks, saved = {}) {
  await cloud.connect(page.context());
  const errors = await openApp(page, tasks ? { "HazFocus-tasks": tasks, ...saved } : saved);
  await goTo(page, "settings");
  return errors;
}

// press sign in and wait until the app has been left and loaded again
async function goThroughSignIn(page) {
  await page.evaluate(() => { window.isOldPage = true; });
  await page.locator("#account-sign-in").click();
  await expect.poll(() => page.evaluate(() => Boolean(window.isOldPage)).catch(() => true)).toBe(false);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#greeting-text")).not.toBeEmpty();
}

async function signIn(page) {
  await goThroughSignIn(page);
  await expect(page.locator(".toast", { hasText: "Signed in" })).toBeVisible();
  await goTo(page, "settings");
  await expect(status(page)).toContainText("Synced at");
}

async function sync(page) {
  await goTo(page, "settings");
  await page.locator("#account-sync").click();
  await expect(status(page)).toContainText("Synced at");
}

async function rename(page, from, to) {
  await goTo(page, "all");
  await page.locator(".task-card", { hasText: from }).locator(".action-edit").click();
  await page.locator("#task-title").fill(to);
  await page.locator("#submit-btn").click();
  await expect(page.locator("#task-modal")).toBeHidden();
}

test("without a project the account section stays hidden and nothing is sent", async ({ page }) => {
  const outside = [];
  page.on("request", (request) => { if (/supabase|cloud\.test/.test(request.url())) outside.push(request.url()); });
  await page.route("**/js/cloud-config.js", (route) => route.fulfill({ contentType: "text/javascript", body: 'export const CLOUD_URL = ""; export const CLOUD_KEY = "";' }));
  await openApp(page);
  await goTo(page, "settings");
  await expect(page.locator("#account-section")).toBeHidden();
  expect(outside).toEqual([]);
});

test("nothing is sent before signing in", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await expect(page.locator("#account-title")).toHaveText("Sync across your devices");
  await goTo(page, "all");
  await page.locator("#quick-input").fill("Private thing");
  await page.locator("#quick-input").press("Enter");
  await page.waitForTimeout(2000);
  expect(cloud.requests).toEqual([]);
});

test("signing in adds this browser's tasks and a second device gets them", async ({ page, otherPage, cloud }) => {
  const errors = await start(page, cloud, [task(1, "Essay")], {
    "HazFocus-name": "Ada",
    "HazFocus-focus-sessions": [{ taskId: 1, category: "study", date: "2026-10-01", minutes: 25 }]
  });
  await signIn(page);
  expect(cloud.authorize.get("provider")).toBe("github");
  expect(cloud.authorize.get("code_challenge_method")).toBe("s256");
  expect(page.url()).not.toContain("code=");
  await expect(page.locator("#account-title")).toHaveText("Signed in as ada");
  expect(await cloud.titles("ada")).toEqual(["Essay"]);

  // a new device starts with samples, they make way for the real tasks
  await start(otherPage, cloud, null);
  expect((await savedTasks(otherPage)).length).toBe(10);
  await signIn(otherPage);
  expect(await titles(otherPage)).toEqual(["Essay"]);
  await expect(otherPage.locator("#name-input")).toHaveValue("Ada");
  const sessions = await otherPage.evaluate(() => JSON.parse(localStorage.getItem("HazFocus-focus-sessions")));
  expect(sessions.filter((entry) => !entry.sample).map((entry) => entry.minutes)).toEqual([25]);
  expect(await cloud.titles("ada")).toEqual(["Essay"]);
  expect(errors).toEqual([]);
});

test("a name typed before signing in is kept when the account has none", async ({ page, otherPage, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  await start(otherPage, cloud, [], { "HazFocus-name": "Ada" });
  await signIn(otherPage);
  await expect(otherPage.locator("#name-input")).toHaveValue("Ada");
  await sync(page);
  await expect(page.locator("#name-input")).toHaveValue("Ada");
});

test("samples are not sent until they are changed", async ({ page, cloud }) => {
  await start(page, cloud, null);
  await signIn(page);
  expect(await cloud.titles("ada")).toEqual([]);
  expect((await savedTasks(page)).length).toBe(10);
  await rename(page, "Update portfolio", "Update my portfolio");
  await sync(page);
  expect(await cloud.titles("ada")).toEqual(["Update my portfolio"]);
});

test("adding, editing and deleting reach the other device", async ({ page, otherPage, cloud }) => {
  await start(page, cloud, [task(1, "Essay"), task(2, "Lab report")]);
  await signIn(page);
  await start(otherPage, cloud, []);
  await signIn(otherPage);

  await rename(page, "Essay", "Long essay");
  await page.locator(".task-card", { hasText: "Lab report" }).locator(".action-delete").click();
  await page.locator("#confirm-ok-btn").click();
  await page.locator("#quick-input").fill("Call the bank");
  await page.locator("#quick-input").press("Enter");
  // sent on its own shortly after
  await expect.poll(() => cloud.titles("ada")).toEqual(["Call the bank", "Long essay"]);

  await sync(otherPage);
  expect(await titles(otherPage)).toEqual(["Call the bank", "Long essay"]);
  // nothing of a deleted task stays in the account
  const left = await cloud.as("ada", (tx) => tx.query("select data from public.records where kind = 'task' and id = '2'"));
  expect(left.rows).toEqual([{ data: null }]);
});

test("the newest edit wins, also when it was made offline", async ({ page, otherPage, cloud }) => {
  await start(page, cloud, [task(1, "Essay"), task(2, "Lab report")]);
  await signIn(page);
  await start(otherPage, cloud, []);
  await signIn(otherPage);

  cloud.isDown = true;
  await rename(page, "Essay", "Essay from the first device");
  await goTo(page, "settings");
  await page.locator("#account-sync").click();
  await expect(status(page)).toContainText("can not be reached");
  await rename(otherPage, "Lab report", "Lab report from the second device");
  await rename(otherPage, "Essay", "Essay from the second device");
  cloud.isDown = false;

  // the later edit arrives first, the older one must not replace it
  await sync(otherPage);
  await sync(page);
  await sync(otherPage);
  const expected = ["Essay from the second device", "Lab report from the second device"];
  expect(await titles(page)).toEqual(expected);
  expect(await titles(otherPage)).toEqual(expected);
  expect(await cloud.titles("ada")).toEqual(expected);
});

test("changes made while the app was closed or signed out are sent later", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  await page.locator("#account-sign-out").click();
  await expect(page.locator("#account-title")).toHaveText("Sync across your devices");
  expect(await titles(page)).toEqual(["Essay"]);
  await rename(page, "Essay", "Essay after signing out");
  await page.waitForTimeout(1800);
  expect(await cloud.titles("ada")).toEqual(["Essay"]);
  await page.reload();
  await goTo(page, "settings");
  await signIn(page);
  expect(await cloud.titles("ada")).toEqual(["Essay after signing out"]);
});

test("another person on this browser does not get the first one's tasks", async ({ page, cloud }) => {
  await cloud.save("bob", [row(7, "Task of bob", "2026-10-02T10:00:00Z")]);
  await start(page, cloud, [task(1, "Diary of ada")]);
  await signIn(page);
  await page.locator("#account-sign-out").click();
  await expect(page.locator("#account-sign-in")).toBeVisible();

  cloud.signInAs = "bob";
  await goThroughSignIn(page);
  await expect(page.locator(".toast", { hasText: "Signed in" })).toBeVisible();
  await goTo(page, "settings");
  await expect(status(page)).toContainText("another account");
  expect(await cloud.titles("bob")).toEqual(["Task of bob"]);

  await page.locator("#account-replace").click();
  await page.locator("#confirm-ok-btn").click();
  await expect.poll(() => titles(page)).toEqual(["Task of bob"]);
  expect(await cloud.titles("bob")).toEqual(["Task of bob"]);
  expect(await cloud.titles("ada")).toEqual(["Diary of ada"]);
});

test("damaged or missing storage never deletes the account's tasks", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  for (const damage of [() => localStorage.setItem("HazFocus-tasks", "{broken"), () => localStorage.removeItem("HazFocus-tasks")]) {
    await page.evaluate(damage);
    await page.reload();
    await goTo(page, "settings");
    await page.waitForTimeout(1000);
    expect(await cloud.titles("ada")).toEqual(["Essay"]);
  }
  await expect.poll(() => titles(page)).toEqual(["Essay"]);
});

test("an ended sign in keeps the tasks and offers to sign in again", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  cloud.isRevoked = true;
  await page.locator("#account-sync").click();
  await expect(status(page)).toContainText("Sign in again");
  await rename(page, "Essay", "Essay two");
  await goTo(page, "settings");
  cloud.isRevoked = false;
  await signIn(page);
  expect(await cloud.titles("ada")).toEqual(["Essay two"]);
});

test("the account section is accessible and fits small screens", async ({ page, cloud, isMobile }) => {
  await start(page, cloud, [task(1, "Essay")]);
  const check = async () => {
    const result = await new AxeBuilder({ page }).include("#account-section").analyze();
    expect(result.violations.map((item) => item.id)).toEqual([]);
    if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  };
  await check();
  await signIn(page);
  await check();
  await page.locator("#theme-btn").click();
  await check();
});

test("sync now answers right away, also while it has to wait", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  // another tab is syncing
  await page.evaluate(() => new Promise((ready) => {
    navigator.locks.request("hazfocus-sync", () => new Promise((release) => { window.releaseLock = release; ready(); }));
  }));
  await page.locator("#account-sync").click();
  await expect(status(page)).toContainText("Syncing");
  await expect(page.locator("#account-sync")).toBeDisabled();
  await page.evaluate(() => window.releaseLock());
  await expect(status(page)).toContainText("Synced at");
});

test("screen readers hear a sync they asked for and problems, not every automatic sync", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  const live = page.locator("#account-live");
  await page.evaluate(() => {
    window.heard = [];
    const element = document.querySelector("#account-live");
    new MutationObserver(() => { if (element.textContent) window.heard.push(element.textContent); }).observe(element, { childList: true });
  });
  const heard = () => page.evaluate(() => window.heard.splice(0));
  // coming back online starts a sync by itself
  const automatic = async () => {
    const before = cloud.requests.length;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    if (!cloud.isDown) await expect.poll(() => cloud.requests.length).toBeGreaterThan(before);
  };

  await automatic();
  await expect(status(page)).toContainText("Synced at");
  expect(await heard()).toEqual([]);

  cloud.isDown = true;
  await automatic();
  await expect(live).toContainText("can not be reached");
  await automatic();
  await expect(status(page)).toContainText("can not be reached");
  expect(await heard()).toHaveLength(1);

  cloud.isDown = false;
  await page.locator("#account-sync").click();
  await expect(live).toContainText("Synced at");
  expect((await heard())[0]).toBe("Syncing");
});

test("cancelling the sign in changes nothing", async ({ page, cloud }) => {
  cloud.isDenied = true;
  await start(page, cloud, [task(1, "Essay")]);
  await goThroughSignIn(page);
  await goTo(page, "settings");
  await expect(page.locator("#account-sign-in")).toBeVisible();
  expect(cloud.requests).toEqual(["GET /auth/v1/authorize"]);
});

test("an open form is not disturbed by a sync", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  await cloud.save("ada", [row(1, "Essay from elsewhere", new Date().toISOString())]);
  await goTo(page, "all");
  await page.locator(".action-edit").click();
  await page.locator("#task-title").fill("My newer title");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(500);
  await expect(page.locator("#task-title")).toHaveValue("My newer title");
  await page.locator("#submit-btn").click();
  await expect.poll(() => cloud.titles("ada"), { timeout: 8000 }).toEqual(["My newer title"]);
});

test("two tabs show each other's changes", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  const tab = await page.context().newPage();
  await tab.goto("./");
  await goTo(tab, "all");
  await tab.locator("#quick-input").fill("From the other tab");
  await tab.locator("#quick-input").press("Enter");
  await goTo(page, "all");
  await expect(page.locator(".task-card")).toHaveCount(2);
});

test("an account can be deleted from the app", async ({ page, cloud }) => {
  await start(page, cloud, [task(1, "Essay")]);
  await signIn(page);
  await page.locator("#account-delete").click();
  await page.locator("#confirm-ok-btn").click();
  await expect(page.locator(".toast").last()).toContainText("Account deleted");
  await expect(page.locator("#account-sign-in")).toBeVisible();
  expect(await titles(page)).toEqual(["Essay"]);
  const left = await cloud.db.query("select (select count(*)::int from public.records) as records, (select count(*)::int from auth.users where id = $1) as users", [people.ada.id]);
  expect(left.rows).toEqual([{ records: 0, users: 0 }]);
});

test.describe("database rules", () => {
  test.skip(({ isMobile }) => isMobile, "the same on every screen");

  test("people only reach their own records", async ({ cloud }) => {
    await cloud.save("ada", [row(1, "Diary", "2026-10-01T10:00:00Z")]);
    expect(await cloud.titles("bob")).toEqual([]);
    // the same id is a different record for someone else
    await cloud.save("bob", [row(1, "Other", "2026-10-03T10:00:00Z")]);
    expect(await cloud.titles("ada")).toEqual(["Diary"]);

    const changed = await cloud.as("bob", (tx) => tx.query("update public.records set data = '{}' where user_id = $1", [people.ada.id]));
    expect(changed.affectedRows).toBe(0);
    await expect(cloud.as("bob", (tx) => tx.query(
      "insert into public.records (user_id, kind, id, data, changed_at) values ($1, 'task', '9', '{}', now())", [people.ada.id]))).rejects.toThrow(/row-level security/);
    await expect(cloud.as("bob", (tx) => tx.query("update public.records set user_id = $1, id = '5', changed_at = now()", [people.ada.id]))).rejects.toThrow(/row-level security/);
    await expect(cloud.as(null, (tx) => tx.query("select * from public.records"))).rejects.toThrow(/permission denied/);
    await expect(cloud.as(null, (tx) => tx.query("select public.delete_account()"))).rejects.toThrow(/permission denied/);
    await expect(cloud.as("bob", (tx) => tx.query("delete from public.records"))).rejects.toThrow(/permission denied/);
  });

  test("older changes lose and a fast clock does not win forever", async ({ cloud }) => {
    await cloud.save("ada", [row(1, "Newer", "2026-10-02T10:00:00Z")]);
    await cloud.save("ada", [row(1, "Older", "2026-10-01T10:00:00Z")]);
    expect(await cloud.titles("ada")).toEqual(["Newer"]);
    await cloud.save("ada", [row(1, "From the future", "2090-01-01T00:00:00Z")]);
    await cloud.save("ada", [row(1, "After that", new Date(Date.now() + 1000).toISOString())]);
    expect(await cloud.titles("ada")).toEqual(["After that"]);
  });

  test("records have a size and a kind", async ({ cloud }) => {
    await expect(cloud.save("ada", [row(1, "x".repeat(21000), "2026-10-01T10:00:00Z")])).rejects.toThrow(/check constraint/);
    await expect(cloud.save("ada", [{ ...row(1, "x", "2026-10-01T10:00:00Z"), kind: "photo" }])).rejects.toThrow(/check constraint/);
  });

  test("one person can not fill the database", async ({ cloud }) => {
    await expect(cloud.as("ada", (tx) => tx.query(
      "insert into public.records (kind, id, data, changed_at) select 'task', n::text, '{}', now() from generate_series(1, 20001) n"))).rejects.toThrow(/too many records/);
  });

  test("the setup can be run twice", async ({ cloud }) => {
    await cloud.save("ada", [row(1, "Diary", "2026-10-01T10:00:00Z")]);
    await cloud.db.exec(require("fs").readFileSync("supabase/schema.sql", "utf8"));
    expect(await cloud.titles("ada")).toEqual(["Diary"]);
  });
});
