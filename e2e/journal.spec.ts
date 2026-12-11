import { expect, test, type Page } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";

const LIMIT = 1000;

async function openJournal(page: Page) {
  await page.goto("/journal");
  await expect(page.getByRole("heading", { level: 1, name: "Journal" })).toBeVisible();
  // Typing before hydration would be wiped by React, so wait for it.
  await expect(page.getByTestId("journal-composer")).toHaveAttribute("data-hydrated", "true");
}

async function waitForQuote(page: Page) {
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(page.getByTestId("quote-text")).not.toBeEmpty();
  await expect(page.getByTestId("next-quote-button")).toBeEnabled();
}

test.describe("Journal page", () => {
  test("the nav's Journal tab opens the journal and becomes current", async ({ page }) => {
    await page.goto("/");
    await waitForQuote(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Journal" }).click();
    await expect(page).toHaveURL(/\/journal$/);
    await expect(nav.getByRole("link", { name: "Journal" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Quotes" })).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("journal-pinned-quote")).toHaveCount(0);
    await expect(page).toHaveTitle("Journal · MoodLift");
  });

  test("the quote page's Journal pill pins the quote being read", async ({ page }) => {
    await page.goto("/");
    await waitForQuote(page);
    // Move on once so the pinned quote isn't just the first one loaded.
    const text = page.getByTestId("quote-text");
    const first = (await text.textContent())!;
    await page.getByTestId("next-quote-button").click();
    await expect(text).not.toHaveText(first);
    const author = (await page.locator('[data-testid="quote-credit"] span').first().textContent())!;
    const words = (await text.textContent())!.replace(/[“”]/g, "").split(/\s+/).slice(0, 4).join(" ");

    await page.getByTestId("journal-button").click();
    await expect(page).toHaveURL(/\/journal$/);
    const pinned = page.getByTestId("journal-pinned-quote");
    await expect(pinned).toContainText(author);
    await expect(pinned.locator("blockquote")).toContainText(words);

    await pinned.getByRole("button", { name: "Remove quote from this entry" }).click();
    await expect(pinned).toHaveCount(0);
  });

  test("going back to Quotes keeps the same quote", async ({ page }) => {
    await page.goto("/");
    await waitForQuote(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    const text = page.getByTestId("quote-text");
    const before = (await text.textContent())!;
    await nav.getByRole("link", { name: "Journal" }).click();
    await expect(page).toHaveURL(/\/journal$/);
    await nav.getByRole("link", { name: "Quotes" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(text).toHaveText(before);
  });

  test("the character limit is shared by both prompts", async ({ page }) => {
    await openJournal(page);
    const mind = page.getByTestId("journal-mind");
    const helped = page.getByTestId("journal-helped");
    const counter = page.getByTestId("journal-counter");

    await expect(counter).toContainText(`0 / 1,000`);
    await mind.fill("a".repeat(600));
    await helped.fill("b".repeat(300));
    await expect(counter).toContainText("900 / 1,000");
    await expect(counter).toHaveAttribute("data-level", "warn");

    // Typing past the limit stops exactly at it…
    await helped.pressSequentially("c".repeat(150));
    await expect(helped).toHaveValue("b".repeat(300) + "c".repeat(100));
    await expect(counter).toContainText("Limit reached");
    await expect(counter).toHaveAttribute("data-level", "full");
    // …and the other field takes nothing more either.
    await mind.press("End");
    await mind.pressSequentially("zz");
    await expect(mind).toHaveValue("a".repeat(600));

    // Freeing room in one field gives it to the other.
    await mind.fill("a".repeat(500));
    await helped.press("End");
    await helped.pressSequentially("d".repeat(120));
    await expect(helped).toHaveValue("b".repeat(300) + "c".repeat(100) + "d".repeat(100));
    const total = (await mind.inputValue()).length + (await helped.inputValue()).length;
    expect(total).toBe(LIMIT);
  });

  test("saving needs some text, keeps the entry across reloads, and deletes in two steps", async ({ page }) => {
    await openJournal(page);
    const save = page.getByTestId("journal-save");
    await expect(page.getByTestId("journal-empty")).toBeVisible();

    await page.getByTestId("journal-mind").fill("   ");
    await expect(save).toBeDisabled();
    await page.getByTestId("journal-mind").fill("A slow walk before work.");
    await page.getByTestId("journal-helped").fill("Tea on the balcony.");
    await expect(save).toBeEnabled();
    await save.click();

    const entry = page.getByTestId("journal-entry");
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText("A slow walk before work.");
    await expect(entry).toContainText("Tea on the balcony.");
    await expect(entry.locator("time")).toContainText("Today");
    // The composer is cleared for the next entry.
    await expect(page.getByTestId("journal-mind")).toHaveValue("");
    await expect(page.getByTestId("journal-counter")).toContainText("0 / 1,000");

    // A half-written draft survives a reload too.
    await page.getByTestId("journal-mind").fill("Half a thought");
    await page.reload();
    await expect(entry).toHaveCount(1);
    await expect(page.getByTestId("journal-mind")).toHaveValue("Half a thought");

    await entry.getByRole("button", { name: /^Delete entry from/ }).click();
    await entry.getByRole("button", { name: "Keep" }).click();
    await expect(entry).toHaveCount(1);
    await entry.getByRole("button", { name: /^Delete entry from/ }).click();
    await entry.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(entry).toHaveCount(0);
    await expect(page.getByTestId("journal-empty")).toBeVisible();
  });

  test("fits the screen sideways and scrolls clear of the nav", async ({ page }) => {
    await openJournal(page);
    // A long entry so the page has to scroll.
    await page.getByTestId("journal-mind").fill("A long thought. ".repeat(40));
    await page.getByTestId("journal-save").click();
    await page.getByTestId("journal-mind").fill("W".repeat(400)); // no spaces: must still wrap
    await page.getByTestId("journal-save").click();
    await expect(page.getByTestId("journal-entry")).toHaveCount(2);

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBe(0);

    // Scrolled to the bottom, the last entry ends above the floating nav.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const [last, nav] = await Promise.all([
      page.getByTestId("journal-entry").last().boundingBox(),
      page.getByTestId("bottom-nav").boundingBox(),
    ]);
    expect(last!.y + last!.height).toBeLessThanOrEqual(nav!.y);
  });

  test("text stays legible on the composer (WCAG AA)", async ({ page }) => {
    await openJournal(page);
    await page.getByTestId("journal-mind").fill("x".repeat(950));
    await expect(page.getByTestId("journal-counter")).toHaveAttribute("data-level", "warn");
    const colours = await page.evaluate(() =>
      ["[data-testid=journal-composer] label span", "[data-testid=journal-counter]"].map((sel) =>
        getComputedStyle(document.querySelector(sel)!).color.match(/[\d.]+/g)!.map(Number),
      ),
    );
    // The floating nav and the dev-only Next.js badge can overlap the tall
    // composer; neither is part of it.
    await page.addStyleTag({
      content: "[data-testid=bottom-nav], nextjs-portal { visibility: hidden !important; }",
    });
    const bg = await brightestPixel(page, "journal-composer");
    for (const rgba of colours) {
      const a = rgba[3] ?? 1;
      const onBg = rgba.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      expect(contrast(onBg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("screenshot", async ({ page }, testInfo) => {
    await page.goto("/");
    await waitForQuote(page);
    await page.getByTestId("journal-button").click();
    await expect(page.getByTestId("journal-pinned-quote")).toBeVisible();
    await page.getByTestId("journal-mind").fill("Too many tabs open, in my browser and my head.");
    await page.getByTestId("journal-helped").fill("Ten minutes outside without my phone.");
    await page.getByTestId("journal-save").click();
    await page.getByTestId("journal-mind").fill("Tomorrow: one thing at a time.");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `e2e/screenshots/journal-${testInfo.project.name}.png`,
      animations: "disabled",
    });
  });
});
