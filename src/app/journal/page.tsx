import type { Metadata } from "next";
import JournalView from "@/components/JournalView";
import SiteHeader from "@/components/SiteHeader";
import styles from "../scrolling-page.module.css";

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
          <p className={styles.subtitle}>Your reflections on the quotes that stayed with you. Stored on this device.</p>
        </div>
        <JournalView />
      </main>
    </div>
  );
}
