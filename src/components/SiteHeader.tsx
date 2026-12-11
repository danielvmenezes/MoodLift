import TodayMoodChip from "./TodayMoodChip";
import styles from "./SiteHeader.module.css";

export default function SiteHeader() {
  return (
    <header className={styles.header}>
      <span className={styles.brand}>moodlift.</span>
      <TodayMoodChip />
    </header>
  );
}
