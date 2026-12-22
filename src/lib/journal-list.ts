import { parseEntry, type Span } from "./journal-format";
import type { JournalEntry, JournalQuote } from "./journal";

/**
 * How the journal list sorts and sums up entries, Notes-style: a title and a
 * one-line preview per entry, under date sections. No React, so it's easy to
 * reuse and test.
 */

export type Summary = {
  /** The first line with any text, whatever its style. */
  title: string;
  /** The next line, or the quote when there's only one. */
  preview: string;
  /** Checklist items not yet ticked. */
  openItems: number;
};

const plain = (spans: Span[]) => spans.map((s) => s.text).join("").trim();

/** The entry's lines as shown, in order, with checklist state. */
function lines(markdown: string) {
  const out: { text: string; open?: boolean }[] = [];
  for (const block of parseEntry(markdown)) {
    if ("spans" in block) out.push({ text: plain(block.spans) });
    else if (block.kind === "check") for (const item of block.items) out.push({ text: plain(item.spans), open: !item.checked });
    else for (const item of block.items) out.push({ text: plain(item) });
  }
  return out;
}

export function entrySummary(markdown: string, quote: JournalQuote): Summary {
  const all = lines(markdown);
  const filled = all.filter((line) => line.text);
  return {
    title: filled[0]?.text ?? "",
    preview: filled[1]?.text ?? `“${quote.text.replace(/\s*\n\s*/g, " ")}”`,
    openItems: all.filter((line) => line.open).length,
  };
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Whole calendar days from `date` to `now` (0 = the same day). */
const daysAgo = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

export type Section = { key: string; label: string };

/** Today, Yesterday, Previous 7 days, Previous 30 days, then one per month. */
export function sectionFor(iso: string, now = new Date()): Section {
  const date = new Date(iso);
  const days = daysAgo(date, now);
  if (days <= 0) return { key: "today", label: "Today" };
  if (days === 1) return { key: "yesterday", label: "Yesterday" };
  if (days <= 7) return { key: "week", label: "Previous 7 days" };
  if (days <= 30) return { key: "month", label: "Previous 30 days" };
  const month = date.toLocaleDateString("en-GB", {
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return { key: `${date.getFullYear()}-${date.getMonth()}`, label: month };
}

/** When the entry was written, as short as its section allows: "3:47 pm", "Mon", "18 Dec". */
export function rowTime(iso: string, now = new Date()) {
  const date = new Date(iso);
  const days = daysAgo(date, now);
  if (days <= 1) return date.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  if (days <= 7) return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Entries (newest first) under their sections, in order. */
export function groupEntries<T extends Pick<JournalEntry, "createdAt">>(entries: T[], now = new Date()) {
  const groups: (Section & { entries: T[] })[] = [];
  for (const entry of entries) {
    const section = sectionFor(entry.createdAt, now);
    const last = groups.at(-1);
    if (last?.key === section.key) last.entries.push(entry);
    else groups.push({ ...section, entries: [entry] });
  }
  return groups;
}

/** Lower case, without accents, so "cafe" finds "Café". */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Whether the entry's text, its quote or the quote's author contains `query`. */
export function matchesSearch(entry: JournalEntry, query: string) {
  const q = fold(query.trim());
  if (!q) return true;
  const haystack = [...lines(entry.text).map((line) => line.text), entry.quote.text, entry.quote.author, entry.quote.work ?? ""];
  return haystack.some((text) => fold(text).includes(q));
}
