import { cacheLife } from "next/cache";
import { cookies } from "next/headers";
import { Suspense } from "react";
import QuoteView from "@/components/QuoteView";
import SiteHeader from "@/components/SiteHeader";
import { MOOD_COOKIE, toMood } from "@/lib/mood";
import { fetchRandomQuotes, shuffledFallback } from "@/lib/quotes";
import styles from "./page.module.css";

/**
 * Random quotes for this visitor, matched to today's mood. Each page load gets
 * new ones, but the browser keeps the result, so the Quotes tab is loaded ahead
 * and opens at once. QuoteView fetches more, and follows mood changes, itself.
 */
async function firstQuotes() {
  "use cache: private";
  const mood = toMood((await cookies()).get(MOOD_COOKIE)?.value);
  const quotes = await fetchRandomQuotes(20, { mood }).catch(() => []);
  // Offline: at least five minutes, or it can't be loaded ahead at all.
  cacheLife({ stale: quotes.length ? 12 * 60 * 60 : 5 * 60 });
  return { mood, quotes: quotes.length ? quotes : shuffledFallback() };
}

// Streamed in after the static shell.
async function Quotes() {
  const { mood, quotes } = await firstQuotes();
  return <QuoteView initial={quotes} initialMood={mood} />;
}

export default function Home() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <h1 className={styles.srOnly}>MoodLift quotes</h1>
        <Suspense fallback={<QuoteView initial={[]} placeholder />}>
          <Quotes />
        </Suspense>
      </main>
    </div>
  );
}
