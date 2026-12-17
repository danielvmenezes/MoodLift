"use client";

import { NotebookPen, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePreview } from "@/lib/account";
import {
  deleteEntry,
  isBlank,
  updateEntry,
  useJournalEntries,
  type JournalEntry,
} from "@/lib/journal";
import EntryText from "./EntryText";
import QuoteExcerpt from "./QuoteExcerpt";
import SignUpCard from "./SignUpCard";
import styles from "./JournalView.module.css";

/** "Today, 9:14 pm", "Yesterday, 8:02 am", "Mon 8 Dec, 7:30 pm" (year added when it isn't this one). */
function formatWhen(iso: string, now = new Date()) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return `${day}, ${time}`;
}

type Mode = "view" | "edit" | "confirm-delete";

function Entry({ entry, onLastDeleted }: { entry: JournalEntry; onLastDeleted: () => void }) {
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
          {/* Each state gets its own key so the trash button is replaced, not
              reused as "Delete", and Keep takes its place under the pointer:
              a double click or a second Enter can't confirm by accident. */}
          {mode === "confirm-delete" ? (
            <span key="confirm" className={styles.actions} role="group" aria-labelledby={`confirm-${entry.id}`}>
              <button
                type="button"
                className={styles.delete}
                onClick={(event) => {
                  // Move focus to a neighbour before this entry disappears.
                  const item = event.currentTarget.closest("li");
                  const next = item?.nextElementSibling ?? item?.previousElementSibling;
                  const target = next?.querySelector<HTMLButtonElement>("button");
                  if (target) target.focus();
                  else onLastDeleted();
                  deleteEntry(entry.id);
                }}
              >
                Delete
              </button>
              <button type="button" className={styles.keep} autoFocus onClick={() => setMode("view")}>
                Keep
              </button>
            </span>
          ) : mode === "view" ? (
            <span key="view" className={styles.actions}>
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

        {mode === "confirm-delete" && (
          <p className={styles.confirm} id={`confirm-${entry.id}`}>
            Delete this entry? You can’t undo this.
          </p>
        )}

        <QuoteExcerpt quote={entry.quote} />

        {mode === "edit" ? (
          <form
            className={styles.editForm}
            aria-label={`Edit entry from ${when}`}
            onSubmit={(event) => {
              event.preventDefault();
              if (isBlank(text)) return event.currentTarget.querySelector("textarea")?.focus();
              updateEntry(entry.id, text);
              finishEditing();
            }}
          >
            <EntryText value={text} onChange={setText} autoFocus />
            <div className={styles.editActions}>
              <button type="button" className={styles.cancel} onClick={finishEditing}>
                Cancel
              </button>
              <button type="submit" className={styles.save} aria-disabled={isBlank(text)} data-testid="journal-update">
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
  const preview = usePreview();
  // False in the server HTML, true once React has taken over (tests wait for it).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const emptyLink = useRef<HTMLAnchorElement>(null);
  const focusEmpty = useRef(false);

  // Deleting the last entry removes the focused button; land on the empty state.
  useEffect(() => {
    if (entries.length === 0 && focusEmpty.current) {
      focusEmpty.current = false;
      emptyLink.current?.focus();
    }
  }, [entries.length]);

  return (
    <div className={styles.journal} data-testid="journal-list" data-hydrated={hydrated}>
      {/* Entries are read from this browser, so the server can't render them; showing
          "No entries yet" before they load would flash the wrong state. */}
      {preview && (
        <SignUpCard title={entries.length ? "Keep these entries" : "Your journal starts with an account"}>
          {entries.length
            ? "They’re only on this device. Create an account to save them and write more."
            : "Write about the quotes that stay with you. Other people using MoodLift can’t see your entries."}
        </SignUpCard>
      )}
      {!hydrated || (entries.length === 0 && preview !== false) ? null : entries.length === 0 ? (
        <div className={styles.empty} data-testid="journal-empty">
          <NotebookPen size={28} strokeWidth={1.75} aria-hidden="true" />
          <p>
            No entries yet. Choose <strong>Journal</strong> under any quote to write about it.
          </p>
          <Link ref={emptyLink} href="/" className={styles.emptyLink}>
            Go to quotes
          </Link>
        </div>
      ) : (
        <ol className={styles.list} aria-label="Journal entries">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} onLastDeleted={() => (focusEmpty.current = true)} />
          ))}
        </ol>
      )}
    </div>
  );
}
