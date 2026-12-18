"use client";

import Link from "next/link";
import { sessionsInWeek, useBreathSessions } from "@/lib/breathing";
import { useCheckins } from "@/lib/checkins";
import { localDay } from "@/lib/day";
import { useJournalEntries } from "@/lib/journal";
import { describe } from "@/lib/mood";
import { usePracticeTicks } from "@/lib/practices";
import { weekDays, weekKey } from "@/lib/week";
import { LEVEL_ICONS } from "./moodIcons";
import styles from "./Week.module.css";

const letter = new Intl.DateTimeFormat("en-GB", { weekday: "narrow" });
const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long" });


/** What this week has held so far, from everything kept on this device. */
export default function WeekRecap({ week, today }: { week: string; today: number }) {
  const checkins = useCheckins();
  const entries = useJournalEntries().filter((e) => weekKey(new Date(e.createdAt)) === week).length;
  const breaths = sessionsInWeek(useBreathSessions(), week);
  const practices = usePracticeTicks(week).length;
  const days = weekDays(week).map((date) => {
    const day = localDay(date);
    return { date, checkin: checkins.find((c) => c.day === day) ?? null };
  });
  const checkedIn = days.filter((d) => d.checkin).length;
  const empty = checkedIn + entries + breaths + practices === 0;

  return (
    <section className={styles.card} aria-labelledby="recap-heading" data-testid="recap">
      <h2 id="recap-heading" className={styles.cardHeading}>
        Your week so far
      </h2>

      <ol className={styles.recapDays} aria-label="Your mood each day">
        {days.map(({ date, checkin }, i) => {
          const Icon = checkin ? LEVEL_ICONS[checkin.level] : null;
          return (
            <li
              key={i}
              className={styles.recapDay}
              data-level={checkin?.level}
              data-today={i === today || undefined}
              data-later={i > today || undefined}
            >
              <span className="sr-only">
                {`${longDay.format(date)}${i === today ? " (today)" : ""}: ${checkin ? describe(checkin.level, checkin.mood) : "no check-in"}`}
              </span>
              <span className={styles.recapIcon} aria-hidden="true">
                {Icon ? <Icon size={18} strokeWidth={2} absoluteStrokeWidth /> : <span className={styles.recapDot} />}
              </span>
              <span className={styles.dayLetter} aria-hidden="true">
                {letter.format(date)}
              </span>
            </li>
          );
        })}
      </ol>

      {empty ? (
        <p className={styles.cardLead} data-testid="recap-empty">
          Your week starts here. Check in, write in your journal or take a minute to breathe, and it’ll show up.
        </p>
      ) : (
        <ul className={styles.stats} data-testid="recap-stats">
          <li>
            <Link href="/profile" className={styles.stat} data-testid="recap-checkins">
              <strong>{checkedIn}</strong> {checkedIn === 1 ? "day" : "days"} checked in
            </Link>
          </li>
          <li>
            <Link href="/journal" className={styles.stat} data-testid="recap-entries">
              <strong>{entries}</strong> journal {entries === 1 ? "entry" : "entries"}
            </Link>
          </li>
          <li>
            <span className={styles.stat} data-testid="recap-breaths">
              <strong>{breaths}</strong> {breaths === 1 ? "minute" : "minutes"} of breathing
            </span>
          </li>
          <li>
            <span className={styles.stat} data-testid="recap-practices">
              <strong>{practices}</strong> small {practices === 1 ? "thing" : "things"} done
            </span>
          </li>
        </ul>
      )}
    </section>
  );
}
