import { expect, test, type Page } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";
import { skipDailyCheckIn } from "./helpers";

test.beforeEach(({ page }) => skipDailyCheckIn(page));

const LIMIT = 1000;

async function openQuotes(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(page.getByTestId("quote-text")).not.toBeEmpty();
  await expect(page.getByTestId("next-quote-button")).toBeEnabled();
}

async function openJournal(page: Page) {
  await page.goto("/journal");
  await expect(page.getByRole("heading", { level: 1, name: "Journal" })).toBeVisible();
  await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
}

/** Opens the writing sheet on the quote page; returns the quote's author. */
async function openSheet(page: Page) {
  const author = (await page.locator('[data-testid="quote-credit"] span').first().textContent())!;
  await page.getByTestId("journal-button").click();
  await expect(page.getByTestId("journal-sheet")).toBeVisible();
  return author;
}

async function writeEntry(page: Page, text: string) {
  await openSheet(page);
  await page.getByTestId("journal-text").fill(text);
  await page.getByTestId("journal-save").click();
  await expect(page.getByTestId("journal-sheet")).toBeHidden();
}

async function colour(page: Page, selector: string) {
  return page.evaluate(
    (sel) => getComputedStyle(document.querySelector(sel)!).color.match(/[\d.]+/g)!.map(Number),
    selector,
  );
}

function expectAA(rgba: number[], bg: number[]) {
  const a = rgba[3] ?? 1;
  const onBg = rgba.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
  expect(contrast(onBg, bg)).toBeGreaterThanOrEqual(4.5);
}

// Things that float over the page but aren't part of what's measured.
const HIDE_OVERLAYS = "[data-testid=bottom-nav], nextjs-portal { visibility: hidden !important; }";

test.describe("Journal list", () => {
  test("has no way to write a new entry, only a pointer to the quotes", async ({ page }) => {
    await openJournal(page);
    await expect(page).toHaveTitle("Journal · MoodLift");
    await expect(page.locator("textarea:visible")).toHaveCount(0);
    const empty = page.getByTestId("journal-empty");
    await expect(empty).toContainText("No entries yet");
    await empty.getByRole("link", { name: "Go to quotes" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("the nav's Journal tab opens the list and becomes current", async ({ page }) => {
    await openQuotes(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Journal" }).click();
    await expect(page).toHaveURL(/\/journal$/);
    await expect(nav.getByRole("link", { name: "Journal" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("textarea:visible")).toHaveCount(0);
  });
});

test.describe("Writing from a quote", () => {
  test.beforeEach(async ({ page }) => openQuotes(page));

  test("the Journal pill opens a sheet about the quote on screen; Esc and X close it", async ({ page }) => {
    const text = page.getByTestId("quote-text");
    const before = (await text.textContent())!;
    const author = await openSheet(page);
    const sheet = page.getByTestId("journal-sheet");
    await expect(sheet.getByRole("heading", { name: "Journal about this quote" })).toBeVisible();
    await expect(page.getByTestId("journal-sheet-quote")).toContainText(author);
    await expect(page.getByTestId("journal-text")).toBeFocused();

    // The page underneath never scrolls.
    const scroll = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    );
    expect(scroll).toBe(0);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await openSheet(page);
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
    await expect(text).toHaveText(before);
  });

  test("the text box stops at 1,000 characters", async ({ page }) => {
    await openSheet(page);
    const box = page.getByTestId("journal-text");
    const counter = page.getByTestId("journal-counter");

    await expect(counter).toContainText("0 / 1,000");
    await box.fill("a".repeat(900));
    await expect(counter).toContainText("900 / 1,000");
    await expect(counter).toHaveAttribute("data-level", "warn");

    // Typing past the limit stops exactly at it.
    await box.press("End");
    await box.pressSequentially("b".repeat(150));
    await expect(box).toHaveValue("a".repeat(900) + "b".repeat(100));
    await expect(counter).toContainText("Limit reached");
    await expect(counter).toHaveAttribute("data-level", "full");
  });

  test("saving closes the sheet, confirms, and the entry shows in the journal", async ({ page }) => {
    const author = await openSheet(page);
    const save = page.getByTestId("journal-save");
    await expect(save).toBeDisabled();
    await page.getByTestId("journal-text").fill("   ");
    await expect(save).toBeDisabled();
    await page.getByTestId("journal-text").fill("A slow walk before work.\nTea on the balcony.");
    await save.click();

    await expect(page.getByTestId("journal-sheet")).toBeHidden();
    const toast = page.getByTestId("journal-saved-toast");
    await expect(toast).toContainText("Saved to your journal");
    await toast.getByRole("link", { name: "View" }).click();

    await expect(page).toHaveURL(/\/journal$/);
    const entry = page.getByTestId("journal-entry");
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(author);
    // Line breaks are kept.
    await expect(entry.locator("p").last()).toHaveText("A slow walk before work.\nTea on the balcony.");
    await expect(entry.locator("time")).toContainText("Today");

    await page.reload();
    await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
    await expect(entry).toHaveCount(1);
  });

  test("unsaved text is kept for that quote only", async ({ page }) => {
    await openSheet(page);
    await page.getByTestId("journal-text").fill("Half a thought");
    await page.keyboard.press("Escape");

    await openSheet(page);
    await expect(page.getByTestId("journal-text")).toHaveValue("Half a thought");
    await page.keyboard.press("Escape");

    const text = page.getByTestId("quote-text");
    const before = (await text.textContent())!;
    await page.getByTestId("next-quote-button").click();
    await expect(text).not.toHaveText(before);
    await openSheet(page);
    await expect(page.getByTestId("journal-text")).toHaveValue("");
  });

  test("tapping Journal on the same quote again starts a new entry", async ({ page }) => {
    await writeEntry(page, "First take.");
    await writeEntry(page, "Second take.");
    await openJournal(page);
    await expect(page.getByTestId("journal-entry")).toHaveCount(2);
    // Newest first.
    await expect(page.getByTestId("journal-entry").first()).toContainText("Second take.");
  });

  test("Save stays in view while a long entry scrolls", async ({ page }) => {
    await openSheet(page);
    await page.getByTestId("journal-text").fill("A line of thought.\n".repeat(50));
    await expect(page.getByTestId("journal-save")).toBeInViewport();
  });

  test("the sheet's text is legible (WCAG AA)", async ({ page }) => {
    await openSheet(page);
    await page.getByTestId("journal-text").fill("x".repeat(950));
    await expect(page.getByTestId("journal-counter")).toHaveAttribute("data-level", "warn");
    const colours = await Promise.all([
      colour(page, "[data-testid=journal-sheet] label"),
      colour(page, "[data-testid=journal-counter]"),
      colour(page, "[data-testid=journal-sheet-quote] figcaption"),
    ]);
    await page.addStyleTag({ content: HIDE_OVERLAYS });
    const bg = await brightestPixel(page, "journal-sheet");
    for (const c of colours) expectAA(c, bg);
  });
});

test.describe("Editing in the journal", () => {
  test.beforeEach(async ({ page }) => {
    await openQuotes(page);
    await writeEntry(page, "Original thought.");
    await openJournal(page);
  });

  test("Cancel reverts, Save persists and marks the entry edited", async ({ page }) => {
    const entry = page.getByTestId("journal-entry");
    const edit = entry.getByRole("button", { name: /^Edit entry from/ });

    await edit.click();
    const box = entry.getByTestId("journal-text");
    await expect(box).toBeFocused();
    await expect(box).toHaveValue("Original thought.");
    await box.fill("Changed my mind.");
    await entry.getByRole("button", { name: "Cancel" }).click();
    await expect(entry).toContainText("Original thought.");
    await expect(edit).toBeFocused();
    await expect(entry.getByTestId("journal-edited")).toHaveCount(0);

    await edit.click();
    await box.fill("Changed my mind.");
    await entry.getByTestId("journal-update").click();
    await expect(entry).toContainText("Changed my mind.");
    await expect(entry.getByTestId("journal-edited")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
    await expect(entry).toContainText("Changed my mind.");
    await expect(entry.getByTestId("journal-edited")).toBeVisible();
  });

  test("the limit applies while editing, and an emptied entry can't be saved", async ({ page }) => {
    const entry = page.getByTestId("journal-entry");
    await entry.getByRole("button", { name: /^Edit entry from/ }).click();
    const box = entry.getByTestId("journal-text");

    await box.fill("a".repeat(LIMIT));
    await box.press("End");
    await box.pressSequentially("zz");
    await expect(box).toHaveValue("a".repeat(LIMIT));
    await expect(entry.getByTestId("journal-counter")).toContainText("Limit reached");

    await box.fill("");
    await expect(entry.getByTestId("journal-update")).toBeDisabled();
  });

  test("delete takes two steps", async ({ page }) => {
    const entry = page.getByTestId("journal-entry");
    await entry.getByRole("button", { name: /^Delete entry from/ }).click();
    await entry.getByRole("button", { name: "Keep" }).click();
    await expect(entry).toHaveCount(1);
    await entry.getByRole("button", { name: /^Delete entry from/ }).click();
    await entry.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(entry).toHaveCount(0);
    await expect(page.getByTestId("journal-empty")).toBeVisible();
    // Focus doesn't fall back to the top of the page.
    await expect(page.getByRole("link", { name: "Go to quotes" })).toBeFocused();
  });

  test("a double click on delete keeps the entry, and the question is spelled out", async ({ page }) => {
    const entry = page.getByTestId("journal-entry");
    // The second click lands on Keep, which takes the bin's place.
    await entry.getByRole("button", { name: /^Delete entry from/ }).dblclick();
    await expect(entry).toHaveCount(1);
    await entry.getByRole("button", { name: /^Delete entry from/ }).click();
    await expect(entry.getByRole("group", { name: "Delete this entry? You can’t undo this." })).toBeVisible();
    await expect(entry.getByRole("button", { name: "Keep" })).toBeFocused();
  });

  test("entries are legible (WCAG AA)", async ({ page }) => {
    const colours = await Promise.all([
      colour(page, "[data-testid=journal-entry] time"),
      colour(page, "[data-testid=journal-entry] p:last-child"),
      colour(page, "[data-testid=journal-entry] figcaption"),
    ]);
    await page.addStyleTag({ content: HIDE_OVERLAYS });
    const bg = await brightestPixel(page, "journal-entry");
    for (const c of colours) expectAA(c, bg);
  });
});

test.describe("Journal layout", () => {
  test("fits sideways, scrolls clear of the nav, and going back keeps the quote", async ({ page }) => {
    await openQuotes(page);
    const text = page.getByTestId("quote-text");
    const before = (await text.textContent())!;
    await writeEntry(page, "A long thought. ".repeat(40));
    await writeEntry(page, "W".repeat(400)); // no spaces: must still wrap

    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Journal" }).click();
    await expect(page.getByTestId("journal-entry")).toHaveCount(2);
    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBe(0);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const [last, navBox] = await Promise.all([
      page.getByTestId("journal-entry").last().boundingBox(),
      page.getByTestId("bottom-nav").boundingBox(),
    ]);
    expect(last!.y + last!.height).toBeLessThanOrEqual(navBox!.y);

    await nav.getByRole("link", { name: "Quotes" }).click();
    await expect(text).toHaveText(before);
  });

  test("screenshots", async ({ page }, testInfo) => {
    const shot = (name: string) =>
      page.screenshot({ path: `e2e/screenshots/${name}-${testInfo.project.name}.png`, animations: "disabled" });

    await openQuotes(page);
    await openSheet(page);
    await page
      .getByTestId("journal-text")
      .fill("Too many tabs open, in my browser and my head. Ten minutes outside without my phone helped.");
    await page.evaluate(() => document.fonts.ready);
    await shot("journal-sheet");
    await page.getByTestId("journal-save").click();
    await shot("journal-toast");

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Journal" }).click();
    const entry = page.getByTestId("journal-entry");
    await expect(entry).toHaveCount(1);
    await shot("journal");
    await entry.getByRole("button", { name: /^Edit entry from/ }).click();
    await shot("journal-edit");
  });
});
