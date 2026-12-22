import type { Metadata } from "next";
import JournalView, { JournalCount } from "@/components/JournalView";
import SiteHeader from "@/components/SiteHeader";
import styles from "../scrolling-page.module.css";
import journal from "./page.module.css";

export const metadata: Metadata = {
  title: "Journal · MoodLift",
};

export default function JournalPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={`${styles.intro} ${journal.intro}`}>
          <h1 className={styles.title}>Journal</h1>
          <JournalCount />
        </div>
        <JournalView />
      </main>
    </div>
  );
}
