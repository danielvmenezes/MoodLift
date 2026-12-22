import { expect, test, type Browser, type Page } from "@playwright/test";
import { FakeAccounts } from "./fake-accounts";
import { skipDailyCheckIn, skipWelcome } from "./helpers";

const EMAIL = "sam@example.com";
const PASSWORD = "a-long-password";

let accounts: FakeAccounts;
test.beforeEach(async ({ context, page }) => {
  accounts = new FakeAccounts();
  await accounts.attach(context);
  await skipDailyCheckIn(page);
  await skipWelcome(page);
});

/**
 * Another browser with nothing in it, talking to the same accounts. With
 * `checkIn`, the daily check-in isn't marked as done before every load.
 */
async function newDevice(browser: Browser, { checkIn = false } = {}) {
  const context = await browser.newContext();
  await accounts.attach(context);
  const page = await context.newPage();
  if (!checkIn) await skipDailyCheckIn(page);
  await skipWelcome(page);
  return page;
}

async function submit(page: Page, path: "/sign-up" | "/sign-in", email = EMAIL, password = PASSWORD) {
  await page.goto(path);
  await expect(page.getByTestId("auth-form")).toHaveAttribute("data-ready", "true");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  if (path === "/sign-up") await page.getByLabel("Confirm password").fill(password);
  await page.getByTestId("auth-form").getByRole("button", { name: path === "/sign-up" ? "Create account" : "Sign in" }).click();
}

/** Signs up or in and waits for the quote page. */
async function arrive(page: Page, path: "/sign-up" | "/sign-in", email = EMAIL) {
  await submit(page, path, email);
  await expect(page).toHaveURL(/:3000\/$/);
}

async function enter(page: Page, path: "/sign-up" | "/sign-in", email = EMAIL) {
  await arrive(page, path, email);
  await page.goto("/profile");
  await expect(page.getByTestId("account-email")).toHaveText(email);
  await expect(page.getByTestId("account-saved")).toHaveText("Everything is saved to your account.");
}

async function signOut(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByTestId("account")).toHaveAttribute("data-status", "out");
}

async function write(page: Page, text: string) {
  await page.goto("/");
  await expect(page.getByTestId("next-quote-button")).toBeEnabled();
  await page.getByTestId("journal-button").click();
  const sheet = page.getByTestId("journal-sheet");
  await sheet.getByTestId("journal-text").fill(text);
  await sheet.getByTestId("journal-save").click();
  await expect(sheet).toBeHidden();
}

const entries = (page: Page) => page.getByTestId("journal-entry");
const saved = () => accounts.tables.journal_entries.map((row) => row.text);

test("creating an account brings this device's data, and another device gets it", async ({ page, browser }) => {
  // From before the app asked for an account.
  await page.goto("/support");
  await page.evaluate(() => {
    const now = new Date();
    const entry = {
      id: "e1",
      createdAt: now.toISOString(),
      text: "Written before signing up",
      quote: { id: "1", text: "A quote", author: "Someone" },
    };
    localStorage.setItem("moodlift:journal:v3", JSON.stringify([entry]));
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const checkin = { id: "c1", at: now.toISOString(), day, level: "low", reasons: [], mood: "sadness", intensity: "mild" };
    localStorage.setItem("moodlift:checkins:v1", JSON.stringify([checkin]));
    localStorage.setItem("moodlift:breathe:v1", JSON.stringify([now.toISOString()]));
    localStorage.setItem("moodlift:practices:v1", JSON.stringify({ "2099-W01": [0, 3] }));
  });

  await enter(page, "/sign-up");
  await expect.poll(saved).toEqual(["Written before signing up"]);
  expect(accounts.tables.checkins).toHaveLength(1);
  expect(accounts.tables.breath_sessions).toHaveLength(1);
  expect(accounts.tables.practice_ticks).toHaveLength(2);

  const other = await newDevice(browser);
  await enter(other, "/sign-in");
  await expect(other.getByTestId("profile-today")).toContainText("Low");
  await other.goto("/journal");
  await expect(entries(other)).toHaveCount(1);
  await expect(entries(other)).toContainText("Written before signing up");
  const kept = await other.evaluate(() => [
    JSON.parse(localStorage.getItem("moodlift:practices:v1")!),
    JSON.parse(localStorage.getItem("moodlift:breathe:v1")!).length,
    document.cookie,
  ]);
  expect(kept).toEqual([{ "2099-W01": [0, 3] }, 1, expect.stringContaining("moodlift-mood=sadness")]);
  await other.context().close();
});

test("formatting and ticked checklist items reach the account and other devices", async ({ page, browser }) => {
  await enter(page, "/sign-up");
  await page.goto("/");
  await expect(page.getByTestId("next-quote-button")).toBeEnabled();
  await page.getByTestId("journal-button").click();
  const sheet = page.getByTestId("journal-sheet");
  await expect(sheet.getByTestId("journal-text")).toBeFocused();
  await page.keyboard.type("**Errands**");
  await page.keyboard.press("Enter");
  await page.keyboard.type("[ ] post office");
  await sheet.getByTestId("journal-save").click();
  await expect(sheet).toBeHidden();
  await expect.poll(saved).toEqual(["**Errands**\n- [ ] post office"]);

  await page.goto("/journal");
  await entries(page).getByRole("button").click();
  await page.getByTestId("journal-entry-sheet").getByRole("checkbox", { name: "post office" }).check();
  await expect.poll(saved).toEqual(["**Errands**\n- [x] post office"]);

  const other = await newDevice(browser);
  await enter(other, "/sign-in");
  await other.goto("/journal");
  await expect(entries(other)).toContainText("Errands");
  await entries(other).getByRole("button").click();
  const opened = other.getByTestId("journal-entry-sheet");
  await expect(opened.locator("strong")).toHaveText("Errands");
  await expect(opened.getByRole("checkbox", { name: "post office" })).toBeChecked();
  await other.context().close();
});

test("signing in on another device doesn't ask for today's check-in again", async ({ page, browser }) => {
  await enter(page, "/sign-up");
  await page.goto("/profile");
  await page.getByTestId("update-mood").click();
  await page.getByTestId("level-good").click();
  await page.getByTestId("checkin-continue").click();
  await page.locator('[data-testid^="reason-"]').first().click();
  await page.getByTestId("checkin-continue").click();
  await expect.poll(() => accounts.tables.checkins.length).toBe(1);

  // A device that hasn't asked today, and an account that's slow to answer.
  const other = await newDevice(browser, { checkIn: true });
  let answered = false;
  await other.route("**/rest/v1/checkins*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.fallback();
    answered = true;
  });
  await submit(other, "/sign-in");
  await expect(other).toHaveURL(/:3000\/$/);
  await expect(other.getByTestId("next-quote-button")).toBeEnabled();
  // Opening at any point would keep it open, so one look at the end is enough.
  await expect.poll(() => answered).toBe(true);
  await other.waitForTimeout(500);
  await expect(other.getByTestId("checkin")).toHaveCount(0);
  await other.context().close();
});

test("each account on a device gets its own daily check-in", async ({ browser }) => {
  const page = await newDevice(browser, { checkIn: true });
  const checkin = page.getByTestId("checkin");

  await arrive(page, "/sign-up");
  await expect(checkin).toBeVisible();
  await page.getByRole("button", { name: "Skip for today" }).click();
  await signOut(page);
  await expect(checkin).toHaveCount(0);

  // Someone else on the same device, the same day, is still asked.
  await arrive(page, "/sign-up", "alex@example.com");
  await expect(checkin).toBeVisible();
  await page.getByRole("button", { name: "Skip for today" }).click();
  await signOut(page);

  // Coming back: skipping still counts for today, once the account has answered.
  const synced = page.waitForResponse("**/rest/v1/checkins*");
  await arrive(page, "/sign-in");
  await synced;
  await expect(page.getByTestId("next-quote-button")).toBeEnabled();
  await expect(checkin).toHaveCount(0);
  await page.context().close();
});

test("an account made after deleting another is asked to check in", async ({ browser }) => {
  const page = await newDevice(browser, { checkIn: true });
  const checkin = page.getByTestId("checkin");

  await arrive(page, "/sign-up");
  await expect(checkin).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/profile");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByTestId("account")).toHaveAttribute("data-status", "out");

  await arrive(page, "/sign-up", "alex@example.com");
  await expect(checkin).toBeVisible();
  await page.context().close();
});

test("new, edited and deleted entries reach the other device", async ({ page, browser }) => {
  await enter(page, "/sign-up");
  await write(page, "First");
  await expect.poll(saved).toEqual(["First"]);

  const other = await newDevice(browser);
  await enter(other, "/sign-in");
  await other.goto("/journal");
  await entries(other).getByRole("button").click();
  const edited = other.getByTestId("journal-entry-sheet");
  await edited.getByRole("button", { name: "Edit entry" }).click();
  await edited.getByTestId("journal-text").fill("Second thoughts");
  await edited.getByTestId("journal-update").click();
  await expect.poll(saved).toEqual(["Second thoughts"]);

  await page.goto("/journal");
  await expect(entries(page)).toContainText("Second thoughts");
  await entries(page).getByRole("button").click();
  const opened = page.getByTestId("journal-entry-sheet");
  await expect(opened.getByTestId("journal-edited")).toBeVisible();
  await opened.getByRole("button", { name: "Delete entry" }).click();
  await opened.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(saved).toEqual([]);

  await other.reload();
  await expect(other.getByTestId("journal-empty")).toBeVisible();
  await other.context().close();
});

test("signing out clears this device, and the next person sees none of it", async ({ page }) => {
  await enter(page, "/sign-up");
  await write(page, "Sam's secret");
  await expect.poll(saved).toHaveLength(1);
  await signOut(page);
  await expect(page.getByRole("heading", { name: "Account" })).toBeFocused();
  await page.goto("/journal");
  await expect(page.getByTestId("sign-up-card")).toContainText("Your journal starts with an account");
  await expect(entries(page)).toHaveCount(0);

  await enter(page, "/sign-up", "alex@example.com");
  await page.goto("/journal");
  await expect(page.getByTestId("journal-empty")).toBeVisible();
  expect(saved()).toEqual(["Sam's secret"]);

  await signOut(page);
  await enter(page, "/sign-in");
  await page.goto("/journal");
  await expect(entries(page)).toContainText("Sam's secret");
});

test("data left by an expired session is never given to someone else", async ({ page }) => {
  await enter(page, "/sign-up");
  await write(page, "Sam's secret");
  await expect.poll(saved).toHaveLength(1);
  await page.evaluate(() => localStorage.removeItem("moodlift:auth:v1"));
  await enter(page, "/sign-up", "alex@example.com");
  await page.goto("/journal");
  await expect(page.getByTestId("journal-empty")).toBeVisible();
  expect(accounts.tables.journal_entries).toHaveLength(1);
});

test("changes made while the account can't be reached are kept, then saved", async ({ page }) => {
  await enter(page, "/sign-up");
  accounts.broken = true;
  await write(page, "Written offline");
  await page.goto("/profile");
  await expect(page.getByTestId("account-saved")).toContainText("only on this device");

  // Signing out now would lose it, so it asks.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("you’ll lose them")).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();

  accounts.broken = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("account-saved")).toHaveText("Everything is saved to your account.");
  expect(saved()).toEqual(["Written offline"]);
});

test("deleting the account asks first, then removes everything", async ({ page }) => {
  await enter(page, "/sign-up");
  await write(page, "Gone soon");
  await expect.poll(saved).toHaveLength(1);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("button", { name: "Keep account" })).toBeFocused();
  await page.getByRole("button", { name: "Keep account" }).click();
  expect(accounts.users.size).toBe(1);

  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByTestId("account")).toHaveAttribute("data-status", "out");
  expect(accounts.users.size).toBe(0);
  expect(saved()).toEqual([]);
  await page.goto("/journal");
  await expect(page.getByTestId("sign-up-card")).toBeVisible();
  await expect(entries(page)).toHaveCount(0);
});

test("the form explains what went wrong", async ({ page }) => {
  await submit(page, "/sign-in");
  await expect(page.getByTestId("auth-error")).toHaveText("That email and password don’t match an account.");
  await expect(page.getByLabel("Email")).toHaveValue(EMAIL);

  await submit(page, "/sign-up", EMAIL, "short");
  await expect(page).toHaveURL(/\/sign-up$/);
  expect(accounts.users.size).toBe(0);

  accounts.users.set(EMAIL, { id: "1", email: EMAIL, password: "x" });
  await submit(page, "/sign-up");
  await expect(page.getByTestId("auth-error")).toContainText("already an account");
});

test("creating an account needs the password typed twice", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByTestId("auth-form")).toHaveAttribute("data-ready", "true");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill("a-different-password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Confirm password")).toHaveAttribute("type", "text");
  await page.getByTestId("auth-form").getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("auth-error")).toHaveText("The passwords don’t match.");
  await expect(page.getByLabel("Confirm password")).toBeFocused();
  expect(accounts.users.size).toBe(0);

  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByTestId("auth-form").getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/:3000\/$/);
  expect(accounts.users.size).toBe(1);
});

test("the password can be changed from Profile", async ({ page }) => {
  const NEW = "another-long-password";
  await enter(page, "/sign-up");
  const form = page.getByTestId("change-password");
  const error = page.getByTestId("account-error");
  const fill = async (current: string, next: string, confirm = next) => {
    await form.getByLabel("Current password").fill(current);
    await form.getByLabel("New password", { exact: true }).fill(next);
    await form.getByLabel("Confirm new password").fill(confirm);
    await form.getByRole("button", { name: "Save password" }).click();
  };

  await page.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByLabel("Current password")).toBeFocused();
  await fill(PASSWORD, NEW, "not-the-same-password");
  await expect(error).toHaveText("The new passwords don’t match.");
  await expect(form.getByLabel("Confirm new password")).toBeFocused();
  await fill("a-wrong-password", NEW);
  await expect(error).toHaveText("That isn’t your current password.");
  await fill(PASSWORD, PASSWORD);
  await expect(error).toHaveText("That’s already your password. Choose a new one.");

  // Cancel forgets what was typed.
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change password" })).toBeFocused();
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByLabel("Current password")).toHaveValue("");
  await expect(error).toBeEmpty();

  await fill(PASSWORD, NEW);
  await expect(page.getByTestId("password-changed")).toHaveText("Your password has been changed.");
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change password" })).toBeFocused();
  expect([...accounts.users.values()][0].password).toBe(NEW);

  await signOut(page);
  await submit(page, "/sign-in");
  await expect(page.getByTestId("auth-error")).toHaveText("That email and password don’t match an account.");
  await page.getByLabel("Password", { exact: true }).fill(NEW);
  await page.getByTestId("auth-form").getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/:3000\/$/);
});

test("account screens fit, clear the nav and look right", async ({ page }, info) => {
  const check = async (name: string) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const { overflow, last, nav } = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      last: document.querySelector("main")!.lastElementChild!.getBoundingClientRect().bottom,
      nav: document.querySelector("nav")!.getBoundingClientRect().top,
    }));
    expect(overflow).toBeLessThanOrEqual(0);
    expect(last).toBeLessThanOrEqual(nav);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `e2e/screenshots/${info.project.name}-${name}.png`, fullPage: true });
  };
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
  await check("account-out");
  await submit(page, "/sign-in");
  await expect(page.getByTestId("auth-error")).not.toBeEmpty();
  await check("sign-in");
  await page.goto("/sign-up");
  await check("sign-up");
  await enter(page, "/sign-up");
  await check("account-in");
});
