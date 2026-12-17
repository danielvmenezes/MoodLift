import { cookies } from "next/headers";
import { Suspense } from "react";
import QuoteView from "@/components/QuoteView";
import SiteHeader from "@/components/SiteHeader";
import { MOOD_COOKIE, toMood } from "@/lib/mood";
import { fetchRandomQuotes, shuffledFallback } from "@/lib/quotes";
import styles from "./page.module.css";

// Fresh random quotes per request, matched to today's mood, streamed in after the static shell.
async function Quotes() {
  const mood = toMood((await cookies()).get(MOOD_COOKIE)?.value);
  const initial = await fetchRandomQuotes(20, { mood }).catch(() => []);
  return <QuoteView initial={initial.length ? initial : shuffledFallback()} initialMood={mood} />;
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
