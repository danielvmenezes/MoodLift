import { useSyncExternalStore } from "react";
import { localStore } from "./local-store";
import { LEVELS, MOOD_COOKIE, assessMood, toMood, type Intensity, type Level, type Mood } from "./mood";
import { queueChange, toIso, type SyncedTable } from "./sync-queue";

/**
 * Mood check-ins. Like the journal, they're kept in this browser and copied
 * to the account of whoever is signed in.
 */

export type Checkin = {
  id: string;
  /** ISO timestamp. */
  at: string;
  /** Local calendar day, "YYYY-MM-DD". */
  day: string;
  level: Level;
  reasons: string[];
  mood: Mood | null;
  intensity: Intensity | null;
};

const KEEP_DAYS = 60;
const NO_CHECKINS: Checkin[] = [];

/** The local calendar day of `date`, "YYYY-MM-DD". */
export function localDay(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseCheckins(v: unknown): Checkin[] {
  if (!Array.isArray(v)) return NO_CHECKINS;
  return v.flatMap((c) => {
    if (!c || typeof c !== "object") return [];
    const r = c as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.at !== "string" || typeof r.day !== "string") return [];
    if (!LEVELS.includes(r.level as Level)) return [];
    const reasons = Array.isArray(r.reasons) ? r.reasons.filter((x): x is string => typeof x === "string") : [];
    const mood = toMood(r.mood);
    const intensity = ["mild", "moderate", "strong"].includes(r.intensity as string)
      ? (r.intensity as Intensity)
      : null;
    return [{ id: r.id, at: r.at, day: r.day, level: r.level as Level, reasons, mood, intensity }];
  });
}

const checkinsStore = localStore("moodlift:checkins:v1", NO_CHECKINS, parseCheckins);
/** The local day the daily prompt was last shown (and answered or skipped). */
const promptedStore = localStore<string | null>("moodlift:checkin-prompted:v1", null, (v) =>
  typeof v === "string" ? v : null,
);

/** Every check-in, newest first. */
export const useCheckins = checkinsStore.useValue;

// These only read the clock when there are check-ins, which is never the
// case on the server (the store's server snapshot is empty).

/** Today's check-ins, oldest first: the path their mood took today. */
export function todaysPath(checkins: Checkin[]) {
  if (checkins.length === 0) return NO_CHECKINS;
  const today = localDay();
  return checkins.filter((c) => c.day === today).reverse();
}

/** The latest check-in made today, if any. */
export function latestToday(checkins: Checkin[]) {
  if (checkins.length === 0) return null;
  const today = localDay();
  return checkins.find((c) => c.day === today) ?? null;
}

/** The last `n` days, oldest first, each with that day's latest check-in. */
export function lastNDays(checkins: Checkin[], n: number, now = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i));
    const day = localDay(date);
    return { day, date, checkin: checkins.find((c) => c.day === day) ?? null };
  });
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Shares today's mood with the server until local midnight (none clears it). */
function writeMoodCookie(mood: Mood | null, now: Date) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const expires = mood ? midnight : new Date(0);
  document.cookie = `${MOOD_COOKIE}=${mood ?? ""}; path=/; expires=${expires.toUTCString()}; samesite=lax`;
}

const oldestKept = (now: Date) =>
  localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS));

/** Records a check-in, assessing its mood from the answers. */
export function addCheckin(level: Level, reasons: string[]): Checkin {
  const now = new Date();
  const checkin: Checkin = {
    id: newId(),
    at: now.toISOString(),
    day: localDay(now),
    level,
    reasons,
    ...assessMood(level, reasons),
  };
  checkinsStore.write([checkin, ...checkinsStore.read().filter((c) => c.day > oldestKept(now))]);
  queueChange("checkins", checkin.id);
  writeMoodCookie(checkin.mood, now);
  markPrompted();
  return checkin;
}

/** The daily prompt has been dealt with today (answered or skipped). */
export function markPrompted() {
  promptedStore.write(localDay());
}

const noSubscribe = () => () => {};

const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);

/** Today's latest mood, null if there is none, undefined until it can be read. */
export function useTodaysMood(): Mood | null | undefined {
  const hydrated = useHydrated();
  const checkins = useCheckins();
  return hydrated ? (latestToday(checkins)?.mood ?? null) : undefined;
}

/**
 * Whether the daily check-in should open: not yet shown today and no
 * check-in today. Always false on the server and during hydration.
 */
export function useDailyPromptDue() {
  const hydrated = useHydrated();
  const prompted = promptedStore.useValue();
  const checkins = useCheckins();
  if (!hydrated) return false;
  const today = localDay();
  return prompted !== today && !checkins.some((c) => c.day === today);
}

export const checkinsSync: SyncedTable = {
  name: "checkins",
  columns: "id, at, day, level, reasons, mood, intensity",
  keyColumns: ["id"],
  since: () => ({ column: "day", value: oldestKept(new Date()) }),
  keys: () => checkinsStore.read().map((c) => c.id),
  toRow: (key) => {
    const checkin = checkinsStore.read().find((c) => c.id === key);
    return checkin ? { ...checkin } : null;
  },
  match: (key) => ({ id: key }),
  receive: (rows, pending) => {
    const saved = parseCheckins(rows.map((r) => ({ ...r, at: toIso(r.at) })));
    const merged = [
      ...saved.filter((c) => !pending.has(c.id)),
      ...checkinsStore.read().filter((c) => pending.has(c.id)),
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    checkinsStore.replace(merged);
    writeMoodCookie(latestToday(merged)?.mood ?? null, new Date());
  },
  clear: () => {
    checkinsStore.write(NO_CHECKINS);
    writeMoodCookie(null, new Date());
    // Signing out shouldn't make the daily check-in pop up again.
    markPrompted();
  },
};
