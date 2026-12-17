"use client";

import { NotebookPen, Share2 } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { MOOD_NAMES } from "@/lib/mood";
import { quoted } from "@/lib/quote-marks";
import { daysLeft, weekRange } from "@/lib/week";
import type { WeeklyQuote } from "@/lib/weekly-quote";
import JournalSheet from "./JournalSheet";
import { Toast, toastLinkClass, useToast } from "./Toast";
import styles from "./Week.module.css";

const noSubscribe = () => () => {};

/** The quote everyone gets this week, with ways to sit with it a while. */
export default function WeekQuote({ quote, week }: { quote: WeeklyQuote; week: string }) {
  const [writing, setWriting] = useState(false);
  // Leaving the page (it's kept alive, hidden) closes the sheet.
  useLayoutEffect(() => () => setWriting(false), []);
  const saved = useToast();
  const copied = useToast();
  const [copyMessage, setCopyMessage] = useState("Copied to clipboard");
  // The countdown depends on the viewer's clock, so it waits for hydration.
  const left = useSyncExternalStore(noSubscribe, () => daysLeft(new Date()), () => null);

  const share = async () => {
    const text = `${quoted(quote.text, quote.form)}\n— ${quote.author}${quote.work ? `, ${quote.work}` : ""}`;
    if (navigator.share) {
      try {
        await navigator.share({ text });
      } catch {
        // Dismissed the share sheet: nothing to do.
      }
      return;
    }
    saved.set(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopyMessage("Copied to clipboard");
    } catch {
      setCopyMessage("Couldn’t copy. Select the quote to copy it instead.");
    }
    copied.set(true);
  };

  return (
    <section className={styles.hero} aria-labelledby="week-quote-heading" data-testid="week-quote">
      <h2 id="week-quote-heading" className={`${styles.eyebrow} ${styles.heroEyebrow}`}>
        <span>Quote of the week</span>
        <span className="sr-only">, </span>
        <span className={styles.range}>{weekRange(week)}</span>
      </h2>

      <figure className={styles.heroFigure}>
        <blockquote className={styles.heroQuote} data-testid="week-quote-text">
          {quoted(quote.text, quote.form)}
        </blockquote>
        <figcaption className={styles.heroCredit} data-testid="week-quote-credit">
          {quote.author}
          {quote.work && <span className={styles.work}>, {quote.work}</span>}
        </figcaption>
      </figure>

      {quote.note && (
        <div className={styles.story} data-testid="week-quote-note">
          <h3 className={styles.storyHeading}>Behind the quote</h3>
          <p className={styles.storyText}>{quote.note}</p>
        </div>
      )}

      {quote.moods.length > 0 && (
        <p className={styles.helps} data-testid="week-quote-moods">
          <span className={styles.helpsLabel}>Helps when you feel</span>
          {quote.moods.map((m) => (
            <span key={m} className={styles.chip}>
              {MOOD_NAMES[m]}
            </span>
          ))}
        </p>
      )}

      <div className={styles.heroActions}>
        <button
          type="button"
          className={styles.primary}
          aria-haspopup="dialog"
          data-testid="week-journal"
          onClick={() => {
            saved.set(false);
            setWriting(true);
          }}
        >
          <NotebookPen size={18} strokeWidth={2.25} absoluteStrokeWidth aria-hidden="true" />
          Journal about it
        </button>
        <button
          type="button"
          className={`${styles.secondary} ${styles.iconOnly}`}
          aria-label="Share this quote"
          data-testid="week-share"
          onClick={share}
        >
          <Share2 size={20} strokeWidth={2.25} absoluteStrokeWidth aria-hidden="true" />
        </button>
      </div>

      <p className={styles.meta} data-testid="week-countdown">
        {left === null ? " " : left === 1 ? "A new quote tomorrow" : `A new quote in ${left} days`}
      </p>

      <JournalSheet
        quote={quote}
        open={writing}
        onClose={() => setWriting(false)}
        onSaved={() => {
          setWriting(false);
          copied.set(false);
          saved.set(true);
        }}
      />
      <Toast toast={saved} testId="journal-saved-toast">
        Saved to your journal
        <Link href="/journal" className={toastLinkClass}>
          View journal
        </Link>
      </Toast>
      <Toast toast={copied} testId="copied-toast">
        {copyMessage}
      </Toast>
    </section>
  );
}
