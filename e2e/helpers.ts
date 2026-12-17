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

/**
 * Opens the app as someone with an account, so nothing is held back. It marks
 * the device as holding an account's data, without a real session: enough for
 * every page, and nothing is sent to Supabase. Sign-in itself is covered by
 * account.spec.ts, and having no account by preview.spec.ts.
 */
export async function asMember(page: Page) {
  await page.addInitScript(() => localStorage.setItem("moodlift:owner:v1", JSON.stringify("test-member")));
}

/** A member who has already dealt with today's check-in. */
export async function openAsMember(page: Page) {
  await asMember(page);
  await skipDailyCheckIn(page);
}

/** Skips today's invitation to create an account, for tests that start without one. */
export async function skipWelcome(page: Page) {
  await page.addInitScript(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    localStorage.setItem("moodlift:preview:v1", JSON.stringify({ day, skipped: true, seen: [] }));
  });
}
