import { expect, test, type Page } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";
import { asMember } from "./helpers";

// A fixed Monday morning, so days and the week row are predictable.
const MONDAY = new Date("2026-12-14T09:00:00");
const dayAfter = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 9);

const checkin = (page: Page) => page.getByTestId("checkin");
const continueButton = (page: Page) => page.getByTestId("checkin-continue");

async function answer(page: Page, level: string, reasons: string[]) {
  await expect(checkin(page)).toBeVisible();
  await page.getByTestId(`level-${level}`).click();
  await continueButton(page).click();
  for (const r of reasons) await page.getByTestId(`reason-${r}`).click();
  await continueButton(page).click();
  await expect(page.getByTestId("checkin-done")).toBeVisible();
  // A rough day offers support and waits; the rest close themselves.
  if (level === "rough") await page.getByTestId("checkin-close").click();
  await expect(checkin(page)).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await asMember(page);
});

test("opens on the first visit of the day and walks through both screens", async ({ page }) => {
  await page.goto("/");
  await expect(checkin(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "How are you feeling today?" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await expect(continueButton(page)).toBeDisabled();
  // Still reachable: pressing it early says what's missing and moves to the choices.
  await continueButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("checkin-nudge")).toHaveText("Pick how you’re feeling to continue.");
  await expect(page.getByTestId("level-great")).toBeFocused();

  await page.getByTestId("level-low").click();
  await expect(page.getByTestId("level-low")).toHaveAttribute("aria-pressed", "true");
  await continueButton(page).click();

  await expect(page.getByRole("heading", { name: "What’s weighing on you?" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  await expect(continueButton(page)).toBeDisabled();

  // Up to two: a third pick replaces the oldest.
  await page.getByTestId("reason-racing").click();
  await page.getByTestId("reason-empty").click();
  await page.getByTestId("reason-plate").click();
  await expect(page.getByTestId("reason-racing")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("reason-empty")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("reason-plate")).toHaveAttribute("aria-pressed", "true");

  // Back keeps the level; switching to a good day changes the question.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByTestId("level-low")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("level-good").click();
  await continueButton(page).click();
  await expect(page.getByRole("heading", { name: "What’s helping?" })).toBeVisible();
  await expect(continueButton(page)).toBeDisabled();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByTestId("level-low").click();
  await continueButton(page).click();

  // "Not sure" stands alone.
  await page.getByTestId("reason-racing").click();
  await page.getByTestId("reason-lonely").click();
  await continueButton(page).click();

  const done = page.getByTestId("checkin-done");
  await expect(done).toContainText("Thanks for checking in");
  // Tie between anxiety and sadness: the first pick wins.
  await expect(done).toContainText("Low · Anxious");
  await expect(checkin(page)).toBeHidden();

  // Today's mood shows in the header and doesn't come back on reload.
  await expect(page.getByTestId("mood-chip")).toContainText("Low · Anxious");
  await page.reload();
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(page.getByTestId("mood-chip")).toBeVisible();
  await expect(checkin(page)).toHaveCount(0);
});

test("Skip for today keeps it away until tomorrow", async ({ page }) => {
  await page.goto("/");
  await expect(checkin(page)).toBeVisible();
  await page.getByRole("button", { name: "Skip for today" }).click();
  await expect(checkin(page)).toHaveCount(0);
  await expect(page.getByTestId("mood-chip")).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(checkin(page)).toHaveCount(0);

  await page.clock.setSystemTime(dayAfter(MONDAY, 1));
  await page.reload();
  await expect(checkin(page)).toBeVisible();
});

test("a tab left open overnight moves on to the new day once it's back in front", async ({ page }) => {
  await page.goto("/");
  await answer(page, "low", ["racing"]);
  await expect(page.getByTestId("mood-chip")).toBeVisible();

  await page.clock.setSystemTime(dayAfter(MONDAY, 1));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(checkin(page)).toBeVisible();
  // Yesterday's mood is no longer today's.
  await expect(page.getByTestId("mood-chip")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-mood", /./);
});

test("Esc skips the daily check-in too", async ({ page }) => {
  await page.goto("/");
  await expect(checkin(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(checkin(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(checkin(page)).toHaveCount(0);
});

test("Profile updates the mood and shows today's path", async ({ page }) => {
  await page.goto("/");
  await answer(page, "low", ["racing"]);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page).toHaveTitle("Profile · MoodLift");
  const today = page.getByTestId("profile-today");
  await expect(today).toContainText("Low · Anxious");
  await expect(page.getByTestId("mood-path")).toHaveCount(0);

  await page.getByTestId("update-mood").click();
  await expect(page.getByRole("button", { name: "Cancel" }).first()).toBeVisible();
  await answer(page, "okay", ["unsure"]);
  await page.getByTestId("update-mood").click();
  await answer(page, "good", ["people"]);

  await expect(today).toContainText("Good · Doing well");
  const path = page.getByTestId("mood-path").locator("li");
  await expect(path).toHaveText(["Low · Anxious", "Okay", "Good · Doing well"]);

  // Cancel leaves everything as it was.
  await page.getByTestId("update-mood").click();
  await page.getByRole("button", { name: "Cancel" }).first().click();
  await expect(path).toHaveCount(3);
});

test("the week row shows each day's latest mood", async ({ page }) => {
  await page.goto("/");
  await answer(page, "rough", ["plate"]);

  await page.clock.setSystemTime(dayAfter(MONDAY, 2)); // Wednesday, skipping Tuesday
  await page.goto("/profile");
  await expect(page.getByTestId("profile")).toHaveAttribute("data-hydrated", "true");
  // A new day: the daily prompt opens over Profile too.
  await answer(page, "great", ["slept"]);

  const days = page.getByTestId("mood-week").locator("li");
  await expect(days).toHaveCount(7);
  await expect(days.nth(6)).toHaveAttribute("data-day", "2026-12-16");
  await expect(days.nth(6)).toHaveAttribute("data-level", "great");
  await expect(days.nth(5)).not.toHaveAttribute("data-level", /.+/);
  await expect(days.nth(4)).toHaveAttribute("data-level", "rough");
  await expect(days.nth(4)).toContainText(/Overwhelmed/);
  await expect(page.getByTestId("profile-today")).toContainText("Great · Doing well");
});

test("Profile without a check-in today offers one", async ({ page }) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Skip for today" }).click();
  await expect(page.getByTestId("profile-today")).toContainText("You haven’t checked in today.");
  await page.getByTestId("update-mood").click();
  await answer(page, "okay", ["empty"]);
  await expect(page.getByTestId("profile-today")).toContainText("Okay · Burnt out");
});

test("fits the smallest screens with Continue in reach", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("level-rough").click();
  for (const screen of [1, 2]) {
    // Measure once the screen has finished sliding in.
    await checkin(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const button = (await continueButton(page).boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(button.y + button.height, `screen ${screen}`).toBeLessThanOrEqual(viewport.height);
    const overflowX = await checkin(page).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflowX, `screen ${screen}`).toBe(0);
    if (screen === 1) await continueButton(page).click();
  }
  // The last tile can be scrolled into view and picked.
  await page.getByTestId("reason-unsure").click();
  await expect(continueButton(page)).toBeEnabled();
});

test("tile text is legible (WCAG AA)", async ({ page }) => {
  await page.goto("/");
  const tile = page.getByTestId("level-okay");
  const rgb = await tile.evaluate((el) => getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number));
  await page.addStyleTag({ content: "nextjs-portal { visibility: hidden !important; }" });
  const bg = await brightestPixel(page, "level-okay");
  expect(contrast(rgb.slice(0, 3), bg)).toBeGreaterThanOrEqual(4.5);
});

test("screenshots", async ({ page }, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: `e2e/screenshots/${name}-${info.project.name}.png`, animations: "disabled" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.getByTestId("level-low").click();
  await shot("checkin-1");
  await continueButton(page).click();
  await page.getByTestId("reason-racing").click();
  await page.getByTestId("reason-plate").click();
  await shot("checkin-2");
  await continueButton(page).click();
  await expect(page.getByTestId("checkin-done")).toBeVisible();
  await shot("checkin-done");
  await expect(checkin(page)).toBeHidden();

  await page.getByTestId("mood-chip").click();
  await page.getByTestId("update-mood").click();
  await answer(page, "good", ["people"]);
  await shot("profile");
});
