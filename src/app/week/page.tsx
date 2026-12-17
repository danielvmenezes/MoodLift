import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import WeekQuote from "@/components/WeekQuote";
import WeekView from "@/components/WeekView";
import { weekKey } from "@/lib/week";
import { weeklyQuote } from "@/lib/weekly-quote";
import weekStyles from "@/components/Week.module.css";
import styles from "../scrolling-page.module.css";

export const metadata: Metadata = {
  title: "This week · MoodLift",
};

// Which week it is, rechecked often enough that Monday's quote is at most an
// hour late. Cached, so the page is ready before its tab is opened.
async function currentWeek() {
  "use cache";
  cacheLife({ stale: 5 * 60, revalidate: 15 * 60, expire: 60 * 60 });
  return weekKey(new Date());
}

async function QuoteOfTheWeek() {
  const week = await currentWeek();
  return <WeekQuote quote={await weeklyQuote(week)} week={week} />;
}

export default function WeekPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={styles.intro}>
          <h1 className={styles.title}>This week</h1>
          <p className={styles.subtitle}>One quote to carry all week, and a few small things to go with it.</p>
        </div>
        <Suspense fallback={<div className={weekStyles.heroPlaceholder} aria-hidden="true" />}>
          <QuoteOfTheWeek />
        </Suspense>
        <WeekView />
      </main>
    </div>
  );
}
