"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { JOURNAL_CHAR_LIMIT } from "@/lib/journal";
import styles from "./EntryText.module.css";

// The counter warns from here on.
const WARN_AT = 0.9;
const fmt = new Intl.NumberFormat("en-GB");

/**
 * The entry's text box and its character counter. Grows with its text so
 * the whole entry is always visible. Used by the writing sheet on the quote
 * page and when editing an entry in the journal.
 */
export default function EntryText({
  value,
  onChange,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const used = value.length;
  const level = used >= JOURNAL_CHAR_LIMIT ? "full" : used >= JOURNAL_CHAR_LIMIT * WARN_AT ? "warn" : "ok";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`; // + top/bottom border
  }, [value]);

  return (
    <div className={styles.field}>
      <label htmlFor={`${id}-text`} className={styles.label}>
        What’s on your mind?
      </label>
      <textarea
        ref={ref}
        id={`${id}-text`}
        className={styles.input}
        rows={5}
        value={value}
        maxLength={JOURNAL_CHAR_LIMIT}
        aria-describedby={`${id}-count`}
        autoFocus={autoFocus}
        data-testid="journal-text"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${id}-count`} className={styles.counter} data-level={level} data-testid="journal-counter" aria-live="polite">
        {level === "full" && <span className={styles.full}>Limit reached · </span>}
        {fmt.format(used)} / {fmt.format(JOURNAL_CHAR_LIMIT)}
        <span className={styles.srOnly}> characters</span>
      </p>
    </div>
  );
}
