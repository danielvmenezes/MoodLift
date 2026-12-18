"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { latestOn, useCheckins } from "@/lib/checkins";
import { useToday } from "@/lib/day";
import { describe } from "@/lib/mood";
import MoodBadge from "./MoodBadge";
import styles from "./TodayMoodChip.module.css";

/** Today's mood in the header, linking to Profile to update it. */
export default function TodayMoodChip() {
  const today = useToday();
  const checkins = useCheckins();
  const latest = today ? latestOn(checkins, today) : null;
  const pathname = usePathname();
  // Profile already shows it, large.
  if (!latest || pathname === "/profile") return null;
  return (
    <Link
      href="/profile"
      className={styles.chip}
      title={`${describe(latest.level, latest.mood)}. Update it on Profile`}
      data-testid="mood-chip"
    >
      <span className="sr-only">Today’s mood: </span>
      <MoodBadge level={latest.level} mood={latest.mood} />
    </Link>
  );
}
