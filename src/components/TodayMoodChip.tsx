"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { latestToday, useCheckins } from "@/lib/checkins";
import MoodBadge from "./MoodBadge";
import styles from "./TodayMoodChip.module.css";

/** Today's mood in the header, linking to Profile to update it. */
export default function TodayMoodChip() {
  const latest = latestToday(useCheckins());
  const pathname = usePathname();
  // Profile already shows it, large.
  if (!latest || pathname === "/profile") return null;
  return (
    <Link href="/profile" className={styles.chip} aria-label="Today’s mood, update on Profile" data-testid="mood-chip">
      <MoodBadge level={latest.level} mood={latest.mood} />
    </Link>
  );
}
