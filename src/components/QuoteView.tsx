"use client";

import { NotebookPen, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent } from "react";
import { usePreview } from "@/lib/account";
import { useTodaysMood } from "@/lib/checkins";
import type { Mood } from "@/lib/mood";
import { PREVIEW_QUOTES, markSeen, seenToday } from "@/lib/preview";
import { fetchRandomQuotes, shuffledFallback, type Quote } from "@/lib/quotes";
import { quoted } from "@/lib/quote-marks";
import AccountPrompt from "./AccountPrompt";
import JournalSheet from "./JournalSheet";
import { Toast, toastLinkClass, useToast } from "./Toast";
import styles from "./QuoteView.module.css";

type State = {
  current: Quote | null;
  /** Every quote shown before `current`, so undo can walk back without limit. */
  history: Quote[];
  /** Quotes fetched ahead of time so a tap never waits on the network. */
  queue: Quote[];
  /** The mood the queue was fetched for; null means any quote. */
  mood: Mood | null;
};
type Action =
  | { type: "next" }
  | { type: "undo" }
  | { type: "restore"; quotes: Quote[] }
  | { type: "enqueue"; quotes: Quote[]; mood: Mood | null }
  | { type: "mood"; quotes: Quote[]; mood: Mood | null };

// Refill the queue when it runs this low, and remember this many recent ids
// so a refill doesn't bring back a quote the viewer just saw.
const REFILL_AT = 5;
const BATCH = 20;
const RECENT = 200;

function init({ initial, mood }: { initial: Quote[]; mood: Mood | null }): State {
  return { current: initial[0] ?? null, history: [], queue: initial.slice(1), mood };
}

const recentIds = (state: State) =>
  [...state.history, state.current, ...state.queue].slice(-RECENT).flatMap((q) => (q ? [q.id] : []));

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "next": {
      const [next, ...queue] = state.queue;
      if (!next) return state;
      if (!state.current) return { ...state, current: next, queue };
      return { ...state, current: next, history: [...state.history, state.current], queue };
    }
    case "undo": {
      if (state.history.length === 0) return state;
      return {
        ...state,
        current: state.history[state.history.length - 1],
        history: state.history.slice(0, -1),
        queue: state.current ? [state.current, ...state.queue] : state.queue,
      };
    }
    case "restore":
      return { ...state, current: action.quotes.at(-1) ?? null, history: action.quotes.slice(0, -1) };
    case "enqueue": {
      // A refill that was still loading when the mood changed.
      if (action.mood !== state.mood && state.queue.length > 0) return state;
      const taken = new Set([state.current, ...state.queue].map((q) => q?.id));
      const fresh = action.quotes.filter((q) => !taken.has(q.id));
      if (fresh.length === 0) return state;
      if (!state.current) return { ...state, current: fresh[0], queue: [...state.queue, ...fresh.slice(1)] };
      return { ...state, queue: [...state.queue, ...fresh] };
    }
    case "mood": {
      const { quotes, mood } = action;
      // Nothing came back (offline): keep what's here, later refills will match.
      if (quotes.length === 0) return { ...state, mood };
      // No mood to help with, so leave the quote they're reading alone.
      if (!mood) return { ...state, mood, queue: quotes };
      return {
        mood,
        current: quotes[0],
        queue: quotes.slice(1),
        // The quote on load wasn't asked for, so there's nothing to undo yet.
        history: state.history.length && state.current ? [...state.history, state.current] : [],
      };
    }
  }
}

/** Keeps the queue topped up from Supabase; falls back to bundled quotes offline. */
function useQuoteQueue(state: State, dispatch: (a: Action) => void, enabled: boolean) {
  const loading = useRef(false);
  const queued = state.queue.length;

  useEffect(() => {
    if (!enabled || queued >= REFILL_AT || loading.current) return;
    loading.current = true;
    const { mood } = state;
    fetchRandomQuotes(BATCH, { mood, exclude: recentIds(state) })
      .catch(() => [])
      .then((quotes) => dispatch({ type: "enqueue", mood, quotes: quotes.length ? quotes : shuffledFallback() }))
      .finally(() => {
        loading.current = false;
      });
    // Re-check only when the queue shrinks or grows, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, queued]);
}

/** Swaps in quotes for today's mood when a check-in changes it. */
function useMatchMood(state: State, dispatch: (a: Action) => void, enabled: boolean) {
  const mood = useTodaysMood();
  const stale = enabled && mood !== undefined && mood !== state.mood;

  useEffect(() => {
    if (!stale) return;
    let cancelled = false;
    fetchRandomQuotes(BATCH, { mood, exclude: recentIds(state) })
      .catch(() => [])
      .then((quotes) => {
        if (!cancelled) dispatch({ type: "mood", mood, quotes });
      });
    return () => {
      cancelled = true;
    };
    // Only a change of mood refetches, not every quote shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, mood]);
}

/**
 * Counts each new quote against the preview's daily limit. Past it (say, after
 * a refresh) today's quotes come back instead of a new one.
 */
function usePreviewLimit(quote: Quote | null, dispatch: (a: Action) => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !quote) return;
    const seen = seenToday();
    if (seen.some((q) => q.id === quote.id)) return;
    if (seen.length < PREVIEW_QUOTES) markSeen(quote);
    else dispatch({ type: "restore", quotes: seen });
  }, [enabled, quote, dispatch]);
}

/** Whether showing `next` would go over the preview's daily limit. */
function overLimit(next: Quote | undefined) {
  const seen = seenToday();
  return seen.length >= PREVIEW_QUOTES && !seen.some((q) => q.id === next?.id);
}

// Liquid glass "lights up" where the finger or pointer is.
function trackLight(event: PointerEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--lx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--ly", `${event.clientY - rect.top}px`);
}

// Smallest the quote may shrink to while fitting the card.
const MIN_FONT_PX = 12;

/**
 * The card has a fixed size and the credit is pinned at its foot. The quote
 * gets the space above; short quotes keep the CSS font size, long ones shrink
 * just enough to fit, so nothing on the page moves.
 */
function useFitQuote(change: unknown) {
  const cardRef = useRef<HTMLElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const quoteRef = useRef<HTMLQuoteElement>(null);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const fit = () => {
      const quote = quoteRef.current;
      const area = areaRef.current;
      if (!quote || !area) return;
      quote.style.fontSize = "";
      const max = parseFloat(getComputedStyle(quote).fontSize);
      const fits = () => quote.offsetHeight <= area.clientHeight + 1;
      if (fits()) return;

      let lo = MIN_FONT_PX;
      let hi = max;
      for (let i = 0; i < 10 && hi - lo > 0.25; i++) {
        const mid = (lo + hi) / 2;
        quote.style.fontSize = `${mid}px`;
        if (fits()) lo = mid;
        else hi = mid;
      }
      quote.style.fontSize = `${lo}px`;
    };

    fit();
    // The card's size comes from the layout, not the text, so this can't loop.
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(fit);
    return () => observer.disconnect();
  }, [change]);

  return { cardRef, areaRef, quoteRef };
}

/**
 * `initial` is a server-fetched batch: the first is shown, the rest queued.
 * `initialMood` is the mood that batch was picked for.
 * `placeholder` renders the empty card while that batch streams in.
 */
export default function QuoteView({
  initial,
  initialMood = null,
  placeholder = false,
}: {
  initial: Quote[];
  initialMood?: Mood | null;
  placeholder?: boolean;
}) {
  const [state, dispatch] = useReducer(reducer, { initial, mood: initialMood }, init);
  const { current: quote, history } = state;
  useQuoteQueue(state, dispatch, !placeholder);
  const testId = (id: string) => (placeholder ? undefined : id);
  // Every next/undo changes the history length; a new mood can swap the quote
  // without adding to it. Together they identify each change.
  const change = `${history.length}:${quote?.id}`;
  const { cardRef, areaRef, quoteRef } = useFitQuote(change);
  // Only announce quotes the person asked for, not the first one on load.
  const [announce, setAnnounce] = useState(false);
  const [writing, setWriting] = useState(false);
  const preview = usePreview() === true;
  // What they tried to do that needs an account.
  const [prompt, setPrompt] = useState<"limit" | "journal" | null>(null);
  usePreviewLimit(quote, dispatch, preview && !placeholder);
  // Never swap the quote out from under someone writing about it.
  useMatchMood(state, dispatch, !placeholder && !writing);
  // Leaving the page (it's kept alive, hidden) closes whatever is open.
  useLayoutEffect(
    () => () => {
      setWriting(false);
      setPrompt(null);
    },
    [],
  );
  const saved = useToast();
  const setSaved = saved.set;

  return (
    // The placeholder is briefly in the DOM next to the real card while it
    // streams in, so it's inert and carries no test ids.
    <div className={styles.moment} inert={placeholder} aria-hidden={placeholder || undefined}>
      <figure ref={cardRef} className={styles.card} data-testid={testId("quote-card")}>
        <div key={change} className={styles.content}>
          <div ref={areaRef} className={styles.quoteArea}>
            <blockquote
              ref={quoteRef}
              className={styles.quote}
              data-testid={testId("quote-text")}
            >
              {quote && quoted(quote.text, quote.form)}
            </blockquote>
          </div>
          <figcaption className={styles.credit} data-testid={testId("quote-credit")}>
            {quote && <span className={styles.author}>{quote.author}</span>}
            {quote?.work && (
              <span className={styles.work} title={quote.work}>
                , {quote.work}
              </span>
            )}
          </figcaption>
        </div>
        {/* The quote above is remounted per change, so announce from a region
            that stays put, and include who said it. */}
        {!placeholder && (
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {quote && announce ? `${quoted(quote.text, quote.form)} ${quote.author}` : ""}
          </p>
        )}
      </figure>

      <button
        type="button"
        className={styles.journal}
        aria-label="Journal about this quote"
        aria-haspopup="dialog"
        data-testid={testId("journal-button")}
        disabled={!quote}
        onPointerMove={trackLight}
        onPointerDown={trackLight}
        onClick={() => {
          if (preview) return setPrompt("journal");
          setSaved(false);
          setWriting(true);
        }}
      >
        <NotebookPen size={18} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
        Journal
      </button>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.undo}
          aria-label="Undo, show previous quote"
          data-testid={testId("undo-button")}
          disabled={history.length === 0}
          onPointerMove={trackLight}
          onPointerDown={trackLight}
          onClick={() => {
            setAnnounce(true);
            dispatch({ type: "undo" });
          }}
        >
          <Undo2 size={22} strokeWidth={2} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={styles.next}
          aria-label="Show another quote"
          data-testid={testId("next-quote-button")}
          onPointerMove={trackLight}
          onPointerDown={trackLight}
          onClick={() => {
            if (preview && overLimit(state.queue[0])) return setPrompt("limit");
            setAnnounce(true);
            dispatch({ type: "next" });
          }}
        >
          <span className={styles.halo} aria-hidden="true" />
          <span className={styles.press} aria-hidden="true" />
        </button>
      </div>

      {!placeholder && (
        <>
          {preview && prompt && <AccountPrompt reason={prompt} onClose={() => setPrompt(null)} />}
          <JournalSheet
            quote={quote}
            open={writing}
            onClose={() => setWriting(false)}
            onSaved={() => {
              setWriting(false);
              setSaved(true);
            }}
          />
          <Toast toast={saved} testId="journal-saved-toast">
            Saved to your journal
            <Link href="/journal" className={toastLinkClass}>
              View journal
            </Link>
          </Toast>
        </>
      )}
    </div>
  );
}
