import type { Page } from "@playwright/test";

/**
 * Marks today's check-in prompt as dealt with, so the daily overlay doesn't
 * cover pages under test. Runs before every page load in that test.
 */
export async function skipDailyCheckIn(page: Page) {
  await page.addInitScript(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    localStorage.setItem("moodlift:checkin-prompted:v1", JSON.stringify(today));
  });
}
