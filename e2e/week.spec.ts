import { expect, test, type Page } from "@playwright/test";
import { MOODS } from "../src/lib/mood";
import { weekPractices } from "../src/lib/practices";
import { daysLeft, malaysianWeek, weekKey, weekRange, weekStart } from "../src/lib/week";
import { WEEKLY_PICKS } from "../src/lib/weekly-picks";
import quotes from "../data/quotes/quotes.json";
import { brightestPixel, contrast } from "./contrast";
import { openAsMember } from "./helpers";

// A fixed Wednesday morning: Monday and Tuesday are past, Thursday on locked.
const WEDNESDAY = new Date("2026-12-16T09:00:00");
const WEEK = "2026-W51";

const personal = (page: Page) => page.getByTestId("week-personal");

async function openWeek(page: Page) {
  await page.goto("/week");
  await expect(personal(page)).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("week-quote-text")).not.toBeEmpty();
}

test.describe("Week maths", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "pure functions: one project is enough"));

  test("names weeks the ISO way, Monday first", () => {
    expect(weekKey(new Date(2026, 11, 14))).toBe(WEEK); // Monday
    expect(weekKey(new Date(2026, 11, 20, 23, 59))).toBe(WEEK); // Sunday night
    expect(weekKey(new Date(2026, 11, 21))).toBe("2026-W52");
    // 2026 has 53 weeks; New Year's Day 2027 still belongs to its last one.
    expect(weekKey(new Date(2027, 0, 1))).toBe("2026-W53");
    expect(weekKey(new Date(2027, 0, 4))).toBe("2027-W01");
    expect(weekKey(new Date(2025, 11, 29))).toBe("2026-W01");
    expect(weekStart(WEEK)).toEqual(new Date(2026, 11, 14));
    expect(weekStart("2026-W53")).toEqual(new Date(2026, 11, 28));
  });

  test("changes the quote's week at midnight on Monday in Malaysia", () => {
    const at = (time: string) => malaysianWeek(new Date(time));
    expect(at("2026-12-20T23:59:00+08:00")).toEqual({ week: WEEK, secondsLeft: 60 });
    expect(at("2026-12-21T00:00:00+08:00")).toEqual({ week: "2026-W52", secondsLeft: 7 * 24 * 60 * 60 });
    expect(at("2026-12-21T07:59:00+08:00").week).toBe("2026-W52"); // still Sunday in UTC
    expect(at("2027-01-04T00:00:00+08:00").week).toBe("2027-W01");
  });

  test("shows the week's dates and counts down to the next one", () => {
    expect(weekRange(WEEK)).toBe("14–20 Dec");
    expect(weekRange("2026-W53")).toBe("28 Dec – 3 Jan");
    expect(daysLeft(new Date(2026, 11, 14))).toBe(7);
    expect(daysLeft(WEDNESDAY)).toBe(5);
    expect(daysLeft(new Date(2026, 11, 20))).toBe(1);
  });

  test("gives each week a fixed set of practices spread across the moods", () => {
    const week = weekPractices(WEEK);
    expect(week).toHaveLength(7);
    expect(weekPractices(WEEK)).toEqual(week);
    expect(new Set(week.map((p) => p.id)).size).toBe(7);
    expect(new Set(week.map((p) => p.mood))).toEqual(new Set(MOODS));
    for (let i = 1; i < 7; i++) expect(week[i].mood).not.toBe(week[i - 1].mood);
    expect(weekPractices("2026-W52")).not.toEqual(week);
  });
});

test("hand-picked quotes cover 13 weeks in a row, each a different quote in the data set", ({}, info) => {
  test.skip(info.project.name !== "mobile", "pure data: one project is enough");
  const first = weekStart(WEEK);
  const weeks = Array.from({ length: 13 }, (_, i) =>
    weekKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() + i * 7)),
  );
  expect(Object.keys(WEEKLY_PICKS)).toEqual(weeks);
  const slugs = Object.values(WEEKLY_PICKS).map((p) => p.slug);
  expect(new Set(slugs).size).toBe(13);
  const known = new Set(quotes.map((q) => q.slug));
  expect(slugs.filter((slug) => !known.has(slug))).toEqual([]);
});

test.describe("Week page", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: WEDNESDAY });
    await openAsMember(page);
  });

  test("is in the nav, fits sideways and scrolls clear of the nav", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Week" }).click();
    await expect(page).toHaveURL(/\/week$/);
    await expect(nav.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "This week" })).toBeVisible();
    await expect(personal(page)).toHaveAttribute("data-hydrated", "true");

    // The nav's four tabs all fit, each label on one line.
    for (const link of await nav.getByRole("link").all()) {
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThan(44);
    }

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBe(0);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const [last, navBox] = await Promise.all([
      page.getByTestId("recap").boundingBox(),
      page.getByTestId("bottom-nav").boundingBox(),
    ]);
    expect(last!.y + last!.height).toBeLessThanOrEqual(navBox!.y);
  });

  test("shows one quote for the whole week, in quote marks", async ({ page }) => {
    await openWeek(page);
    const text = page.getByTestId("week-quote-text");
    const quote = (await text.textContent())!;
    expect(quote.startsWith("“") && quote.endsWith("”")).toBe(true);
    await expect(page.getByTestId("week-quote-credit")).not.toBeEmpty();
    await expect(page.getByTestId("week-quote")).toContainText("Quote of the week");
    await expect(page.getByTestId("week-countdown")).toHaveText("A new quote in 5 days");

    await page.reload();
    await expect(text).toHaveText(quote);
  });

  test("tells the story behind a hand-picked quote, and nothing otherwise", async ({ page }) => {
    await openWeek(page);
    // The server picks by the real date, not the page's fixed clock.
    const pick = WEEKLY_PICKS[malaysianWeek(new Date()).week];
    const note = page.getByTestId("week-quote-note");
    if (!pick) return expect(note).toHaveCount(0);
    await expect(note).toContainText(pick.note);
    const quote = quotes.find((q) => q.slug === pick.slug)!;
    await expect(page.getByTestId("week-quote-credit")).toContainText(quote.author);
  });

  test("journals about the week's quote", async ({ page }) => {
    await openWeek(page);
    const author = (await page.getByTestId("week-quote-credit").textContent())!.split(",")[0];
    await page.getByTestId("week-journal").click();
    const sheet = page.getByTestId("journal-sheet");
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId("journal-sheet-quote")).toContainText(author);
    await sheet.getByTestId("journal-text").fill("Carrying this one all week.");
    await page.getByTestId("journal-save").click();
    await expect(sheet).toBeHidden();
    const toast = page.getByTestId("journal-saved-toast").filter({ visible: true });
    await expect(toast).toBeVisible();

    await toast.getByRole("link", { name: "View" }).click();
    await expect(page).toHaveURL(/\/journal$/);
    const entry = page.getByTestId("journal-entry").first();
    await expect(entry).toContainText("Carrying this one all week.");
    await expect(entry).toContainText(author);
  });

  test("shares by copying when the device has no share sheet", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });
    await openWeek(page);
    await page.getByTestId("week-share").click();
    await expect(page.getByTestId("copied-toast")).toHaveText("Copied to clipboard");
    const author = (await page.getByTestId("week-quote-credit").textContent())!.split(",")[0];
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`— ${author}`);
    expect(copied.startsWith("“")).toBe(true);
  });

  test("ticks off one small thing a day, and locks the days still to come", async ({ page }) => {
    await openWeek(page);
    const progress = page.getByTestId("practices-progress");
    await expect(progress).toHaveText("0 of 7 this week");
    await expect(page.getByTestId("practice-day-2")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("practice")).toContainText("Today");

    const toggle = page.getByTestId("practice-toggle");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveText("Done");
    await expect(progress).toHaveText("1 of 7 this week");

    // A past day can still be ticked; a later one is locked.
    await page.getByTestId("practice-day-0").click();
    await expect(page.getByTestId("practice")).toContainText("Monday");
    await toggle.click();
    await expect(progress).toHaveText("2 of 7 this week");
    await page.getByTestId("practice-day-4").click();
    await expect(page.getByTestId("practice-locked")).toHaveText("Unlocks on Friday");
    await expect(toggle).toHaveCount(0);

    // Kept on reload; a new week starts fresh.
    await page.reload();
    await expect(personal(page)).toHaveAttribute("data-hydrated", "true");
    await expect(progress).toHaveText("2 of 7 this week");
    await expect(page.getByTestId("practice-day-0")).toHaveAttribute("aria-label", "Monday, done");

    await page.clock.setSystemTime(new Date("2026-12-21T09:00:00"));
    await page.reload();
    await expect(personal(page)).toHaveAttribute("data-hydrated", "true");
    await expect(progress).toHaveText("0 of 7 this week");
    await expect(page.getByTestId("practice-day-0")).toHaveAttribute("aria-pressed", "true");
  });

  test("breathes through a minute of box breathing", async ({ page }) => {
    await openWeek(page);
    const label = page.getByTestId("breathe-label");
    const orb = page.getByTestId("breathe-orb");
    await expect(page.getByTestId("breathe-count")).toHaveText("No sessions yet this week");

    // Hold the clock and jump it, rather than play every frame of the minute:
    // that took longer than the test's time limit on a busy machine.
    await page.clock.pauseAt(new Date(WEDNESDAY.getTime() + 60 * 60_000));
    await page.getByTestId("breathe-start").click();
    await expect(label).toContainText("Breathe in");
    await expect(orb).toHaveAttribute("data-phase", "in");
    await page.clock.fastForward(4_500);
    await expect(label).toContainText("Hold");
    await expect(orb).toHaveAttribute("data-phase", "hold-in");
    await page.clock.fastForward(4_000);
    await expect(label).toContainText("Breathe out");

    // Stop cancels without counting.
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(orb).toHaveAttribute("data-phase", "idle");
    await expect(page.getByTestId("breathe-count")).toHaveText("No sessions yet this week");

    await page.getByTestId("breathe-start").click();
    await expect(orb).toHaveAttribute("data-phase", "in");
    await page.clock.fastForward(65_000);
    await expect(label).toHaveText("Nice. One minute of calm.");
    await expect(page.getByTestId("breathe-count")).toHaveText("1 session this week");
    await expect(page.getByTestId("breathe-start")).toHaveText("Breathe again");
  });

  test("keeps the orb still when motion is reduced", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWeek(page);
    const orb = page.getByTestId("breathe-orb");
    const scale = () => orb.evaluate((el) => getComputedStyle(el).transform);
    const resting = await scale();
    await page.getByTestId("breathe-start").click();
    await expect(page.getByTestId("breathe-label")).toContainText("Breathe in");
    expect(await scale()).toBe(resting);
  });

  test("sums up the week from everything on this device", async ({ page }) => {
    await openWeek(page);
    await expect(page.getByTestId("recap-empty")).toBeVisible();

    await page.evaluate(() => {
      localStorage.setItem(
        "moodlift:checkins:v1",
        JSON.stringify([
          { id: "b", at: "2026-12-16T08:00:00Z", day: "2026-12-16", level: "good", reasons: [], mood: null, intensity: null },
          { id: "a", at: "2026-12-14T08:00:00Z", day: "2026-12-14", level: "low", reasons: ["racing"], mood: "anxiety", intensity: "moderate" },
          { id: "old", at: "2026-12-10T08:00:00Z", day: "2026-12-10", level: "rough", reasons: [], mood: null, intensity: "strong" },
        ]),
      );
      const quote = { id: "1", text: "A quote.", form: "prose", author: "Someone", work: null };
      localStorage.setItem(
        "moodlift:journal:v3",
        JSON.stringify([
          { id: "e1", quote, text: "This week.", createdAt: new Date(2026, 11, 15, 12).toISOString() },
          { id: "e0", quote, text: "Last week.", createdAt: new Date(2026, 11, 9, 12).toISOString() },
        ]),
      );
      localStorage.setItem("moodlift:breathe:v1", JSON.stringify([new Date(2026, 11, 16, 8).toISOString()]));
    });
    await page.reload();
    await expect(personal(page)).toHaveAttribute("data-hydrated", "true");
    await page.getByTestId("practice-toggle").click();

    await expect(page.getByTestId("recap-checkins")).toHaveText("2 days checked in");
    await expect(page.getByTestId("recap-entries")).toHaveText("1 journal entry");
    await expect(page.getByTestId("recap-breaths")).toHaveText("1 minute of breathing");
    await expect(page.getByTestId("recap-practices")).toHaveText("1 small thing done");
    const days = page.getByTestId("recap").getByRole("listitem").filter({ has: page.locator("svg") });
    await expect(days).toHaveCount(2);
    await expect(page.getByTestId("recap").getByText("Monday: Low · Anxious")).toBeAttached();

    await page.getByTestId("recap-entries").click();
    await expect(page).toHaveURL(/\/journal$/);
  });

  test("the quote of the week is legible (WCAG AA) over its card", async ({ page }) => {
    await openWeek(page);
    await page.addStyleTag({ content: "[data-testid=bottom-nav], nextjs-portal { display: none !important; }" });
    const bg = await brightestPixel(page, "week-quote");
    for (const [id, min] of [
      ["week-quote-text", 4.5],
      ["week-quote-credit", 4.5],
      ["week-quote-note", 4.5],
    ] as const) {
      // Automatic picks have no note.
      if (id === "week-quote-note" && !WEEKLY_PICKS[malaysianWeek(new Date()).week]) continue;
      const color = await page
        .getByTestId(id)
        .evaluate((el) => getComputedStyle(el.querySelector("p") ?? el).color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number));
      expect(contrast(color, bg), id).toBeGreaterThanOrEqual(min);
    }
  });

  test("screenshot", async ({ page }, info) => {
    test.skip(!["mobile-small", "mobile", "iphone-safari", "desktop"].includes(info.project.name));
    await openWeek(page);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `e2e/screenshots/week-${info.project.name}.png`, fullPage: true, animations: "disabled" });
  });
});
