/**
 * Weeks run Monday to Sunday and are named by ISO week, e.g. "2026-W51".
 * Pure date maths in local time, shared by the server and the browser.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** 0 = Monday … 6 = Sunday. */
export const dayIndex = (date: Date) => (date.getDay() + 6) % 7;

const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** Midnight on the Monday of `date`'s week. */
export const mondayOf = (date: Date) => addDays(date, -dayIndex(date));

/** The ISO week `date` falls in, "YYYY-Www". */
export function weekKey(date: Date): string {
  // The ISO year is the one the week's Thursday falls in.
  const thursday = addDays(date, 3 - dayIndex(date));
  const year = thursday.getFullYear();
  const firstMonday = mondayOf(new Date(year, 0, 4));
  // Round, not floor: a daylight-saving change makes a week 1h short or long.
  const week = 1 + Math.round((mondayOf(thursday).getTime() - firstMonday.getTime()) / (7 * DAY_MS));
  return `${year}-W${String(week).padStart(2, "0")}`;
}

// Malaysia is UTC+8 all year, with no daylight saving.
const MALAYSIA_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * The week it is in Malaysia, and the seconds until its next one starts. The
 * quote of the week turns over on this, whatever time zone the server runs in.
 */
export function malaysianWeek(now: Date): { week: string; secondsLeft: number } {
  const wall = new Date(now.getTime() + MALAYSIA_OFFSET_MS);
  const week = weekKey(new Date(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()));
  // 1 January 1970 was a Thursday, so Mondays fall three days before each whole week.
  const intoWeek = (wall.getTime() + 3 * DAY_MS) % (7 * DAY_MS);
  return { week, secondsLeft: Math.ceil((7 * DAY_MS - intoWeek) / 1000) };
}

/** Midnight on the Monday that starts week `key`. */
export function weekStart(key: string): Date {
  const [, y, w] = /^(\d{4})-W(\d{2})$/.exec(key) ?? [];
  return addDays(mondayOf(new Date(Number(y), 0, 4)), (Number(w) - 1) * 7);
}

/** The seven days of week `key`, Monday first. */
export const weekDays = (key: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(key), i));

/** Whole days left until next Monday, counting today: 1 on a Sunday, 7 on a Monday. */
export const daysLeft = (date: Date) => 7 - dayIndex(date);

/** "14–20 Dec", or "28 Dec – 3 Jan" across a month. */
export function weekRange(key: string): string {
  const start = weekStart(key);
  const end = addDays(start, 6);
  const month = (d: Date) => d.toLocaleString("en-GB", { month: "short" });
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${month(end)}`
    : `${start.getDate()} ${month(start)} – ${end.getDate()} ${month(end)}`;
}

/** A small stable hash (FNV-1a), so a week always picks the same things. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
