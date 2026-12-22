import { expect, test } from "@playwright/test";
import { asMember, openAsMember } from "./helpers";

test("a rough check-in waits and offers support", async ({ page }) => {
  await asMember(page);
  await page.goto("/");
  await page.getByTestId("level-rough").click();
  await page.getByTestId("checkin-continue").click();
  await page.getByTestId("reason-lonely").click();
  await page.getByTestId("checkin-continue").click();
  const done = page.getByTestId("checkin-done");
  await expect(done).toContainText("If it feels like too much, you can talk to someone.");
  // Longer than the usual thanks, which closes itself after 1.4 seconds.
  await page.waitForTimeout(2000);
  await expect(done).toBeVisible();
  await expect(page.getByTestId("checkin-close")).toBeInViewport();
  await done.getByRole("link", { name: "talk to someone" }).click();
  await expect(page).toHaveURL(/\/support$/);
  await expect(page.getByTestId("checkin")).toHaveCount(0);
});

test("Profile links to support, which fits and clears the nav", async ({ page }, info) => {
  await openAsMember(page);
  await page.goto("/profile");
  // The last card on Profile, before the credits.
  const cards = page.getByTestId("profile").locator(":scope > section");
  await expect(cards.last()).toContainText("Need more than a quote?");
  await page.getByRole("link", { name: "Get support" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Get support" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("It isn’t professional help");
  await expect(page.getByRole("link", { name: "Find A Helpline" })).toHaveAttribute("href", "https://findahelpline.com/");
  for (const [name, tel] of [
    ["999", "tel:999"],
    ["Call Befrienders KL on 03-7627 2929", "tel:+60376272929"],
    ["Call Talian HEAL on 15555", "tel:15555"],
    ["Call Talian Kasih on 15999", "tel:15999"],
  ]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", tel);
  }
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowX).toBe(0);
  await page.screenshot({ path: `e2e/screenshots/support-${info.project.name}.png`, animations: "disabled" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const [main, nav] = await Promise.all([
    page.getByRole("main").locator("section").last().boundingBox(),
    page.getByTestId("bottom-nav").boundingBox(),
  ]);
  expect(main!.y + main!.height).toBeLessThanOrEqual(nav!.y);
});

test("the daily keep-awake request reaches the database", async ({ request }, info) => {
  test.skip(info.project.name !== "mobile", "one project is enough");
  const response = await request.get("/api/keep-awake");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
