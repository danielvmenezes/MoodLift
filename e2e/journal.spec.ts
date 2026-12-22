import { expect, test, type Page } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";
import { openAsMember } from "./helpers";

test.beforeEach(({ page }) => openAsMember(page));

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
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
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
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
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
    await expect(box).toHaveText("a".repeat(900) + "b".repeat(100));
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
    // Line breaks are kept: each line is its own paragraph.
    await expect(entry.getByTestId("journal-entry-text").locator("p")).toHaveText([
      "A slow walk before work.",
      "Tea on the balcony.",
    ]);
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
    await expect(page.getByTestId("journal-text")).toHaveText("Half a thought");
    await page.keyboard.press("Escape");

    const text = page.getByTestId("quote-text");
    const before = (await text.textContent())!;
    await page.getByTestId("next-quote-button").click();
    await expect(text).not.toHaveText(before);
    await openSheet(page);
    await expect(page.getByTestId("journal-text")).toHaveText("");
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
    await expect(box).toHaveText("Original thought.");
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
    await expect(box).toHaveText("a".repeat(LIMIT));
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

/** What's stored for the only entry: Markdown. */
const storedText = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("moodlift:journal:v3") ?? "[]")[0]?.text as string | undefined);
const draftText = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("moodlift:journal-draft:v3") ?? "{}").text as string | undefined);

/** Puts saved entries straight in, as if written earlier. */
async function seedEntries(page: Page, ...texts: string[]) {
  await page.evaluate((texts) => {
    const entries = texts.map((text, i) => ({
      id: `seed-${i}`,
      createdAt: new Date(Date.now() - i * 60_000).toISOString(),
      text,
      quote: { id: "1", text: "A quote", author: "Someone" },
    }));
    localStorage.setItem("moodlift:journal:v3", JSON.stringify(entries));
  }, texts);
}

test.describe("Formatting", () => {
  test.beforeEach(({ page }) => openQuotes(page));

  test("the Aa panel sets styles, and the saved entry shows them", async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByTestId("journal-sheet");
    const box = sheet.getByTestId("journal-text");
    await expect(box).toBeFocused();
    await expect(sheet.getByTestId("format-panel")).toBeHidden();

    const aa = sheet.getByRole("button", { name: "Text style" });
    await aa.click();
    await expect(aa).toHaveAttribute("aria-expanded", "true");
    // The panel's buttons leave the cursor where it was.
    await sheet.getByRole("button", { name: "Title", exact: true }).click();
    await expect(box).toBeFocused();
    await expect(sheet.getByRole("button", { name: "Title", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.type("Sunday");
    await page.keyboard.press("Enter");
    // A new line after a title is body text again.
    await expect(sheet.getByRole("button", { name: "Body" })).toHaveAttribute("aria-pressed", "true");

    for (const [name, word] of [
      ["Bold", "bold"],
      ["Italic", "slanted"],
      ["Underline", "under"],
      ["Strikethrough", "gone"],
    ]) {
      const button = sheet.getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.type(word);
      await button.click();
      await page.keyboard.type(" ");
    }
    await page.keyboard.type("plain, with a * star");
    await expect(box.locator("h1")).toHaveText("Sunday");
    await expect.poll(() => draftText(page)).toBe("# Sunday\n**bold** *slanted* ++under++ ~~gone~~ plain, with a \\* star");
    await expect(sheet.getByTestId("journal-counter")).toContainText("51 / 1,000");

    await sheet.getByTestId("journal-save").click();
    await openJournal(page);
    const text = page.getByTestId("journal-entry-text");
    await expect(text.locator('[data-style="title"]')).toHaveText("Sunday");
    await expect(text.locator("strong")).toHaveText("bold");
    await expect(text.locator("em")).toHaveText("slanted");
    await expect(text.locator("u")).toHaveText("under");
    await expect(text.locator("s")).toHaveText("gone");
    await expect(text).toContainText("plain, with a * star");
  });

  test("Markdown shortcuts format as you type, and lists carry on with Return", async ({ page }) => {
    await openSheet(page);
    const box = page.getByTestId("journal-text");
    await expect(box).toBeFocused();
    await page.keyboard.type("## Today");
    await page.keyboard.press("Enter");
    await page.keyboard.type("* one");
    await page.keyboard.press("Enter");
    await page.keyboard.type("two");
    // An empty item ends the list.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("after");
    await page.keyboard.press("Enter");
    await page.keyboard.type("1. first");
    await page.keyboard.press("Enter");
    await page.keyboard.type("second");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("[ ] milk");
    await page.keyboard.press("Enter");
    await page.keyboard.type("eggs");

    await expect(box.locator("h2")).toHaveText("Today");
    await expect(box.locator("ul").first().locator("li")).toHaveText(["one", "two"]);
    await expect(box.locator("ol li")).toHaveText(["first", "second"]);
    await expect(box.locator('[role="checkbox"]')).toHaveCount(2);
    await expect
      .poll(() => draftText(page))
      .toBe("## Today\n* one\n* two\nafter\n1. first\n2. second\n- [ ] milk\n- [ ] eggs");
  });

  test("the list buttons make bulleted, dashed and numbered lists, and press again to undo", async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByTestId("journal-sheet");
    await sheet.getByRole("button", { name: "Text style" }).click();
    const dashed = sheet.getByRole("button", { name: "Dashed list" });
    await dashed.click();
    await expect(dashed).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.type("a dash");
    await expect(sheet.locator('ul[data-marker="-"] li')).toHaveText(["a dash"]);
    await expect.poll(() => draftText(page)).toBe("- a dash");

    await sheet.getByRole("button", { name: "Bulleted list" }).click();
    await expect(sheet.locator('ul[data-marker="*"] li')).toHaveText(["a dash"]);
    await expect.poll(() => draftText(page)).toBe("* a dash");

    await sheet.getByRole("button", { name: "Numbered list" }).click();
    await expect.poll(() => draftText(page)).toBe("1. a dash");
    await sheet.getByRole("button", { name: "Numbered list" }).click();
    await expect(sheet.getByRole("button", { name: "Numbered list" })).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => draftText(page)).toBe("a dash");

    await sheet.getByRole("button", { name: "Checklist" }).click();
    await expect.poll(() => draftText(page)).toBe("- [ ] a dash");
  });

  test("a saved checklist can be ticked without counting as an edit", async ({ page }) => {
    await seedEntries(page, "Shopping\n- [ ] milk\n- [x] eggs");
    await openJournal(page);
    const entry = page.getByTestId("journal-entry");
    const checks = entry.getByTestId("journal-check");
    await expect(checks).toHaveCount(2);
    await expect(checks.nth(0)).not.toBeChecked();
    await expect(checks.nth(1)).toBeChecked();
    await expect(entry.getByRole("checkbox", { name: "milk" })).toBeVisible();

    await entry.getByText("milk").click();
    await expect(checks.nth(0)).toBeChecked();
    await expect.poll(() => storedText(page)).toBe("Shopping\n- [x] milk\n- [x] eggs");
    await entry.getByRole("checkbox", { name: "eggs" }).press("Space");
    await expect.poll(() => storedText(page)).toBe("Shopping\n- [x] milk\n- [ ] eggs");
    await expect(entry.getByTestId("journal-edited")).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
    await expect(checks.nth(0)).toBeChecked();
    await expect(checks.nth(1)).not.toBeChecked();
  });

  test("editing keeps the formatting, and formatting doesn't count towards the limit", async ({ page }) => {
    await seedEntries(page, `# Title\n**${"b".repeat(990)}**`);
    await openJournal(page);
    const entry = page.getByTestId("journal-entry");
    await entry.getByRole("button", { name: /^Edit entry from/ }).click();
    const box = entry.getByTestId("journal-text");
    await expect(box.locator("h1")).toHaveText("Title");
    await expect(box.locator("strong")).toHaveText("b".repeat(990));
    // The line break counts, as it always has; the # and ** don't.
    await expect(entry.getByTestId("journal-counter")).toContainText("996 / 1,000");
    await page.keyboard.type("zzzzzzzzzz");
    await expect(entry.getByTestId("journal-counter")).toContainText("1,000 / 1,000");
    await entry.getByTestId("journal-update").click();
    await expect.poll(() => storedText(page)).toBe(`# Title\n**${"b".repeat(990)}**zzzz`);
  });

  test("old plain entries look as before, and markup-looking text stays text", async ({ page }) => {
    await seedEntries(
      page,
      "Just a thought, 2 * 3 = 6.\nSecond line.",
      '<img src=x onerror="window.__hacked=1"><script>window.__hacked=1</script> **open',
    );
    await openJournal(page);
    const [plain, html] = [0, 1].map((i) => page.getByTestId("journal-entry-text").nth(i));
    await expect(plain.locator("p")).toHaveText(["Just a thought, 2 * 3 = 6.", "Second line."]);
    await expect(plain.locator("strong, em")).toHaveCount(0);
    await expect(html).toHaveText('<img src=x onerror="window.__hacked=1"><script>window.__hacked=1</script> **open');
    await expect(html.locator("img, script")).toHaveCount(0);
    expect(await page.evaluate(() => (window as { __hacked?: number }).__hacked)).toBeUndefined();
  });

  test("the editor isn't loaded until the sheet opens", async ({ page }) => {
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
    await openSheet(page);
    await expect(page.getByTestId("journal-text")).toBeFocused();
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
