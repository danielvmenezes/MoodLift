import { expect, test, type Page } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";
import { FakeAccounts } from "./fake-accounts";

// A fixed morning, so "today" doesn't roll over mid-test.
const MONDAY = new Date("2026-12-14T09:00:00");
const LIMIT = 5;

test.beforeEach(async ({ context, page }) => {
  await new FakeAccounts().attach(context);
  await page.clock.install({ time: MONDAY });
});

const prompt = (page: Page) => page.getByTestId("account-prompt");
const text = (page: Page) => page.getByTestId("quote-text");
const next = (page: Page) => page.getByTestId("next-quote-button");
const seen = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("moodlift:preview:v1") ?? "{}").seen?.length ?? 0);

async function skip(page: Page, path = "/") {
  await page.goto(path);
  await expect(prompt(page)).toHaveAttribute("data-reason", "welcome");
  await page.getByTestId("account-prompt-skip").click();
  await expect(prompt(page)).toHaveCount(0);
}

/** Reads today's quotes, returning each one's text. */
async function readAll(page: Page) {
  const quotes: string[] = [];
  for (let i = 1; i <= LIMIT; i++) {
    await expect.poll(() => seen(page)).toBe(i);
    quotes.push((await text(page).textContent())!);
    if (i < LIMIT) await next(page).click();
  }
  return quotes;
}

test("asks for an account first, and skipping lasts for the day", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to MoodLift" })).toBeFocused();
  await expect(prompt(page).getByRole("link", { name: "Create account" })).toBeInViewport();
  await expect(page.getByTestId("account-prompt-skip")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(prompt(page)).toHaveCount(0);
  // Check-ins need an account.
  await expect(page.getByTestId("checkin")).toHaveCount(0);
  await expect.poll(() => seen(page)).toBe(1);

  await page.reload();
  await expect.poll(() => seen(page)).toBe(2);
  await expect(prompt(page)).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-12-15T09:00:00"));
  await page.reload();
  await expect(prompt(page)).toHaveAttribute("data-reason", "welcome");
});

test("creating an account from the welcome screen opens everything", async ({ page }) => {
  await page.goto("/");
  await prompt(page).getByRole("link", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(prompt(page)).toHaveCount(0);
  await page.getByLabel("Email").fill("sam@example.com");
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByLabel("Confirm password").fill("a-long-password");
  await page.getByTestId("auth-form").getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/:3000\/$/);
  await page.getByRole("button", { name: "Skip for today" }).click();
  for (let i = 0; i < LIMIT + 2; i++) {
    const before = (await text(page).textContent())!;
    await next(page).click();
    await expect(text(page)).not.toHaveText(before);
  }
  await page.getByTestId("journal-button").click();
  await expect(page.getByTestId("journal-sheet")).toBeVisible();
});

test("a tab left open overnight asks again once it's back in front", async ({ page }) => {
  await skip(page);
  await page.clock.setSystemTime(new Date("2026-12-15T09:00:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(prompt(page)).toHaveAttribute("data-reason", "welcome");
});

test("stops at the day's limit, even after a refresh", async ({ page, browserName }) => {
  await skip(page);
  const quotes = await readAll(page);
  await next(page).click();
  await expect(prompt(page)).toHaveAttribute("data-reason", "limit");
  await expect(prompt(page).getByRole("link", { name: "Talk to someone" })).toBeVisible();
  await page.getByTestId("account-prompt-skip").click();
  // Safari never focuses a tapped button, so there is nothing to go back to.
  if (browserName !== "webkit") await expect(next(page)).toBeFocused();
  await expect(text(page)).toHaveText(quotes[LIMIT - 1]);

  // Going back over today's quotes is free.
  await page.getByTestId("undo-button").click();
  await expect(text(page)).toHaveText(quotes[LIMIT - 2]);
  await next(page).click();
  await expect(text(page)).toHaveText(quotes[LIMIT - 1]);
  await expect(prompt(page)).toHaveCount(0);

  // A refresh brings back the same quotes, not a new one.
  await page.reload();
  await expect(text(page)).toHaveText(quotes[LIMIT - 1]);
  await page.getByTestId("undo-button").click();
  await expect(text(page)).toHaveText(quotes[LIMIT - 2]);
  await next(page).click();
  await next(page).click();
  await expect(prompt(page)).toHaveAttribute("data-reason", "limit");

  // Tomorrow there are more.
  await page.clock.setFixedTime(new Date("2026-12-15T09:00:00"));
  await page.reload();
  await page.getByTestId("account-prompt-skip").click();
  await expect.poll(() => seen(page)).toBe(1);
  await next(page).click();
  await expect.poll(() => seen(page)).toBe(2);
});

test("the prompt closes when you follow a link and doesn't come back with the page", async ({ page }) => {
  await skip(page);
  await page.getByTestId("journal-button").click();
  await expect(prompt(page)).toHaveAttribute("data-reason", "journal");
  await prompt(page).getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goBack();
  await expect(next(page)).toBeVisible();
  await expect(prompt(page)).toHaveCount(0);
});

test("other pages offer an account in place of what needs one", async ({ page }) => {
  await skip(page, "/journal");
  await expect(page.getByTestId("sign-up-card")).toBeVisible();
  await expect(page.getByTestId("journal-empty")).toHaveCount(0);

  await page.goto("/week");
  await expect(page.getByTestId("sign-up-card")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /start/i })).toBeVisible();

  await page.goto("/profile");
  await expect(page.getByTestId("account").getByRole("link", { name: "Create account" })).toBeVisible();
  await expect(page.getByTestId("update-mood")).toHaveCount(0);
});

test("support and credits are never interrupted", async ({ page }) => {
  for (const path of ["/support", "/credits"]) {
    await page.goto(path);
    await page.waitForTimeout(500);
    await expect(prompt(page)).toHaveCount(0);
  }
});

test("entries written before accounts stay readable", async ({ page }) => {
  await page.goto("/support");
  await page.evaluate(() => {
    const quote = { id: "1", text: "A quote", author: "Someone" };
    const entry = { id: "e1", createdAt: new Date().toISOString(), text: "From before", quote };
    localStorage.setItem("moodlift:journal:v3", JSON.stringify([entry]));
  });
  await skip(page, "/journal");
  await expect(page.getByTestId("journal-entry")).toContainText("From before");
  await expect(page.getByTestId("sign-up-card")).toContainText("Keep these entries");
});

test("prompts and locked pages fit, are legible (WCAG AA) and look right", async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `e2e/screenshots/${info.project.name}-preview-${name}.png` });
  const fits = async () => {
    const actions = prompt(page).locator("a, button");
    for (const action of await actions.all()) await expect(action).toBeInViewport({ ratio: 1 });
  };
  await page.goto("/");
  await expect(prompt(page)).toBeVisible();
  await page.clock.runFor(1000);
  await page.waitForTimeout(400);
  await fits();
  await shot("welcome");
  const note = prompt(page).getByText(/^Create an account to get quotes/);
  const colour = await note.evaluate((el) => getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number));
  // It hides the contents to measure, so put them back after.
  const bg = await brightestPixel(page, "account-prompt");
  await page.evaluate(() => [...document.querySelectorAll("style")].at(-1)!.remove());
  const a = colour[3] ?? 1;
  expect(contrast(colour.slice(0, 3).map((v, k) => v * a + bg[k] * (1 - a)), bg)).toBeGreaterThanOrEqual(4.5);

  await page.getByTestId("account-prompt-skip").click();
  await readAll(page);
  await next(page).click();
  await expect(prompt(page)).toBeVisible();
  await page.waitForTimeout(400);
  await fits();
  await shot("limit");
  await page.getByTestId("account-prompt-skip").click();
  for (const path of ["journal", "week", "profile"]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/screenshots/${info.project.name}-preview-${path}.png`, fullPage: true });
  }
});
