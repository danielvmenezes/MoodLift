import type { Metadata } from "next";
import JournalView from "@/components/JournalView";
import SiteHeader from "@/components/SiteHeader";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Journal · MoodLift",
};

export default function JournalPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={styles.intro}>
          <h1 className={styles.title}>Journal</h1>
          <p className={styles.subtitle}>A few lines for yourself. Entries stay on this device.</p>
        </div>
        <JournalView />
      </main>
    </div>
  );
}
