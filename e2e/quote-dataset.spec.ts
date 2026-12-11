import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { quoted } from "../src/lib/quote-marks";
import { skipDailyCheckIn } from "./helpers";

type Row = { slug: string; text: string; form: "prose" | "verse" };

const quotes: Row[] = JSON.parse(
  readFileSync(join(process.cwd(), "data", "quotes", "quotes.json"), "utf8"),
);

// Every quote in the data set must fit the smallest card (320px-wide phone)
// at the 12px floor. Renders each into the live card the way QuoteView does:
// one style for every quote, wrapped in quote marks.
test("every quote in the data set fits the smallest card at 12px", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile-small", "smallest viewport only");
  test.setTimeout(120_000);
  await skipDailyCheckIn(page);
  await page.goto("/");
  const text = page.getByTestId("quote-text");
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(text).not.toBeEmpty();
  await page.evaluate(() => document.fonts.ready);

  const tooLong = await text.evaluate((quote: HTMLElement, rows: Row[]) => {
    const area = quote.parentElement!;
    const failures: string[] = [];
    for (const row of rows) {
      quote.textContent = row.text;
      quote.style.fontSize = "12px";
      if (quote.offsetHeight > area.clientHeight + 1) failures.push(row.slug);
    }
    return failures;
  }, quotes.map((row) => ({ ...row, text: quoted(row.text, row.form) })));

  expect(tooLong, `quotes too long for the card: ${tooLong.join(", ")}`).toEqual([]);
});
