/**
 * The daily check-in's answers and how they become a mood. Pure data and
 * functions, so the scoring can be tested on its own.
 *
 * Mood slugs match `public.moods.slug` in Supabase, so quotes are
 * filtered by the assessed mood with a straight lookup.
 */

export const MOODS = ["anxiety", "burnout", "overwhelm", "sadness"] as const;
export type Mood = (typeof MOODS)[number];

/** Today's mood for the server, so the first quote it renders already fits. */
export const MOOD_COOKIE = "moodlift-mood";

export const toMood = (value: unknown): Mood | null =>
  MOODS.includes(value as Mood) ? (value as Mood) : null;

export const MOOD_NAMES: Record<Mood, string> = {
  anxiety: "Anxious",
  burnout: "Burnt out",
  overwhelm: "Overwhelmed",
  sadness: "Down",
};

/** Screen 1: how they feel overall, best first. */
export const LEVELS = ["great", "good", "okay", "low", "rough"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_NAMES: Record<Level, string> = {
  great: "Great",
  good: "Good",
  okay: "Okay",
  low: "Low",
  rough: "Rough",
};

/** Great and Good get "What's helping?"; the rest get "What's weighing on you?". */
export const isPositive = (level: Level) => level === "great" || level === "good";

export type Intensity = "mild" | "moderate" | "strong";

const INTENSITY: Record<Exclude<Level, "great" | "good">, Intensity> = {
  okay: "mild",
  low: "moderate",
  rough: "strong",
};

export type Reason = {
  id: string;
  label: string;
  /** How much picking this reason points to each mood. */
  weights: Partial<Record<Mood, number>>;
  /** Picking it clears every other pick (and vice versa). */
  exclusive?: boolean;
};

/** Screen 2 for Okay, Low and Rough. */
export const HARD_REASONS: Reason[] = [
  { id: "racing", label: "My mind won’t stop racing", weights: { anxiety: 3 } },
  { id: "worried", label: "Worried about what’s coming", weights: { anxiety: 2, overwhelm: 1 } },
  { id: "empty", label: "Running on empty", weights: { burnout: 3 } },
  { id: "plate", label: "Too much on my plate", weights: { overwhelm: 3 } },
  { id: "lonely", label: "Feeling down or lonely", weights: { sadness: 3 } },
  { id: "wrong", label: "Something went wrong", weights: { sadness: 2, anxiety: 1 } },
  { id: "unsure", label: "Not sure", weights: {}, exclusive: true },
];

/** Screen 2 for Great and Good. These never assign a mood. */
export const GOOD_REASONS: Reason[] = [
  { id: "slept", label: "Slept well", weights: {} },
  { id: "people", label: "Time with people", weights: {} },
  { id: "done", label: "Got things done", weights: {} },
  { id: "moved", label: "Moved my body", weights: {} },
  { id: "good-news", label: "Something good happened", weights: {} },
  { id: "good-day", label: "Just a good day", weights: {} },
];

export const MAX_REASONS = 2;

export const reasonsFor = (level: Level) => (isPositive(level) ? GOOD_REASONS : HARD_REASONS);

/**
 * Adds `id` to the picks. A third pick replaces the oldest; an exclusive
 * reason ("Not sure") can't be combined with anything else.
 */
export function toggleReason(picked: string[], id: string, level: Level): string[] {
  if (picked.includes(id)) return picked.filter((p) => p !== id);
  const options = reasonsFor(level);
  const reason = options.find((r) => r.id === id);
  if (!reason) return picked;
  if (reason.exclusive) return [id];
  const rest = picked.filter((p) => !options.find((r) => r.id === p)?.exclusive);
  return [...rest, id].slice(-MAX_REASONS);
}

export type Assessment = { mood: Mood | null; intensity: Intensity | null };

/**
 * Turns the answers into a mood:
 * - Great / Good: no mood (they're doing well).
 * - Otherwise each picked reason adds its weights; the highest total wins.
 *   A tie goes to the mood the first-picked reason weights most. If nothing
 *   scores ("Not sure"), there's no mood, just the level.
 * - Intensity comes from the level: Okay mild, Low moderate, Rough strong.
 */
export function assessMood(level: Level, reasonIds: string[]): Assessment {
  if (isPositive(level)) return { mood: null, intensity: null };
  const intensity = INTENSITY[level as keyof typeof INTENSITY];
  const picked = reasonIds.flatMap((id) => HARD_REASONS.find((r) => r.id === id) ?? []);

  const totals = new Map<Mood, number>();
  for (const reason of picked) {
    for (const [mood, weight] of Object.entries(reason.weights) as [Mood, number][]) {
      totals.set(mood, (totals.get(mood) ?? 0) + weight);
    }
  }
  const best = Math.max(0, ...totals.values());
  if (best === 0) return { mood: null, intensity };

  const tied = [...totals].filter(([, total]) => total === best).map(([mood]) => mood);
  if (tied.length === 1) return { mood: tied[0], intensity };

  // Tie-break: the earliest pick that points to a tied mood, by its strongest weight.
  for (const reason of picked) {
    const candidates = tied
      .filter((mood) => reason.weights[mood])
      .sort((a, b) => reason.weights[b]! - reason.weights[a]!);
    if (candidates.length) return { mood: candidates[0], intensity };
  }
  return { mood: tied[0], intensity };
}

/** "Low · Anxious", "Good · Doing well", "Okay". */
export function describe(level: Level, mood: Mood | null) {
  if (isPositive(level)) return `${LEVEL_NAMES[level]} · Doing well`;
  return mood ? `${LEVEL_NAMES[level]} · ${MOOD_NAMES[mood]}` : LEVEL_NAMES[level];
}
