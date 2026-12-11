"use client";

import { NotebookPen, Trash2, X } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ComponentProps,
} from "react";
import {
  JOURNAL_CHAR_LIMIT,
  deleteEntry,
  entryLength,
  isBlank,
  saveDraft,
  updateDraft,
  useJournalDraft,
  useJournalEntries,
  type JournalEntry,
  type JournalQuote,
} from "@/lib/journal";
import styles from "./JournalView.module.css";

const PROMPTS = {
  mind: "What’s on your mind?",
  helped: "One small thing that helped",
} as const;
type Field = keyof typeof PROMPTS;

// The counter warns from here on.
const WARN_AT = 0.9;
const fmt = new Intl.NumberFormat("en");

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

/** Grows with its text so the whole entry is always visible. */
function AutoTextarea(props: ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`; // + top/bottom border
  }, [props.value]);
  return <textarea ref={ref} rows={3} {...props} />;
}

function PinnedQuote({ quote, onUnpin }: { quote: JournalQuote; onUnpin?: () => void }) {
  const verse = quote.form === "verse";
  return (
    <figure
      className={onUnpin ? `${styles.quote} ${styles.removable}` : styles.quote}
      data-testid={onUnpin ? "journal-pinned-quote" : undefined}
    >
      <blockquote className={verse ? `${styles.quoteText} ${styles.verse}` : styles.quoteText}>
        {verse ? quote.text : `“${quote.text}”`}
      </blockquote>
      <figcaption className={styles.quoteCredit}>
        {quote.author}
        {quote.work && <span className={styles.quoteWork}>, {quote.work}</span>}
      </figcaption>
      {onUnpin && (
        <button type="button" className={styles.unpin} aria-label="Remove quote from this entry" onClick={onUnpin}>
          <X size={16} strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </figure>
  );
}

const noSubscribe = () => () => {};

function Composer({ onSaved }: { onSaved: (entry: JournalEntry) => void }) {
  const draft = useJournalDraft();
  // False in the server HTML, true once React has taken over (tests wait for it).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const counterId = useId();
  const used = entryLength(draft);
  const left = JOURNAL_CHAR_LIMIT - used;
  const level = used >= JOURNAL_CHAR_LIMIT ? "full" : used >= JOURNAL_CHAR_LIMIT * WARN_AT ? "warn" : "ok";

  const onChange = (field: Field) => (event: ChangeEvent<HTMLTextAreaElement>) =>
    updateDraft({ [field]: event.target.value });

  return (
    <form
      className={styles.composer}
      aria-label="New journal entry"
      data-testid="journal-composer"
      data-hydrated={hydrated}
      onSubmit={(event) => {
        event.preventDefault();
        const entry = saveDraft();
        if (entry) onSaved(entry);
      }}
    >
      {draft.quote && <PinnedQuote quote={draft.quote} onUnpin={() => updateDraft({ quote: null })} />}

      {(Object.keys(PROMPTS) as Field[]).map((field) => (
        <label key={field} className={styles.field}>
          <span className={styles.label}>{PROMPTS[field]}</span>
          <AutoTextarea
            className={styles.input}
            name={field}
            value={draft[field]}
            // The limit is shared: each field may grow by whatever is left.
            maxLength={draft[field].length + left}
            aria-describedby={counterId}
            data-testid={`journal-${field}`}
            onChange={onChange(field)}
          />
        </label>
      ))}

      <div className={styles.footer}>
        <p id={counterId} className={styles.counter} data-level={level} data-testid="journal-counter" aria-live="polite">
          {level === "full" && <span className={styles.full}>Limit reached · </span>}
          {fmt.format(used)} / {fmt.format(JOURNAL_CHAR_LIMIT)}
          <span className={styles.srOnly}> characters</span>
        </p>
        <button type="submit" className={styles.save} disabled={isBlank(draft)} data-testid="journal-save">
          Save entry
        </button>
      </div>
    </form>
  );
}

function Entry({ entry, fresh }: { entry: JournalEntry; fresh: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const when = formatWhen(entry.createdAt);

  // A half-open "Delete?" shouldn't still be waiting when the page is shown again.
  useLayoutEffect(() => () => setConfirming(false), []);

  return (
    <li className={fresh ? `${styles.entry} ${styles.fresh}` : styles.entry} data-testid="journal-entry">
      <article aria-label={`Entry from ${when}`}>
        <header className={styles.entryHead}>
          <time dateTime={entry.createdAt} className={styles.when}>
            {when}
          </time>
          {confirming ? (
            <span className={styles.confirm}>
              <button type="button" className={styles.keep} autoFocus onClick={() => setConfirming(false)}>
                Keep
              </button>
              <button type="button" className={styles.delete} onClick={() => deleteEntry(entry.id)}>
                Delete
              </button>
            </span>
          ) : (
            <button
              type="button"
              className={styles.trash}
              aria-label={`Delete entry from ${when}`}
              onClick={() => setConfirming(true)}
            >
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </header>
        {entry.quote && <PinnedQuote quote={entry.quote} />}
        {(Object.keys(PROMPTS) as Field[]).map(
          (field) =>
            entry[field] && (
              <section key={field} className={styles.answer}>
                <h3 className={styles.answerLabel}>{PROMPTS[field]}</h3>
                <p className={styles.answerText}>{entry[field]}</p>
              </section>
            ),
        )}
      </article>
    </li>
  );
}

export default function JournalView() {
  const entries = useJournalEntries();
  const [freshId, setFreshId] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  return (
    <div className={styles.journal}>
      <Composer
        onSaved={(entry) => {
          setFreshId(entry.id);
          setStatus("Entry saved.");
        }}
      />
      <p className={styles.srOnly} role="status">
        {status}
      </p>

      <section className={styles.entries} aria-labelledby="journal-entries-heading">
        <h2 id="journal-entries-heading" className={styles.entriesHeading}>
          Past entries
        </h2>
        {entries.length === 0 ? (
          <div className={styles.empty} data-testid="journal-empty">
            <NotebookPen size={28} strokeWidth={1.75} aria-hidden="true" />
            <p>Your entries will show up here.</p>
          </div>
        ) : (
          <ol className={styles.list}>
            {entries.map((entry) => (
              <Entry key={entry.id} entry={entry} fresh={entry.id === freshId} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
