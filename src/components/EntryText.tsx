"use client";

import dynamic from "next/dynamic";
import { useId } from "react";
import { JOURNAL_CHAR_LIMIT } from "@/lib/journal";
import { visibleText } from "@/lib/journal-format";
import styles from "./EntryText.module.css";

// The same box while the editor loads, so nothing jumps.
const RichEntryEditor = dynamic(() => import("./RichEntryEditor"), {
  ssr: false,
  loading: () => <div className={`${styles.input} ${styles.loading}`} aria-hidden="true" />,
});

// The counter warns from here on.
const WARN_AT = 0.9;
const fmt = new Intl.NumberFormat("en-GB");

/**
 * The entry's editor and its character counter, which counts what's shown,
 * not the formatting. Used by the writing sheet on the quote page and when
 * editing an entry in the journal. `value` and `onChange` are Markdown.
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
  const id = useId();
  const used = visibleText(value).length;
  const level = used >= JOURNAL_CHAR_LIMIT ? "full" : used >= JOURNAL_CHAR_LIMIT * WARN_AT ? "warn" : "ok";

  return (
    <div className={styles.field}>
      {/* A contenteditable isn't a form control, so the label focuses it by hand. */}
      <label id={`${id}-label`} className={styles.label} onClick={() => document.getElementById(`${id}-text`)?.focus()}>
        What’s on your mind?
      </label>
      <RichEntryEditor
        value={value}
        onChange={onChange}
        id={`${id}-text`}
        labelledBy={`${id}-label`}
        describedBy={`${id}-count`}
        autoFocus={autoFocus}
        className={styles.input}
      />
      <p id={`${id}-count`} className={styles.counter} data-level={level} data-testid="journal-counter" aria-live="polite">
        {level === "full" && <span className={styles.full}>Limit reached · </span>}
        {fmt.format(used)} / {fmt.format(JOURNAL_CHAR_LIMIT)}
        <span className={styles.srOnly}> characters</span>
      </p>
    </div>
  );
}
