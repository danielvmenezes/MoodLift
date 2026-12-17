import { expect, test } from "@playwright/test";
import { brightestPixel, contrast } from "./contrast";
import { skipDailyCheckIn } from "./helpers";
import quotes from "../data/quotes/quotes.json";

test.beforeEach(({ page }) => skipDailyCheckIn(page));

test("Profile links to the credits, and back", async ({ page }) => {
  await page.goto("/profile");
  await page.getByRole("link", { name: "Credits and quote sources" }).click();
  await expect(page).toHaveURL(/\/credits$/);
  await expect(page).toHaveTitle("Credits · MoodLift");
  await expect(page.getByRole("heading", { level: 1, name: "Credits" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
});

test("names the licence and every author, with each source linked", async ({ page }) => {
  await page.goto("/credits");
  await expect(page.locator('a[rel="license"]')).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  const list = page.getByTestId("credits-authors");
  await expect(list.locator("li")).toHaveCount(new Set(quotes.map((q) => q.author)).size);
  const hrefs = await list.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  expect(new Set(hrefs)).toEqual(new Set(quotes.map((q) => q.source_url)));
});

test("fits sideways, scrolls clear of the nav and is legible (WCAG AA)", async ({ page }, info) => {
  await page.goto("/credits");
  await page.evaluate(() => document.fonts.ready);
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowX).toBe(0);
  await page.screenshot({ path: `e2e/screenshots/credits-${info.project.name}.png`, animations: "disabled" });

  // Closed letters keep the page short; open the last to check its links.
  const z = page.getByTestId("credits-authors").locator("details").last();
  await expect(z.locator("a").first()).toBeHidden();
  await z.locator("summary").click();
  await expect(z.locator("a").first()).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = page.getByTestId("credits-authors");
  const [card, nav] = await Promise.all([last.boundingBox(), page.getByTestId("bottom-nav").boundingBox()]);
  expect(card!.y + card!.height).toBeLessThanOrEqual(nav!.y);
  await page.screenshot({ path: `e2e/screenshots/credits-end-${info.project.name}.png`, animations: "disabled" });

  // The floating nav (and dev badge) would be caught in a screenshot this tall.
  await page.addStyleTag({ content: "[data-testid=bottom-nav], nextjs-portal { visibility: hidden !important; }" });
  const link = await last.locator("a").last().evaluate((el) => getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number));
  expect(contrast(link.slice(0, 3), await brightestPixel(page, "credits-authors"))).toBeGreaterThanOrEqual(4.5);
});
