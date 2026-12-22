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

/** Opens an entry from its row; returns the entry's sheet. */
async function openEntry(page: Page, index = 0) {
  await page.getByTestId("journal-entry").nth(index).getByRole("button").click();
  const sheet = page.getByTestId("journal-entry-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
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
    await expect(page.getByTestId("journal-section")).toHaveText(["Today"]);
    // The first line is the row's title, the next its preview.
    await expect(entry).toContainText("A slow walk before work.");
    await expect(entry).toContainText("Tea on the balcony.");
    await expect(entry).toContainText(author);

    const sheet = await openEntry(page);
    await expect(sheet.locator("figure")).toContainText(author);
    // Line breaks are kept: each line is its own paragraph.
    await expect(sheet.getByTestId("journal-entry-text").locator("p")).toHaveText([
      "A slow walk before work.",
      "Tea on the balcony.",
    ]);
    await expect(sheet.locator("h2 time")).toContainText("Today");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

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
    const sheet = await openEntry(page);
    const edit = sheet.getByRole("button", { name: "Edit entry" });

    await edit.click();
    const box = sheet.getByTestId("journal-text");
    await expect(box).toBeFocused();
    await expect(box).toHaveText("Original thought.");
    await box.fill("Changed my mind.");
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(sheet).toContainText("Original thought.");
    await expect(edit).toBeFocused();
    await expect(sheet.getByTestId("journal-edited")).toHaveCount(0);

    await edit.click();
    await box.fill("Changed my mind.");
    await sheet.getByTestId("journal-update").click();
    await expect(sheet).toContainText("Changed my mind.");
    await expect(sheet.getByTestId("journal-edited")).toBeVisible();
    // The row shows the change too.
    await sheet.getByRole("button", { name: "Close" }).click();
    const entry = page.getByTestId("journal-entry");
    await expect(entry).toContainText("Changed my mind.");
    await expect(entry.getByRole("button")).toBeFocused();

    await page.reload();
    await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
    await openEntry(page);
    await expect(sheet).toContainText("Changed my mind.");
    await expect(sheet.getByTestId("journal-edited")).toBeVisible();
  });

  test("closing mid-edit drops the edit, and the entry opens fresh", async ({ page }) => {
    const sheet = await openEntry(page);
    await sheet.getByRole("button", { name: "Edit entry" }).click();
    await sheet.getByTestId("journal-text").fill("Not saved");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await openEntry(page);
    await expect(sheet.getByTestId("journal-text")).toHaveCount(0);
    await expect(sheet.getByTestId("journal-entry-text")).toHaveText("Original thought.");
  });

  test("the limit applies while editing, and an emptied entry can't be saved", async ({ page }) => {
    const sheet = await openEntry(page);
    await sheet.getByRole("button", { name: "Edit entry" }).click();
    const box = sheet.getByTestId("journal-text");

    await box.fill("a".repeat(LIMIT));
    await box.press("End");
    await box.pressSequentially("zz");
    await expect(box).toHaveText("a".repeat(LIMIT));
    await expect(sheet.getByTestId("journal-counter")).toContainText("Limit reached");

    await box.fill("");
    await expect(sheet.getByTestId("journal-update")).toBeDisabled();
  });

  test("delete takes two steps", async ({ page }) => {
    const sheet = await openEntry(page);
    await sheet.getByRole("button", { name: "Delete entry" }).click();
    await sheet.getByRole("button", { name: "Keep" }).click();
    await expect(page.getByTestId("journal-entry")).toHaveCount(1);
    await sheet.getByRole("button", { name: "Delete entry" }).click();
    await sheet.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("journal-entry")).toHaveCount(0);
    await expect(page.getByTestId("journal-empty")).toBeVisible();
    // Focus doesn't fall back to the top of the page.
    await expect(page.getByRole("link", { name: "Go to quotes" })).toBeFocused();
  });

  test("a double click on delete keeps the entry, and the question is spelled out", async ({ page }) => {
    const sheet = await openEntry(page);
    // The second click lands on Keep, which takes the bin's place.
    await sheet.getByRole("button", { name: "Delete entry" }).dblclick();
    await expect(page.getByTestId("journal-entry")).toHaveCount(1);
    await sheet.getByRole("button", { name: "Delete entry" }).click();
    await expect(sheet.getByRole("group", { name: "Delete this entry? You can’t undo this." })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Keep" })).toBeFocused();
  });

  test("entries are legible (WCAG AA)", async ({ page }) => {
    const colours = await Promise.all([
      colour(page, "[data-testid=journal-section]"),
      colour(page, "[data-testid=journal-entry] time"),
      colour(page, "[data-testid=journal-entry] button > span:first-child"),
      colour(page, "[data-testid=journal-entry] button > span:nth-child(2) > span:last-child"),
      colour(page, "[data-testid=journal-entry] button > span:last-child"),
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
    await expect(page.getByTestId("journal-entry")).toContainText("Sunday");
    const text = (await openEntry(page)).getByTestId("journal-entry-text");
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
    // The row counts what's left to do.
    await expect(page.getByTestId("journal-entry")).toContainText("1 to do");
    const entry = await openEntry(page);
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

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("journal-entry")).toContainText("1 to do");
    await page.reload();
    await expect(page.getByTestId("journal-list")).toHaveAttribute("data-hydrated", "true");
    await openEntry(page);
    await expect(checks.nth(0)).toBeChecked();
    await expect(checks.nth(1)).not.toBeChecked();
  });

  test("editing keeps the formatting, and formatting doesn't count towards the limit", async ({ page }) => {
    await seedEntries(page, `# Title\n**${"b".repeat(990)}**`);
    await openJournal(page);
    const entry = await openEntry(page);
    await entry.getByRole("button", { name: "Edit entry" }).click();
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
    const rows = page.getByTestId("journal-entry");
    await expect(rows.nth(0)).toContainText("Just a thought, 2 * 3 = 6.");
    await expect(rows.nth(1)).toContainText('<img src=x onerror="window.__hacked=1">');
    const plain = (await openEntry(page, 0)).getByTestId("journal-entry-text");
    await expect(plain.locator("p")).toHaveText(["Just a thought, 2 * 3 = 6.", "Second line."]);
    await expect(plain.locator("strong, em")).toHaveCount(0);
    await page.keyboard.press("Escape");
    const html = (await openEntry(page, 1)).getByTestId("journal-entry-text");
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

/** Puts entries in written the given number of days ago, each about its own quote. */
async function seedDated(page: Page, entries: { text: string; daysAgo: number; author?: string; quote?: string }[]) {
  await page.evaluate((entries) => {
    const now = new Date();
    const list = entries.map((e, i) => {
      // Noon on that day, so the section never depends on the time the test runs.
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - e.daysAgo, 12, i);
      return {
        id: `dated-${i}`,
        createdAt: at.toISOString(),
        text: e.text,
        quote: { id: String(100 + i), text: e.quote ?? `Quote ${i}`, author: e.author ?? "Someone" },
      };
    });
    localStorage.setItem("moodlift:journal:v3", JSON.stringify(list));
  }, entries);
}

/** Answers the quote mood tags request: quote id → mood slugs. */
async function tagQuotes(page: Page, tags: Record<string, string[]> | "fail") {
  await page.route("**/rest/v1/quote_moods**", (route) =>
    tags === "fail"
      ? route.fulfill({ status: 503, body: "" })
      : route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(
            Object.entries(tags).flatMap(([id, moods]) => moods.map((slug) => ({ quote_id: Number(id), moods: { slug } }))),
          ),
        }),
  );
}

test.describe("Finding entries", () => {
  test.beforeEach(({ page }) => page.goto("/journal"));

  test("entries sit under date sections, newest first, as short rows", async ({ page }) => {
    const lastYear = Math.round((Date.now() - new Date(new Date().getFullYear() - 1, 5, 15).getTime()) / 86_400_000);
    await seedDated(page, [
      { text: "# Morning\nWalked to the river.", daysAgo: 0 },
      { text: "Shopping\n- [ ] milk\n- [ ] bread\n- [x] eggs", daysAgo: 1 },
      { text: "Three days back.", daysAgo: 3 },
      { text: "Two weeks back.", daysAgo: 14 },
      { text: "Last year.", daysAgo: lastYear },
    ]);
    await openJournal(page);
    const sections = page.getByTestId("journal-section");
    await expect(sections).toHaveText(["Today", "Yesterday", "Previous 7 days", "Previous 30 days", `June ${new Date().getFullYear() - 1}`]);
    await expect(page.getByTestId("journal-count")).toHaveText("5 entries");

    const rows = page.getByTestId("journal-entry");
    // Title is the first line whatever its style; the preview is the next.
    await expect(rows.nth(0)).toContainText("Morning");
    await expect(rows.nth(0)).toContainText("Walked to the river.");
    await expect(rows.nth(1)).toContainText("2 to do");
    await expect(rows.nth(1)).toContainText("milk");
    // A one-line entry previews its quote.
    await expect(rows.nth(2)).toContainText("“Quote 2”");
    await expect(rows.nth(1).getByRole("button")).toHaveAccessibleName(/^Shopping, Yesterday, 12:01 pm, 2 to do, milk/);
    // Rows are short: several fit where one card used to.
    const box = await rows.nth(0).boundingBox();
    expect(box!.height).toBeLessThan(100);
  });

  test("an opened entry closes back to its row", async ({ page }) => {
    await seedDated(page, [
      { text: "First", daysAgo: 0 },
      { text: "Second", daysAgo: 0 },
    ]);
    await openJournal(page);
    const row = page.getByTestId("journal-entry").nth(1).getByRole("button");
    await row.click();
    const sheet = page.getByTestId("journal-entry-sheet");
    await expect(sheet.getByTestId("journal-entry-text")).toHaveText("Second");
    // Focus starts on the entry's date, not on a button.
    await expect(sheet.getByRole("heading", { level: 2 })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(row).toBeFocused();
  });

  test("deleting from an entry moves focus to the next row", async ({ page }) => {
    await seedDated(page, [
      { text: "Keep me", daysAgo: 0 },
      { text: "Delete me", daysAgo: 0 },
      { text: "Next one", daysAgo: 1 },
    ]);
    await openJournal(page);
    const sheet = await openEntry(page, 1);
    await sheet.getByRole("button", { name: "Delete entry" }).click();
    await sheet.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("journal-entry")).toHaveCount(2);
    await expect(page.getByTestId("journal-entry").nth(1).getByRole("button")).toBeFocused();
  });

  test("search looks through the text, the quote and its author, ignoring case and accents", async ({ page }) => {
    await seedDated(page, [
      { text: "Coffee at the café", daysAgo: 0, author: "Marcus Aurelius" },
      { text: "A quiet evening", daysAgo: 2, author: "Mary Oliver", quote: "Tell me, what is it you plan to do" },
      { text: "Notes\n- [ ] call the dentist", daysAgo: 9, author: "Seneca" },
    ]);
    await openJournal(page);
    const search = page.getByRole("searchbox", { name: "Search entries" });
    const rows = page.getByTestId("journal-entry");

    await search.fill("CAFE");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Coffee at the café");
    await search.fill("oliver");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("A quiet evening");
    await search.fill("plan to do");
    await expect(rows).toContainText("A quiet evening");
    await search.fill("dentist");
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId("journal-section")).toHaveText(["Previous 30 days"]);

    await search.fill("zebra");
    await expect(rows).toHaveCount(0);
    const none = page.getByTestId("journal-no-match");
    await expect(none).toContainText("No entries match “zebra”.");
    await none.getByRole("button", { name: "Clear" }).click();
    await expect(search).toHaveValue("");
    await expect(rows).toHaveCount(3);
  });

  test("the mood filter keeps entries whose quote helps that mood", async ({ page }) => {
    await tagQuotes(page, { 100: ["anxiety"], 101: ["sadness", "anxiety"], 102: ["burnout"] });
    await seedDated(page, [
      { text: "Racing thoughts", daysAgo: 0 },
      { text: "Heavy day", daysAgo: 1 },
      { text: "Running on empty", daysAgo: 2 },
    ]);
    await openJournal(page);
    const moods = page.getByRole("group", { name: "Filter by mood" });
    // Only moods some entry has; none for overwhelm.
    await expect(moods.getByRole("button")).toHaveText(["All", "Anxious", "Burnt out", "Down"]);
    await expect(moods.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    const rows = page.getByTestId("journal-entry");

    await moods.getByRole("button", { name: "Anxious" }).click();
    await expect(moods.getByRole("button", { name: "Anxious" })).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Racing thoughts");
    await expect(rows.nth(1)).toContainText("Heavy day");

    // Search narrows it further.
    await page.getByRole("searchbox", { name: "Search entries" }).fill("heavy");
    await expect(rows).toHaveCount(1);
    await page.getByRole("searchbox", { name: "Search entries" }).fill("");

    await moods.getByRole("button", { name: "Burnt out" }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Running on empty");
    // Pressing the chosen mood again shows everything.
    await moods.getByRole("button", { name: "Burnt out" }).click();
    await expect(rows).toHaveCount(3);
  });

  test("without mood tags (offline, say) there's no mood filter, and the list still works", async ({ page }) => {
    await tagQuotes(page, "fail");
    await seedDated(page, [{ text: "Still here", daysAgo: 0 }]);
    await openJournal(page);
    await expect(page.getByTestId("journal-entry")).toContainText("Still here");
    await expect(page.getByRole("searchbox", { name: "Search entries" })).toBeVisible();
    await expect(page.getByTestId("journal-moods")).toHaveCount(0);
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
    const sheet = await openEntry(page);
    await shot("journal-entry");
    await sheet.getByRole("button", { name: "Edit entry" }).click();
    await shot("journal-edit");
  });
});
