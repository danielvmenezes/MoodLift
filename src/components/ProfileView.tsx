"use client";

import { ArrowRight } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { lastNDays, todaysPath, useCheckins } from "@/lib/checkins";
import { describe } from "@/lib/mood";
import CheckIn from "./CheckIn";
import MoodBadge from "./MoodBadge";
import { LEVEL_ICONS } from "./moodIcons";
import styles from "./ProfileView.module.css";

const noSubscribe = () => () => {};
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

export default function ProfileView() {
  const checkins = useCheckins();
  // Check-ins live in this browser and depend on today's date, so render
  // them only once React has taken over (tests wait for it too).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [updating, setUpdating] = useState(false);

  if (!hydrated) return <div className={styles.profile} data-testid="profile" data-hydrated="false" />;

  const path = todaysPath(checkins);
  const latest = path.at(-1) ?? null;
  const week = lastNDays(checkins, 7);

  return (
    <div className={styles.profile} data-testid="profile" data-hydrated="true">
      <section className={styles.card} aria-labelledby="today-heading" data-testid="profile-today">
        <h2 id="today-heading" className={styles.cardHeading}>
          Today
        </h2>
        {latest ? (
          <>
            <MoodBadge level={latest.level} mood={latest.mood} size="lg" />
            {path.length > 1 && (
              <ol className={styles.path} aria-label="How your mood changed today" data-testid="mood-path">
                {path.map((c, i) => {
                  const Icon = LEVEL_ICONS[c.level];
                  return (
                    <li key={c.id} className={styles.step} data-level={c.level}>
                      {i > 0 && <ArrowRight className={styles.arrow} size={14} strokeWidth={2.5} aria-hidden="true" />}
                      <span className={styles.stepChip}>
                        <Icon size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                        {describe(c.level, c.mood)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        ) : (
          <p className={styles.empty}>You haven’t checked in today.</p>
        )}
        <button type="button" className={styles.update} data-testid="update-mood" onClick={() => setUpdating(true)}>
          {latest ? "Check in again" : "Check in"}
        </button>
      </section>

      <section className={styles.card} aria-labelledby="week-heading">
        <h2 id="week-heading" className={styles.cardHeading}>
          Last 7 days
        </h2>
        <ol className={styles.week} data-testid="mood-week">
          {week.map(({ day, date, checkin }) => {
            const Icon = checkin ? LEVEL_ICONS[checkin.level] : null;
            const label = `${longDay.format(date)}: ${checkin ? describe(checkin.level, checkin.mood) : "no check-in"}`;
            return (
              <li
                key={day}
                className={styles.day}
                data-level={checkin?.level}
                data-day={day}
                title={label}
              >
                <span className="sr-only">{label}</span>
                <span className={styles.dayIcon} aria-hidden="true">
                  {Icon ? <Icon size={22} strokeWidth={2} absoluteStrokeWidth /> : <span className={styles.dot} />}
                </span>
                <span className={styles.dayName} aria-hidden="true">
                  {weekday.format(date)}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <p className={styles.note}>Sign-in is coming later. Your check-ins stay on this device.</p>

      {updating && <CheckIn mode="update" onClose={() => setUpdating(false)} />}
    </div>
  );
}
