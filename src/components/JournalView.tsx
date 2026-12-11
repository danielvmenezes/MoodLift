"use client";

import { NotebookPen, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  deleteEntry,
  isBlank,
  updateEntry,
  useJournalEntries,
  type JournalEntry,
} from "@/lib/journal";
import EntryText from "./EntryText";
import QuoteExcerpt from "./QuoteExcerpt";
import styles from "./JournalView.module.css";

/** "Today, 9:14 pm", "Yesterday, 8:02 am", "Mon 8 Dec, 7:30 pm" (year added when it isn't this one). */
function formatWhen(iso: string, now = new Date()) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return `${day}, ${time}`;
}

type Mode = "view" | "edit" | "confirm-delete";

function Entry({ entry }: { entry: JournalEntry }) {
  const [mode, setMode] = useState<Mode>("view");
  const [text, setText] = useState(entry.text);
  const editButton = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const when = formatWhen(entry.createdAt);

  // A half-open "Delete?" shouldn't still be waiting when the page is shown
  // again. Unsaved edits are kept, like any other text on a kept-alive page.
  useLayoutEffect(() => () => setMode((m) => (m === "confirm-delete" ? "view" : m)), []);

  // After Save or Cancel, put focus back where editing started.
  useEffect(() => {
    if (mode === "view" && refocus.current) {
      refocus.current = false;
      editButton.current?.focus();
    }
  }, [mode]);

  const finishEditing = () => {
    refocus.current = true;
    setMode("view");
  };

  return (
    <li className={styles.entry} data-testid="journal-entry">
      <article aria-label={`Entry from ${when}`}>
        <header className={styles.entryHead}>
          <p className={styles.when}>
            <time dateTime={entry.createdAt}>{when}</time>
            {entry.updatedAt && <span data-testid="journal-edited"> · Edited</span>}
          </p>
          {mode === "confirm-delete" ? (
            <span className={styles.actions}>
              <button type="button" className={styles.keep} autoFocus onClick={() => setMode("view")}>
                Keep
              </button>
              <button type="button" className={styles.delete} onClick={() => deleteEntry(entry.id)}>
                Delete
              </button>
            </span>
          ) : mode === "view" ? (
            <span className={styles.actions}>
              <button
                ref={editButton}
                type="button"
                className={styles.icon}
                aria-label={`Edit entry from ${when}`}
                onClick={() => {
                  setText(entry.text);
                  setMode("edit");
                }}
              >
                <Pencil size={16} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.icon}
                aria-label={`Delete entry from ${when}`}
                onClick={() => setMode("confirm-delete")}
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </header>

        <QuoteExcerpt quote={entry.quote} />

        {mode === "edit" ? (
          <form
            className={styles.editForm}
            aria-label={`Edit entry from ${when}`}
            onSubmit={(event) => {
              event.preventDefault();
              if (isBlank(text)) return;
              updateEntry(entry.id, text);
              finishEditing();
            }}
          >
            <EntryText value={text} onChange={setText} autoFocus />
            <div className={styles.editActions}>
              <button type="button" className={styles.cancel} onClick={finishEditing}>
                Cancel
              </button>
              <button type="submit" className={styles.save} disabled={isBlank(text)} data-testid="journal-update">
                Save
              </button>
            </div>
          </form>
        ) : (
          <p className={styles.text}>{entry.text}</p>
        )}
      </article>
    </li>
  );
}

const noSubscribe = () => () => {};

/** Past entries, newest first. New ones are written from the quote page. */
export default function JournalView() {
  const entries = useJournalEntries();
  // False in the server HTML, true once React has taken over (tests wait for it).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);

  return (
    <div className={styles.journal} data-testid="journal-list" data-hydrated={hydrated}>
      {/* Entries live in this browser, so the server can't render them; showing
          "No entries yet" before they load would flash the wrong state. */}
      {!hydrated ? null : entries.length === 0 ? (
        <div className={styles.empty} data-testid="journal-empty">
          <NotebookPen size={28} strokeWidth={1.75} aria-hidden="true" />
          <p>
            No entries yet. Tap <strong>Journal</strong> under a quote to write about it.
          </p>
          <Link href="/" className={styles.emptyLink}>
            Go to quotes
          </Link>
        </div>
      ) : (
        <ol className={styles.list} aria-label="Journal entries">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ol>
      )}
    </div>
  );
}
