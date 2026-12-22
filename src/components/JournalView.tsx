"use client";

import { NotebookPen, Quote, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePreview } from "@/lib/account";
import { useToday } from "@/lib/day";
import { deleteEntry, useJournalEntries, type JournalEntry } from "@/lib/journal";
import { entrySummary, groupEntries, matchesSearch, rowTime } from "@/lib/journal-list";
import { MOOD_NAMES, MOODS, type Mood } from "@/lib/mood";
import { useQuoteMoods } from "@/lib/quote-moods";
import EntrySheet, { formatWhen } from "./EntrySheet";
import SignUpCard from "./SignUpCard";
import styles from "./JournalView.module.css";

const noSubscribe = () => () => {};
// False in the server HTML, true once React has taken over (tests wait for it).
const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);

/** "12 entries", beside the page title once the entries are known. */
export function JournalCount() {
  const entries = useJournalEntries();
  const hydrated = useHydrated();
  if (!hydrated || entries.length === 0) return null;
  return (
    <span className={styles.count} data-testid="journal-count">
      {entries.length === 1 ? "1 entry" : `${entries.length} entries`}
    </span>
  );
}

/** One line in the list: title, when, a preview and whose quote it's about. Opens the entry. */
function Row({ entry, now, onOpen }: { entry: JournalEntry; now: Date; onOpen: () => void }) {
  const { title, preview, openItems } = useMemo(() => entrySummary(entry.text, entry.quote), [entry.text, entry.quote]);
  const todo = openItems > 0 ? `${openItems} to do` : null;
  return (
    <li className={styles.item} data-testid="journal-entry" data-entry-id={entry.id}>
      <button
        type="button"
        className={styles.row}
        aria-label={[title, formatWhen(entry.createdAt, now), todo, preview, `About a quote by ${entry.quote.author}`]
          .filter(Boolean)
          .join(", ")}
        onClick={onOpen}
      >
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowLine}>
          <time className={styles.rowTime} dateTime={entry.createdAt}>
            {rowTime(entry.createdAt, now)}
          </time>
          {todo && <span className={styles.todo}>{todo}</span>}
          <span className={styles.preview}>{preview}</span>
        </span>
        <span className={styles.rowQuote}>
          <Quote size={12} strokeWidth={2.25} aria-hidden="true" />
          <span className={styles.author}>{entry.quote.author}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * Past entries, Notes-style: rows under date sections, newest first, with
 * search and a filter by the moods their quotes help. A row opens the whole
 * entry in a sheet. New entries are written from the quote page.
 */
export default function JournalView() {
  const entries = useJournalEntries();
  const preview = usePreview();
  const hydrated = useHydrated();
  // Re-sorts the sections when the tab comes back on a new day.
  useToday();
  // Only once hydrated: entries live in this browser, so the server never lists them.
  const now = hydrated ? new Date() : null;

  const [query, setQuery] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const emptyLink = useRef<HTMLAnchorElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // Where focus goes once the sheet has closed: the entry's row, or after a
  // delete the next one. Safari doesn't focus a tapped button, so the dialog
  // alone can't be relied on to put it back.
  const focusAfterClose = useRef<string | null | undefined>(undefined);

  const quoteMoods = useQuoteMoods(entries.map((e) => e.quote.id));
  const moodsOf = (entry: JournalEntry) => quoteMoods?.[entry.quote.id] ?? [];
  const moods = MOODS.filter((m) => entries.some((e) => moodsOf(e).includes(m)));
  // A mood that no entry has any more (after a delete) filters nothing.
  const activeMood = mood && moods.includes(mood) ? mood : null;

  const shown = entries.filter((e) => matchesSearch(e, query) && (!activeMood || moodsOf(e).includes(activeMood)));
  const groups = now ? groupEntries(shown, now) : [];
  const filtering = query.trim() !== "" || activeMood !== null;
  const open = entries.find((e) => e.id === openId) ?? null;

  useEffect(() => {
    const target = focusAfterClose.current;
    if (target === undefined || openId !== null) return;
    focusAfterClose.current = undefined;
    if (target) list.current?.querySelector<HTMLElement>(`[data-entry-id="${target}"] button`)?.focus();
    // The last entry shown: the empty state, or the search if others are filtered out.
    else (emptyLink.current ?? search.current)?.focus();
  }, [openId, entries.length]);

  const remove = (entry: JournalEntry) => {
    // The next row down, or the one above; the empty state if it was the last.
    const at = shown.findIndex((e) => e.id === entry.id);
    const neighbour = shown[at + 1] ?? shown[at - 1];
    focusAfterClose.current = neighbour?.id ?? null;
    deleteEntry(entry.id);
    setOpenId(null);
  };

  const clear = () => {
    setQuery("");
    setMood(null);
  };

  return (
    <div className={styles.journal} data-testid="journal-list" data-hydrated={hydrated}>
      {/* Entries are read from this browser, so the server can't render them; showing
          "No entries yet" before they load would flash the wrong state. */}
      {preview && (
        <SignUpCard title={entries.length ? "Keep these entries" : "Your journal starts with an account"} />
      )}
      {!hydrated || (entries.length === 0 && preview !== false) ? null : entries.length === 0 ? (
        <div className={styles.empty} data-testid="journal-empty">
          <NotebookPen size={28} strokeWidth={1.75} aria-hidden="true" />
          <p>No entries yet.</p>
          <Link ref={emptyLink} href="/" className={styles.emptyLink}>
            Go to quotes
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.tools}>
            <div className={styles.search} role="search">
              <Search className={styles.searchIcon} size={16} strokeWidth={2.25} aria-hidden="true" />
              <input
                ref={search}
                type="search"
                className={styles.searchInput}
                placeholder="Search"
                aria-label="Search entries"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                data-testid="journal-search"
              />
            </div>
            {moods.length > 0 && (
              <div className={styles.chips} role="group" aria-label="Filter by mood" data-testid="journal-moods">
                <button type="button" className={styles.chip} aria-pressed={activeMood === null} onClick={() => setMood(null)}>
                  All
                </button>
                {moods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={styles.chip}
                    aria-pressed={activeMood === m}
                    onClick={() => setMood(activeMood === m ? null : m)}
                  >
                    {MOOD_NAMES[m]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div ref={list} className={styles.sections} aria-label="Journal entries" role="region">
            {groups.map((group) => (
              <section key={group.key} className={styles.section} aria-labelledby={`journal-${group.key}`}>
                <h2 id={`journal-${group.key}`} className={styles.sectionTitle} data-testid="journal-section">
                  {group.label}
                </h2>
                <ol className={styles.group}>
                  {group.entries.map((entry) => (
                    <Row key={entry.id} entry={entry} now={now!} onOpen={() => setOpenId(entry.id)} />
                  ))}
                </ol>
              </section>
            ))}
            {groups.length === 0 && filtering && (
              <div className={styles.noMatch} data-testid="journal-no-match" role="status">
                <p>{query.trim() ? `No entries match “${query.trim()}”.` : "No entries for this mood."}</p>
                <button type="button" className={styles.clear} onClick={clear}>
                  Clear
                </button>
              </div>
            )}
          </div>
        </>
      )}

      <EntrySheet
        entry={open}
        onClose={() => {
          focusAfterClose.current = openId;
          setOpenId(null);
        }}
        onDelete={remove}
      />
    </div>
  );
}
