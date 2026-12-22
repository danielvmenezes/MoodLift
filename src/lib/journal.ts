import { toggleCheck, visibleText } from "./journal-format";
import { localStore } from "./local-store";
import type { Quote } from "./quotes";
import { cleanText, queueChange, toIso, type SyncedTable } from "./sync-queue";

/**
 * Journal storage. Entries are kept in this browser's localStorage, which is
 * what the pages read, and copied to the account of whoever is signed in.
 */

/** Most characters an entry can hold, counting what's shown, not its formatting. */
export const JOURNAL_CHAR_LIMIT = 1000;
/** Most characters stored, formatting included (the database allows the same). */
export const JOURNAL_STORED_LIMIT = 10000;

export type JournalQuote = Pick<Quote, "id" | "text" | "form" | "author" | "work">;

/** Every entry is written about a quote from the quote page. */
export type JournalEntry = {
  id: string;
  quote: JournalQuote;
  text: string;
  /** ISO timestamps. */
  createdAt: string;
  updatedAt?: string;
};

/** Unsaved text in the writing sheet, kept for the quote it was started on. */
type JournalDraft = { quoteId: string | null; text: string };

const EMPTY_DRAFT: JournalDraft = { quoteId: null, text: "" };
const NO_ENTRIES: JournalEntry[] = [];

export const isBlank = (text: string) => visibleText(text).trim() === "";
/** Keeps text inside what can be stored. The editor stops at the shown limit. */
const clamp = (text: string) => text.slice(0, JOURNAL_STORED_LIMIT);

const str = (v: unknown) => (typeof v === "string" ? v : "");

function parseQuote(v: unknown): JournalQuote | null {
  if (!v || typeof v !== "object") return null;
  const q = v as Record<string, unknown>;
  if (typeof q.id !== "string" || typeof q.text !== "string" || typeof q.author !== "string") return null;
  return {
    id: q.id,
    text: q.text,
    form: q.form === "verse" ? "verse" : "prose",
    author: q.author,
    work: typeof q.work === "string" ? q.work : null,
  };
}

function parseDraft(v: unknown): JournalDraft {
  if (!v || typeof v !== "object") return EMPTY_DRAFT;
  const d = v as Record<string, unknown>;
  return { quoteId: typeof d.quoteId === "string" ? d.quoteId : null, text: clamp(str(d.text)) };
}

function parseEntries(v: unknown): JournalEntry[] {
  if (!Array.isArray(v)) return NO_ENTRIES;
  return v.flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const r = e as Record<string, unknown>;
    const quote = parseQuote(r.quote);
    if (typeof r.id !== "string" || typeof r.createdAt !== "string" || !quote) return [];
    return [
      {
        id: r.id,
        quote,
        text: str(r.text),
        createdAt: r.createdAt,
        ...(typeof r.updatedAt === "string" ? { updatedAt: r.updatedAt } : {}),
      },
    ];
  });
}

const entriesStore = localStore("moodlift:journal:v3", NO_ENTRIES, parseEntries);
const draftStore = localStore("moodlift:journal-draft:v3", EMPTY_DRAFT, parseDraft);

/** Saved entries, newest first. */
export const useJournalEntries = entriesStore.useValue;

/** The unsaved text for this quote; empty if the draft belongs to another one. */
export function useQuoteDraft(quoteId: string | null): string {
  const draft = draftStore.useValue();
  return quoteId && draft.quoteId === quoteId ? draft.text : "";
}

export function updateDraft(quoteId: string, text: string) {
  draftStore.write({ quoteId, text: clamp(text) });
}

export function clearDraft() {
  draftStore.write(EMPTY_DRAFT);
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Saves a new entry about `quote`. Returns null if there's nothing written. */
export function addEntry(quote: Quote, text: string): JournalEntry | null {
  if (isBlank(text)) return null;
  const { id, text: quoteText, form, author, work } = quote;
  const entry: JournalEntry = {
    id: newId(),
    quote: { id, text: quoteText, form, author, work: work ?? null },
    text: clamp(text.trim()),
    createdAt: new Date().toISOString(),
  };
  entriesStore.write([entry, ...entriesStore.read()]);
  queueChange("journal_entries", entry.id);
  return entry;
}

/** Replaces an entry's text; its quote never changes. Blank edits are ignored. */
export function updateEntry(id: string, text: string) {
  if (isBlank(text)) return;
  const updatedAt = new Date().toISOString();
  entriesStore.write(entriesStore.read().map((e) => (e.id === id ? { ...e, text: clamp(text.trim()), updatedAt } : e)));
  queueChange("journal_entries", id);
}

/** Ticks or unticks a checklist item in a saved entry. Not an edit, so it isn't marked as one. */
export function toggleEntryCheck(id: string, index: number) {
  entriesStore.write(entriesStore.read().map((e) => (e.id === id ? { ...e, text: toggleCheck(e.text, index) } : e)));
  queueChange("journal_entries", id);
}

export function deleteEntry(id: string) {
  entriesStore.write(entriesStore.read().filter((e) => e.id !== id));
  queueChange("journal_entries", id);
}

export const journalSync: SyncedTable = {
  name: "journal_entries",
  columns: "id, quote_id, quote_text, quote_form, quote_author, quote_work, text, created_at, updated_at",
  keyColumns: ["id"],
  keys: () => entriesStore.read().filter((e) => !isBlank(e.text)).map((e) => e.id),
  toRow: (key) => {
    const entry = entriesStore.read().find((e) => e.id === key);
    if (!entry) return null;
    const { id, quote, text, createdAt, updatedAt } = entry;
    return {
      id,
      quote_id: quote.id,
      quote_text: quote.text,
      quote_form: quote.form,
      quote_author: quote.author,
      quote_work: quote.work,
      text: cleanText(text),
      created_at: createdAt,
      updated_at: updatedAt ?? null,
    };
  },
  match: (key) => ({ id: key }),
  receive: (rows, pending) => {
    const saved = parseEntries(
      rows.map((r) => ({
        id: r.id,
        quote: { id: r.quote_id, text: r.quote_text, form: r.quote_form, author: r.quote_author, work: r.quote_work },
        text: r.text,
        createdAt: toIso(r.created_at),
        ...(r.updated_at ? { updatedAt: toIso(r.updated_at) } : {}),
      })),
    );
    entriesStore.replace(
      [...saved.filter((e) => !pending.has(e.id)), ...entriesStore.read().filter((e) => pending.has(e.id))].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      ),
    );
  },
  clear: () => {
    entriesStore.write(NO_ENTRIES);
    clearDraft();
  },
};
