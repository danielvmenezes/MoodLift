"use client";

import { Check, Lock } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { MOOD_NAMES } from "@/lib/mood";
import { togglePractice, usePracticeTicks, weekPractices } from "@/lib/practices";
import { weekDays } from "@/lib/week";
import styles from "./Week.module.css";

const letter = new Intl.DateTimeFormat("en-GB", { weekday: "narrow" });
const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

/**
 * One small thing a day. The day strip picks a day (today to start with);
 * past days can still be ticked off, later days stay locked until they come.
 */
export default function WeeklyPractices({ week, today }: { week: string; today: number }) {
  const practices = weekPractices(week);
  const days = weekDays(week);
  const done = usePracticeTicks(week);
  const [picked, setPicked] = useState(today);
  const practice = practices[picked];
  const locked = picked > today;
  const isDone = done.includes(picked);

  return (
    <section className={styles.card} aria-labelledby="practices-heading" data-testid="practices">
      <div className={styles.cardTop}>
        <h2 id="practices-heading" className={styles.cardHeading}>
          One small thing a day
        </h2>
        <p className={styles.meta} data-testid="practices-progress">
          {done.length} of 7 this week
        </p>
      </div>
      <div className={styles.progress} aria-hidden="true">
        <span style={{ "--progress": done.length / 7 } as CSSProperties} />
      </div>

      <div className={styles.days} role="group" aria-label="Days this week">
        {days.map((date, i) => (
          <button
            key={i}
            type="button"
            className={styles.day}
            aria-pressed={i === picked}
            aria-label={`${longDay.format(date)}${i === today ? ", today" : ""}${done.includes(i) ? ", done" : ""}${i > today ? ", locked" : ""}`}
            data-today={i === today || undefined}
            data-done={done.includes(i) || undefined}
            data-testid={`practice-day-${i}`}
            onClick={() => setPicked(i)}
          >
            <span className={styles.dayLetter}>{letter.format(date)}</span>
            <span className={styles.dayMark} aria-hidden="true">
              {done.includes(i) ? (
                <Check size={14} strokeWidth={3} />
              ) : i > today ? (
                <Lock size={12} strokeWidth={2.5} />
              ) : (
                date.getDate()
              )}
            </span>
          </button>
        ))}
      </div>

      <div className={styles.practice} data-testid="practice">
        <p className={styles.practiceDay}>
          {picked === today ? "Today" : longDay.format(days[picked])}
          <span className={styles.practiceMood}>For when you feel {MOOD_NAMES[practice.mood].toLowerCase()}</span>
        </p>
        {locked ? (
          <p className={styles.practiceLocked} data-testid="practice-locked">
            <Lock size={16} strokeWidth={2.25} aria-hidden="true" />
            Unlocks on {longDay.format(days[picked])}
          </p>
        ) : (
          <>
            <p className={styles.practiceText}>{practice.text}</p>
            <button
              type="button"
              className={styles.tile}
              aria-pressed={isDone}
              data-testid="practice-toggle"
              onClick={() => togglePractice(week, picked)}
            >
              <span className={styles.tileCheck} aria-hidden="true">
                {isDone && <Check size={16} strokeWidth={3} />}
              </span>
              {isDone ? "Done" : "Mark as done"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
