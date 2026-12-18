import { localDay, useToday } from "./day";
import { localStore } from "./local-store";
import { LEVELS, MOOD_COOKIE, assessMood, toMood, type Intensity, type Level, type Mood } from "./mood";
import { ownerStore, queueChange, toIso, type SyncedTable } from "./sync-queue";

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
/**
 * Which accounts dealt with the daily prompt (answered or skipped), and on
 * which local day: someone else signing in on this device is still asked.
 * Older versions stored only the day, which counts for anyone ("*").
 */
type Prompted = Record<string, string>;
const ANYONE = "*";
const promptedStore = localStore<Prompted>("moodlift:checkin-prompted:v1", {}, (v) => {
  if (typeof v === "string") return { [ANYONE]: v };
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(Object.entries(v).filter(([, day]) => typeof day === "string"));
});

const promptedFor = (prompted: Prompted, day: string, account: string | null) =>
  prompted[ANYONE] === day || (account !== null && prompted[account] === day);

/** Every check-in, newest first. */
export const useCheckins = checkinsStore.useValue;

/** The check-ins of `day`, oldest first: the path their mood took that day. */
export function dayPath(checkins: Checkin[], day: string) {
  return checkins.filter((c) => c.day === day).reverse();
}

/** The latest check-in made on `day`, if any. */
export function latestOn(checkins: Checkin[], day: string) {
  return checkins.find((c) => c.day === day) ?? null;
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
  const account = ownerStore.read();
  if (!account) return;
  const day = localDay();
  // Earlier days no longer matter, so they're dropped.
  const today = Object.entries(promptedStore.read()).filter(([, d]) => d === day);
  promptedStore.replace({ ...Object.fromEntries(today), [account]: day });
}

/** Today's latest mood, null if there is none, undefined until it can be read. */
export function useTodaysMood(): Mood | null | undefined {
  const today = useToday();
  const checkins = useCheckins();
  return today === null ? undefined : (latestOn(checkins, today)?.mood ?? null);
}

/**
 * Whether the daily check-in should open: not yet dealt with today by the
 * account on this device, and no check-in today. Always false on the server
 * and during hydration.
 */
export function useDailyPromptDue() {
  const today = useToday();
  const prompted = promptedStore.useValue();
  const owner = ownerStore.useValue();
  const checkins = useCheckins();
  if (!today) return false;
  return !promptedFor(prompted, today, owner) && !checkins.some((c) => c.day === today);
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
    const now = new Date();
    writeMoodCookie(latestOn(merged, localDay(now))?.mood ?? null, now);
  },
  clear: () => {
    checkinsStore.write(NO_CHECKINS);
    writeMoodCookie(null, new Date());
  },
};
