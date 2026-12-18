import { localDay, useToday } from "./day";
import { localStore } from "./local-store";
import type { Quote } from "./quotes";

/**
 * Preview mode: what someone without an account gets. They're asked to create
 * one each day, and can skip that to read a few quotes. Everything here starts
 * over at local midnight.
 *
 * The limit lives in this browser, so it nudges rather than protects: quotes
 * are public, and clearing the browser's data resets it.
 */
export const PREVIEW_QUOTES = 5;

type Preview = {
  /** The local day the rest is about. */
  day: string;
  /** Skipped the welcome screen. */
  skipped: boolean;
  /** Today's quotes, oldest first; kept whole so a refresh can show them again. */
  seen: Quote[];
};

const NONE: Preview = { day: "", skipped: false, seen: [] };

const isQuote = (v: unknown): v is Quote => {
  const q = v as Partial<Quote> | null;
  return !!q && typeof q === "object" && typeof q.text === "string" && typeof q.author === "string" && q.id != null;
};

const store = localStore<Preview>("moodlift:preview:v1", NONE, (v) => {
  const p = (v ?? {}) as Partial<Preview>;
  if (typeof p.day !== "string") return NONE;
  return { day: p.day, skipped: p.skipped === true, seen: Array.isArray(p.seen) ? p.seen.filter(isQuote) : [] };
});

// Only reads the clock when something is stored, which is never on the server.
const today = (p: Preview) => (p === NONE || p.day !== localDay() ? NONE : p);
const change = (part: Partial<Preview>) => store.write({ ...today(store.read()), day: localDay(), ...part });

/** False until today is known, and again once a new day has come. */
export function useWelcomeSkipped() {
  const day = useToday();
  const p = store.useValue();
  return p.day === day && p.skipped;
}
export const skipWelcome = () => change({ skipped: true });

export const seenToday = () => today(store.read()).seen;
export const markSeen = (quote: Quote) => change({ seen: [...seenToday(), quote] });
