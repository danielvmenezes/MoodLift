import { Pencil, Trash2, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { isBlank, toggleEntryCheck, updateEntry, type JournalEntry } from "@/lib/journal";
import EntryContent from "./EntryContent";
import EntryText from "./EntryText";
import QuoteExcerpt from "./QuoteExcerpt";
import sheet from "./JournalSheet.module.css";
import styles from "./EntrySheet.module.css";

/** "Today, 9:14 pm", "Yesterday, 8:02 am", "Mon 8 Dec, 7:30 pm" (year added when it isn't this one). */
export function formatWhen(iso: string, now = new Date()) {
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

function EntryBody({
  entry,
  titleId,
  onClose,
  onDelete,
}: {
  entry: JournalEntry;
  titleId: string;
  onClose: () => void;
  onDelete: () => void;
}) {
  const [mode, setMode] = useState<Mode>("view");
  const [text, setText] = useState(entry.text);
  const editButton = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const when = formatWhen(entry.createdAt);

  // The sheet grows from the bottom (or the middle on wide screens), so the
  // question would push the header, and Keep, up from under the pointer. Its
  // height holds while the question shows; the extra line scrolls instead.
  const askToDelete = () => {
    const dialog = body.current?.closest("dialog");
    if (dialog) dialog.style.height = `${dialog.offsetHeight}px`;
    setMode("confirm-delete");
  };
  useEffect(() => {
    if (mode === "confirm-delete") return;
    const dialog = body.current?.closest("dialog");
    if (dialog) dialog.style.height = "";
  }, [mode]);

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
    <div ref={body} className={sheet.body}>
      <span className={sheet.handle} aria-hidden="true" />
      <header className={sheet.head}>
        <div className={styles.heading}>
          {/* Focus starts here, so the entry is announced and no button looks pressed. */}
          <h2 id={titleId} className={styles.when} tabIndex={-1}>
            <time dateTime={entry.createdAt}>{when}</time>
          </h2>
          {entry.updatedAt && (
            <p className={styles.edited} data-testid="journal-edited">
              Edited
            </p>
          )}
        </div>
        <span className={styles.actions}>
          {/* Each state gets its own key so the bin is replaced, not reused as
              "Delete", and Keep takes its place under the pointer (Close stays
              put at the end): a double click or a second Enter can't confirm. */}
          {mode === "confirm-delete" ? (
            <span key="confirm" className={styles.actions} role="group" aria-labelledby={`confirm-${entry.id}`}>
              <button type="button" className={styles.delete} onClick={onDelete}>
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
                aria-label="Edit entry"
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
                aria-label="Delete entry"
                onClick={askToDelete}
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          <button type="button" className={sheet.close} aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </span>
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
          aria-label="Edit entry"
          onSubmit={(event) => {
            event.preventDefault();
            if (isBlank(text)) return event.currentTarget.querySelector<HTMLElement>("[contenteditable]")?.focus();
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
        <EntryContent text={entry.text} className={styles.text} onToggle={(index) => toggleEntryCheck(entry.id, index)} />
      )}
    </div>
  );
}

/**
 * One journal entry, opened from the list: its quote, its formatted text, and
 * editing or deleting it. A modal <dialog> like the writing sheet, which puts
 * focus back on the row it was opened from when it closes.
 */
export default function EntrySheet({
  entry,
  onClose,
  onDelete,
}: {
  /** The open entry; null when closed. */
  entry: JournalEntry | null;
  onClose: () => void;
  onDelete: (entry: JournalEntry) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = entry !== null;
  // Keeps the last entry on screen while the sheet animates closed, and counts
  // openings so each one starts afresh (no half-done edit carries over).
  const [state, setState] = useState({ entry, open, opened: open ? 1 : 0 });
  if (open !== state.open || (entry && entry !== state.entry)) {
    setState({ entry: entry ?? state.entry, open, opened: open && !state.open ? state.opened + 1 : state.opened });
  }
  const shown = state.entry;

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("h2")?.focus();
    // Also runs when the page is hidden on navigation, so it never lingers.
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={sheet.sheet}
      aria-labelledby={titleId}
      data-testid="journal-entry-sheet"
      onClose={() => open && onClose()}
      // A click on the backdrop lands on the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {shown && (
        <EntryBody
          key={state.opened}
          entry={shown}
          titleId={titleId}
          onClose={onClose}
          onDelete={() => onDelete(shown)}
        />
      )}
    </dialog>
  );
}
