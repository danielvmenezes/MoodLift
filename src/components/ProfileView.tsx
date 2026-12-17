"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { usePreview } from "@/lib/account";
import { lastNDays, todaysPath, useCheckins } from "@/lib/checkins";
import { describe } from "@/lib/mood";
import { setStill, useStill } from "@/lib/still";
import AccountCard from "./AccountCard";
import CheckIn from "./CheckIn";
import MoodBadge from "./MoodBadge";
import { LEVEL_ICONS } from "./moodIcons";
import styles from "./ProfileView.module.css";

const noSubscribe = () => () => {};
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

export default function ProfileView() {
  const checkins = useCheckins();
  // Check-ins are read from this browser and depend on today's date, so render
  // them only once React has taken over (tests wait for it too).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [updating, setUpdating] = useState(false);
  const still = useStill();
  const preview = usePreview();

  if (!hydrated) return <div className={styles.profile} data-testid="profile" data-hydrated="false" />;

  const path = todaysPath(checkins);
  const latest = path.at(-1) ?? null;
  const week = lastNDays(checkins, 7);

  return (
    <div className={styles.profile} data-testid="profile" data-hydrated="true">
      {/* One keyed card that moves, so signing out keeps its place for focus. */}
      {preview && <AccountCard key="account" />}

      {preview === false && (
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
      )}

      {/* Check-ins made here before accounts existed stay readable. */}
      {(preview === false || checkins.length > 0) && (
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
      )}

      {!preview && <AccountCard key="account" />}

      <section className={styles.card} aria-labelledby="support-heading">
        <h2 id="support-heading" className={styles.cardHeading}>
          Need more than a quote?
        </h2>
        <p className={styles.support}>MoodLift isn’t professional help, but there are people you can talk to.</p>
        <Link href="/support" className={styles.textLink}>
          Get support
        </Link>
      </section>

      <section className={styles.card} aria-labelledby="settings-heading">
        <h2 id="settings-heading" className={styles.cardHeading}>
          Settings
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={still}
          aria-labelledby="still-label"
          aria-describedby="still-hint"
          className={styles.setting}
          data-testid="still-switch"
          onClick={() => setStill(!still)}
        >
          <span className={styles.settingText}>
            <span id="still-label" className={styles.settingLabel}>
              Pause moving background
            </span>
            <span id="still-hint" className={styles.settingHint}>
              Holds the waves and the glow around the quote button still.
            </span>
          </span>
          <span className={styles.switch} aria-hidden="true" />
        </button>
      </section>

      <div className={styles.links}>
        <Link href="/credits" className={styles.textLink}>
          Credits and quote sources
        </Link>
      </div>

      {updating && <CheckIn mode="update" onClose={() => setUpdating(false)} />}
    </div>
  );
}
