import type { Metadata } from "next";
import { connection } from "next/server";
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

// Which week it is depends on the request's date, so it's read at request
// time; the quote itself is cached per week.
async function QuoteOfTheWeek() {
  await connection();
  const week = weekKey(new Date());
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
