import { Suspense } from "react";
import QuoteView from "@/components/QuoteView";
import SiteHeader from "@/components/SiteHeader";
import { fetchRandomQuotes, shuffledFallback } from "@/lib/quotes";
import styles from "./page.module.css";

// Fresh random quotes per request, streamed in after the static shell.
async function Quotes() {
  const initial = await fetchRandomQuotes(20).catch(() => shuffledFallback());
  return <QuoteView initial={initial.length ? initial : shuffledFallback()} />;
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
