"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { addEntry, clearDraft, isBlank, updateDraft, useQuoteDraft } from "@/lib/journal";
import type { Quote } from "@/lib/quotes";
import EntryText from "./EntryText";
import QuoteExcerpt from "./QuoteExcerpt";
import styles from "./JournalSheet.module.css";

/**
 * Writing a journal entry about the quote on screen. A modal <dialog>, so the
 * browser handles the focus trap, Esc and the inert page behind it. Unsaved
 * text is kept as a draft for this quote until it's saved.
 */
export default function JournalSheet({
  quote,
  open,
  onClose,
  onSaved,
}: {
  quote: Quote | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const text = useQuoteDraft(quote?.id ?? null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    if (!dialog.open) dialog.showModal();
    // Also runs when the page is hidden on navigation, so it never lingers.
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby={titleId}
      data-testid="journal-sheet"
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className={styles.body}
        onSubmit={(event) => {
          event.preventDefault();
          // Save stays pressable when empty; it just puts you in the text box.
          if (isBlank(text)) return event.currentTarget.querySelector<HTMLElement>("[contenteditable]")?.focus();
          if (!quote || !addEntry(quote, text)) return;
          clearDraft();
          onSaved();
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        <header className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            Journal about this quote
          </h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </header>

        {quote && <QuoteExcerpt quote={quote} testId="journal-sheet-quote" />}

        {/* Only while open: the editor loads when someone starts writing, and straight
            into it rather than the close button. Keyed by quote, as it starts from that draft. */}
        {open && (
          <EntryText
            key={quote?.id}
            value={text}
            onChange={(next) => quote && updateDraft(quote.id, next)}
            autoFocus
          />
        )}

        <button type="submit" className={styles.save} aria-disabled={isBlank(text)} data-testid="journal-save">
          Save to journal
        </button>
      </form>
    </dialog>
  );
}
