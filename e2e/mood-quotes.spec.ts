import { expect, test, type Page, type Request } from "@playwright/test";
import { asMember, openAsMember } from "./helpers";

const isMoodFetch = (r: Request) => r.method() === "POST" && r.url().endsWith("/rpc/random_quotes_for_mood");
const plain = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");

async function answer(page: Page, level: string, reason: string) {
  await page.getByTestId(`level-${level}`).click();
  await page.getByTestId("checkin-continue").click();
  await page.getByTestId(`reason-${reason}`).click();
  await page.getByTestId("checkin-continue").click();
}

test("a check-in switches the quotes to ones that help that mood", async ({ page, context }) => {
  await asMember(page);
  await page.goto("/");
  await expect(page.getByTestId("checkin")).toBeVisible();
  const response = page.waitForResponse((r) => isMoodFetch(r.request()));
  await answer(page, "low", "racing");

  const fetched = await response;
  expect(fetched.request().postDataJSON().mood).toBe("anxiety");
  const rows: { text: string }[] = await fetched.json();
  expect(rows.length).toBe(20);
  await expect(page.getByTestId("checkin")).toBeHidden();

  // The quote behind the check-in was swapped, and so was everything queued.
  const text = page.getByTestId("quote-text");
  const next = page.getByTestId("next-quote-button");
  await expect(page.getByTestId("undo-button")).toBeDisabled();
  for (const row of rows.slice(0, 5)) {
    await expect.poll(async () => plain((await text.textContent())!)).toBe(plain(row.text));
    await next.click();
  }

  // On reload the server already picked for the mood, so nothing is swapped.
  expect((await context.cookies()).find((c) => c.name === "moodlift-mood")?.value).toBe("anxiety");
  let refetched = false;
  page.on("request", (r) => {
    if (isMoodFetch(r)) refetched = true;
  });
  await page.reload();
  await expect(page.getByTestId("quote-card")).toBeVisible();
  await expect(page.getByTestId("mood-chip")).toContainText("Anxious");
  const first = await text.textContent();
  await page.waitForTimeout(1000);
  await expect(text).toHaveText(first!);
  expect(refetched).toBe(false);
});

test("feeling better goes back to any quote and clears the cookie", async ({ page, context }) => {
  await openAsMember(page);
  await page.goto("/profile");
  await page.getByTestId("update-mood").click();
  await answer(page, "low", "empty");
  await expect(page.getByTestId("checkin")).toBeHidden();
  expect((await context.cookies()).find((c) => c.name === "moodlift-mood")?.value).toBe("burnout");

  await page.getByTestId("update-mood").click();
  await answer(page, "good", "people");
  await expect(page.getByTestId("checkin")).toBeHidden();
  expect((await context.cookies()).some((c) => c.name === "moodlift-mood")).toBe(false);
});
