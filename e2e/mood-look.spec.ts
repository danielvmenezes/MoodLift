import { expect, test } from "@playwright/test";
import { MOODS } from "../src/lib/mood";
import { brightestPixel, contrast } from "./contrast";
import { skipDailyCheckIn } from "./helpers";

const REASON = { anxiety: "racing", burnout: "empty", overwhelm: "plate", sadness: "lonely" } as const;
const rgb = (css: string) => css.match(/[\d.]+/g)!.map(Number);

for (const mood of MOODS) {
  test(`${mood} tints the app and stays legible (WCAG AA)`, async ({ page }, info) => {
    await skipDailyCheckIn(page);
    await page.goto("/profile");
    const update = page.getByTestId("update-mood");
    const before = await update.evaluate((el) => getComputedStyle(el).backgroundColor);
    await update.click();
    await page.getByTestId("level-low").click();
    await page.getByTestId("checkin-continue").click();
    await page.getByTestId(`reason-${REASON[mood]}`).click();
    await page.getByTestId("checkin-continue").click();
    await expect(page.getByTestId("checkin")).toBeHidden();

    await expect(page.locator("html")).toHaveAttribute("data-mood", mood);
    const button = await update.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, ink: s.color };
    });
    expect(button.bg).not.toBe(before);
    expect(contrast(rgb(button.ink), rgb(button.bg))).toBeGreaterThanOrEqual(4.5);

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Quotes" }).click();
    await expect(page.getByTestId("quote-card")).toBeVisible();
    await expect(page.getByTestId("quote-text")).not.toBeEmpty();
    await page.waitForTimeout(3000); // the waves ease to the new colour
    await page.screenshot({ path: `e2e/screenshots/mood-${mood}-${info.project.name}.png` });

    const [quote, credit] = await Promise.all(
      ["quote-text", "quote-credit"].map((id) =>
        page.getByTestId(id).evaluate((el) => getComputedStyle(el).color).then(rgb),
      ),
    );
    const bg = await brightestPixel(page, "quote-card");
    const a = credit[3] ?? 1;
    const creditOnBg = credit.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
    expect(contrast(quote.slice(0, 3), bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(creditOnBg, bg)).toBeGreaterThanOrEqual(4.5);
  });
}
