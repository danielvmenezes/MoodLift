import { useSyncExternalStore } from "react";
import type { Quote } from "./quotes";

/**
 * Journal storage. For now everything stays in this browser's localStorage;
 * this module is the only thing that changes when entries move to Supabase.
 */

/** Most characters an entry can hold. */
export const JOURNAL_CHAR_LIMIT = 1000;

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

export const isBlank = (text: string) => text.trim() === "";
/** Keeps text inside the limit, even if the limit ever shrinks. */
const clamp = (text: string) => text.slice(0, JOURNAL_CHAR_LIMIT);

/**
 * A JSON value in localStorage that components subscribe to. Snapshots are
 * cached by their raw string so useSyncExternalStore sees stable references,
 * and other tabs' writes arrive through the `storage` event. If storage is
 * unavailable (private mode, quota), values live in memory for the session.
 */
function localStore<T>(key: string, empty: T, parse: (value: unknown) => T) {
  let cache: { raw: string | null; value: T } | null = null;
  let memoryOnly = false;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (memoryOnly && cache) return cache.value;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cache?.value ?? empty;
    }
    if (cache && cache.raw === raw) return cache.value;
    let value = empty;
    if (raw) {
      try {
        value = parse(JSON.parse(raw));
      } catch {
        value = empty;
      }
    }
    cache = { raw, value };
    return value;
  };

  const write = (value: T) => {
    const raw = JSON.stringify(value);
    try {
      localStorage.setItem(key, raw);
      memoryOnly = false;
    } catch {
      memoryOnly = true;
    }
    cache = { raw, value };
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  // The server (and the first client render) sees the empty value, so
  // hydration always matches; the stored value follows straight after.
  const useValue = () => useSyncExternalStore(subscribe, read, () => empty);

  return { read, write, useValue };
}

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
  return entry;
}

/** Replaces an entry's text; its quote never changes. Blank edits are ignored. */
export function updateEntry(id: string, text: string) {
  if (isBlank(text)) return;
  const updatedAt = new Date().toISOString();
  entriesStore.write(entriesStore.read().map((e) => (e.id === id ? { ...e, text: clamp(text.trim()), updatedAt } : e)));
}

export function deleteEntry(id: string) {
  entriesStore.write(entriesStore.read().filter((e) => e.id !== id));
}
