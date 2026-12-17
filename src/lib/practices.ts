import { localStore } from "./local-store";
import { MOODS, type Mood } from "./mood";
import { queueChange, type SyncedTable } from "./sync-queue";
import { hash, weekKey } from "./week";

/**
 * One small thing to try each day of the week. Plain, everyday suggestions,
 * each aimed at one of the four moods. Ticks are kept in this browser and
 * copied to the account of whoever is signed in.
 */

export type Practice = { id: string; mood: Mood; text: string };

const LIST: Record<Mood, string[]> = {
  anxiety: [
    "Name five things you can see, four you can hear and three you can touch.",
    "Breathe out for longer than you breathe in, ten times.",
    "Write the worry down, then one thing you could do about it.",
    "Take a ten-minute walk without your phone.",
    "Put both feet flat on the floor and notice them for a minute.",
    "Skip caffeine after midday.",
    "Spend five minutes outside, just looking at the sky.",
  ],
  burnout: [
    "Write down one thing you finished today, however small.",
    "Take a proper lunch break, away from any screen.",
    "Go to bed thirty minutes earlier tonight.",
    "Say no to one thing you don’t have to do.",
    "Do something just for fun, with no goal attached.",
    "Stop working at a set time today, and keep to it.",
    "Drink a full glass of water before your next coffee.",
  ],
  overwhelm: [
    "Put your phone in another room for an hour.",
    "Write every task on paper, then circle just three.",
    "Do the smallest task on your list first.",
    "Clear one surface: a desk, a shelf or a bag.",
    "Set a timer for twenty-five minutes and work on only one thing.",
    "Close every tab you don’t need right now.",
    "Ask someone for help with one thing.",
  ],
  sadness: [
    "Message someone you miss.",
    "Get ten minutes of daylight.",
    "Play a song you loved when you were younger.",
    "Write down three things that went okay today.",
    "Cook or eat something you really like.",
    "Do one small kind thing for someone else.",
    "Tidy one small corner, then sit in it for a moment.",
  ],
};

export const PRACTICES: Practice[] = MOODS.flatMap((mood) =>
  LIST[mood].map((text, i) => ({ id: `${mood}-${i + 1}`, mood, text })),
);

/** A small seeded random generator (mulberry32). */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Week `week`'s seven practices, Monday first: the same all week, and spread
 * across the moods (two each for three of them, one for the fourth) so no
 * mood takes over and the same mood never comes two days running.
 */
export function weekPractices(week: string): Practice[] {
  const random = seeded(hash(week));
  const moods = shuffle([...MOODS], random);
  const pools = Object.fromEntries(MOODS.map((m) => [m, shuffle(LIST[m], random)])) as Record<Mood, string[]>;
  return Array.from({ length: 7 }, (_, day) => {
    const mood = moods[day % 4];
    const text = pools[mood][Math.floor(day / 4)];
    return { id: `${mood}-${LIST[mood].indexOf(text) + 1}`, mood, text };
  });
}

// ---------- Ticks: { "2026-W51": [0, 2] } (day indexes, Monday = 0) ----------

type Ticks = Record<string, number[]>;
const KEEP_WEEKS = 8;
const NO_TICKS: Ticks = {};

function parseTicks(v: unknown): Ticks {
  if (!v || typeof v !== "object" || Array.isArray(v)) return NO_TICKS;
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).flatMap(([week, days]) =>
      /^\d{4}-W\d{2}$/.test(week) && Array.isArray(days)
        ? [[week, days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d < 7)]]
        : [],
    ),
  );
}

const ticksStore = localStore("moodlift:practices:v1", NO_TICKS, parseTicks);
const NONE: number[] = [];

const tickKey = (week: string, day: number) => `${week}:${day}`;
const splitKey = (key: string) => ({ week: key.split(":")[0], day: Number(key.split(":")[1]) });

/** The days of week `week` whose practice is done. */
export function usePracticeTicks(week: string): number[] {
  return ticksStore.useValue()[week] ?? NONE;
}

export function togglePractice(week: string, day: number) {
  const all = ticksStore.read();
  const days = all[week] ?? [];
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
  // Week keys sort by date, so the newest weeks are the last ones.
  const kept = Object.keys({ ...all, [week]: next }).sort().slice(-KEEP_WEEKS);
  ticksStore.write(Object.fromEntries(kept.map((w) => [w, w === week ? next : all[w]])));
  queueChange("practice_ticks", tickKey(week, day));
}

export const practicesSync: SyncedTable = {
  name: "practice_ticks",
  columns: "week, day",
  keyColumns: ["week", "day"],
  since: () => ({ column: "week", value: weekKey(new Date(Date.now() - KEEP_WEEKS * 7 * 24 * 60 * 60 * 1000)) }),
  keys: () => Object.entries(ticksStore.read()).flatMap(([week, days]) => days.map((day) => tickKey(week, day))),
  toRow: (key) => {
    const { week, day } = splitKey(key);
    return ticksStore.read()[week]?.includes(day) ? { week, day } : null;
  },
  match: splitKey,
  receive: (rows, pending) => {
    const saved = rows.map((r) => tickKey(String(r.week), Number(r.day))).filter((key) => !pending.has(key));
    const local = practicesSync.keys().filter((key) => pending.has(key));
    const ticks: Ticks = {};
    for (const { week, day } of [...saved, ...local].sort().map(splitKey)) (ticks[week] ??= []).push(day);
    ticksStore.replace(ticks);
  },
  clear: () => ticksStore.write(NO_TICKS),
};
