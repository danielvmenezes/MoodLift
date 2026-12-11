import { useSyncExternalStore } from "react";
import type { Quote } from "./quotes";

/**
 * Journal storage. For now everything stays in this browser's localStorage;
 * this module is the only thing that changes when entries move to Supabase.
 */

/** Total characters per entry, shared by all of its fields. */
export const JOURNAL_CHAR_LIMIT = 1000;

export type JournalQuote = Pick<Quote, "id" | "text" | "form" | "author" | "work">;

export type JournalDraft = {
  /** "What's on your mind?" */
  mind: string;
  /** "One small thing that helped" */
  helped: string;
  /** The quote the entry was started from, if any. */
  quote: JournalQuote | null;
};

export type JournalEntry = JournalDraft & {
  id: string;
  /** ISO timestamp. */
  createdAt: string;
};

export const EMPTY_DRAFT: JournalDraft = { mind: "", helped: "", quote: null };
const NO_ENTRIES: JournalEntry[] = [];

export function entryLength({ mind, helped }: Pick<JournalDraft, "mind" | "helped">) {
  return mind.length + helped.length;
}

export function isBlank({ mind, helped }: Pick<JournalDraft, "mind" | "helped">) {
  return mind.trim() === "" && helped.trim() === "";
}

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

/** Keeps a stored draft inside the limit even if the limit ever shrinks. */
function clampDraft(d: JournalDraft): JournalDraft {
  const mind = d.mind.slice(0, JOURNAL_CHAR_LIMIT);
  const helped = d.helped.slice(0, JOURNAL_CHAR_LIMIT - mind.length);
  return { ...d, mind, helped };
}

function parseDraft(v: unknown): JournalDraft {
  if (!v || typeof v !== "object") return EMPTY_DRAFT;
  const d = v as Record<string, unknown>;
  return clampDraft({ mind: str(d.mind), helped: str(d.helped), quote: parseQuote(d.quote) });
}

function parseEntries(v: unknown): JournalEntry[] {
  if (!Array.isArray(v)) return NO_ENTRIES;
  return v.flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const r = e as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.createdAt !== "string") return [];
    return [{ id: r.id, createdAt: r.createdAt, mind: str(r.mind), helped: str(r.helped), quote: parseQuote(r.quote) }];
  });
}

const entriesStore = localStore("moodlift:journal:v1", NO_ENTRIES, parseEntries);
const draftStore = localStore("moodlift:journal-draft:v1", EMPTY_DRAFT, parseDraft);

/** Saved entries, newest first. */
export const useJournalEntries = entriesStore.useValue;
export const useJournalDraft = draftStore.useValue;

export function updateDraft(change: Partial<JournalDraft>) {
  draftStore.write(clampDraft({ ...draftStore.read(), ...change }));
}

/** Pins a quote to the draft (the quote page's Journal button). Text is kept. */
export function pinQuote(quote: Quote) {
  const { id, text, form, author, work } = quote;
  updateDraft({ quote: { id, text, form, author, work: work ?? null } });
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Saves the current draft as an entry and clears it. Returns the new entry. */
export function saveDraft(): JournalEntry | null {
  const draft = draftStore.read();
  if (isBlank(draft)) return null;
  const entry: JournalEntry = {
    id: newId(),
    createdAt: new Date().toISOString(),
    quote: draft.quote,
    mind: draft.mind.trim(),
    helped: draft.helped.trim(),
  };
  entriesStore.write([entry, ...entriesStore.read()]);
  draftStore.write(EMPTY_DRAFT);
  return entry;
}

export function deleteEntry(id: string) {
  entriesStore.write(entriesStore.read().filter((e) => e.id !== id));
}
