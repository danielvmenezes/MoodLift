import { describe, type Level, type Mood } from "@/lib/mood";
import { LEVEL_ICONS } from "./moodIcons";
import styles from "./MoodBadge.module.css";

/** A check-in shown as its weather icon and words, e.g. "Low · Anxious". */
export default function MoodBadge({
  level,
  mood,
  size = "sm",
}: {
  level: Level;
  mood: Mood | null;
  size?: "sm" | "lg";
}) {
  const Icon = LEVEL_ICONS[level];
  return (
    <span className={`${styles.badge} ${styles[size]}`} data-level={level}>
      <Icon className={styles.icon} size={size === "lg" ? 40 : 16} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
      <span className={styles.text}>{describe(level, mood)}</span>
    </span>
  );
}
