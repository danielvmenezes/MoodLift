import type { Metadata } from "next";
import ProfileView from "@/components/ProfileView";
import SiteHeader from "@/components/SiteHeader";
import styles from "../scrolling-page.module.css";

export const metadata: Metadata = {
  title: "Profile · MoodLift",
};

export default function ProfilePage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={styles.intro}>
          <h1 className={styles.title}>Profile</h1>
        </div>
        <ProfileView />
      </main>
    </div>
  );
}
