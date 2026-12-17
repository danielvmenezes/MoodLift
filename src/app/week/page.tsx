import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import WeekQuote from "@/components/WeekQuote";
import WeekView from "@/components/WeekView";
import { malaysianWeek } from "@/lib/week";
import { weeklyQuote } from "@/lib/weekly-quote";
import weekStyles from "@/components/Week.module.css";
import styles from "../scrolling-page.module.css";

export const metadata: Metadata = {
  title: "This week · MoodLift",
};

// Which week it is in Malaysia. Cached, so the page is ready before its tab is
// opened, but never kept past Monday midnight. Five minutes is the shortest
// life Next.js will still load ahead, so that's the most it can be late.
async function currentWeek() {
  "use cache";
  const { week, secondsLeft } = malaysianWeek(new Date());
  const expire = Math.min(60 * 60, Math.max(5 * 60, secondsLeft));
  cacheLife({ stale: 5 * 60, revalidate: Math.min(15 * 60, expire - 60), expire });
  return week;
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
