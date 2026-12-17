"use client";

import { ArrowLeft, Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { addCheckin, type Checkin } from "@/lib/checkins";
import { LEVELS, LEVEL_NAMES, MAX_REASONS, describe, isPositive, reasonsFor, toggleReason, type Level } from "@/lib/mood";
import { coverBackground } from "@/lib/still";
import { LEVEL_ICONS, REASON_ICONS } from "./moodIcons";
import styles from "./CheckIn.module.css";

// How long the "thanks" moment stays before the check-in closes itself.
const CELEBRATE_MS = 1400;

type Step = 1 | 2 | "done";

/**
 * The two-screen mood check-in: how they feel overall, then what's behind
 * it (up to two reasons). A full-screen modal <dialog>; Esc skips or cancels.
 * `daily` is the once-a-day prompt; `update` is opened from Profile. Render
 * it only while it should be open.
 */
export default function CheckIn({ mode, onClose }: { mode: "daily" | "update"; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [step, setStep] = useState<Step>(1);
  const [back, setBack] = useState(false);
  const [level, setLevel] = useState<Level | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [result, setResult] = useState<Checkin | null>(null);
  // On a rough day the last screen offers support, so it waits to be closed.
  const offerSupport = result?.level === "rough";
  // Set when Continue/Done is pressed before anything is picked.
  const [nudge, setNudge] = useState(false);

  // Mounted only while open (parents render it conditionally), so every
  // check-in starts fresh.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // It covers the whole screen, so the wave behind it can rest.
  useLayoutEffect(() => coverBackground(), []);

  // Move focus to the new screen's heading so screen readers announce it.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== "done" || offerSupport) return;
    const timer = setTimeout(onClose, CELEBRATE_MS);
    return () => clearTimeout(timer);
  }, [step, offerSupport, onClose]);

  const go = (next: Step, backwards = false) => {
    setNudge(false);
    setBack(backwards);
    setStep(next);
  };

  const pickLevel = (next: Level) => {
    // Reasons belong to a side (weighing vs helping); changing side clears them.
    if (level && isPositive(level) !== isPositive(next)) setReasons([]);
    setLevel(next);
  };

  const finish = () => {
    if (!level || reasons.length === 0) return;
    setResult(addCheckin(level, reasons));
    go("done");
  };

  const progress = step === 1 ? 1 : 2;
  const canContinue = step === 1 ? level !== null : reasons.length > 0;
  const options = level ? reasonsFor(level) : [];

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={headingId}
      data-testid="checkin"
      data-step={step}
      data-stay={offerSupport || undefined}
      // Only the user's Esc counts as skipping. Not `onClose`: the dialog is
      // also closed by this component's own cleanup (e.g. Strict Mode's extra
      // mount), which must not mark the check-in as skipped.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.frame}>
        {step !== "done" && (
          <div className={styles.top}>
            {step === 2 ? (
              <button type="button" className={styles.iconButton} aria-label="Back" onClick={() => go(1, true)}>
                <ArrowLeft size={22} strokeWidth={2.25} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={mode === "daily" ? "Close" : "Cancel"}
                onClick={onClose}
              >
                <X size={22} strokeWidth={2.25} aria-hidden="true" />
              </button>
            )}
            <div
              className={styles.progress}
              role="progressbar"
              aria-label="Check-in progress"
              aria-valuemin={1}
              aria-valuemax={2}
              aria-valuenow={progress}
              aria-valuetext={`Step ${progress} of 2`}
            >
              <span className={styles.progressFill} style={{ "--progress": progress / 2 } as CSSProperties} />
            </div>
            <button type="button" className={styles.skip} onClick={onClose}>
              {mode === "daily" ? "Skip for today" : "Cancel"}
            </button>
          </div>
        )}

        {step === 1 && (
          <section key="1" className={`${styles.screen} ${back ? styles.fromLeft : ""}`}>
            <h2 id={headingId} className={styles.heading} tabIndex={-1} data-step-heading>
              How are you feeling today?
            </h2>
            <div className={styles.levels} role="group" aria-labelledby={headingId}>
              {LEVELS.map((id) => {
                const Icon = LEVEL_ICONS[id];
                const selected = level === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    className={styles.tile}
                    data-level={id}
                    data-testid={`level-${id}`}
                    onClick={() => pickLevel(id)}
                  >
                    <span className={styles.tileIcon}>
                      <Icon size={26} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    </span>
                    <span className={styles.tileLabel}>{LEVEL_NAMES[id]}</span>
                    {selected && <Check className={styles.tick} size={20} strokeWidth={3} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 2 && level && (
          <section key="2" className={styles.screen}>
            <div className={styles.headingGroup}>
              <h2 id={headingId} className={styles.heading} tabIndex={-1} data-step-heading>
                {isPositive(level) ? "What’s helping?" : "What’s weighing on you?"}
              </h2>
              <p className={styles.hint}>Pick up to {MAX_REASONS}</p>
            </div>
            <div className={styles.reasons} role="group" aria-labelledby={headingId}>
              {options.map((reason) => {
                const Icon = REASON_ICONS[reason.id];
                const selected = reasons.includes(reason.id);
                return (
                  <button
                    key={reason.id}
                    type="button"
                    aria-pressed={selected}
                    className={`${styles.tile} ${styles.reason} ${reason.exclusive ? styles.wide : ""}`}
                    data-testid={`reason-${reason.id}`}
                    onClick={() => setReasons((picked) => toggleReason(picked, reason.id, level))}
                  >
                    {Icon && (
                      <span className={styles.tileIcon}>
                        <Icon size={24} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                      </span>
                    )}
                    <span className={styles.tileLabel}>{reason.label}</span>
                    {selected && <Check className={styles.tick} size={18} strokeWidth={3} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === "done" && result && (
          <section className={styles.done} role="status" data-testid="checkin-done">
            {(() => {
              const Icon = LEVEL_ICONS[result.level];
              return (
                <span className={styles.doneIcon} data-level={result.level}>
                  <Icon size={56} strokeWidth={2.5} absoluteStrokeWidth aria-hidden="true" />
                </span>
              );
            })()}
            <h2 id={headingId} className={styles.heading} tabIndex={-1} data-step-heading>
              Thanks for checking in
            </h2>
            <p className={styles.doneMood}>{describe(result.level, result.mood)}</p>
            {offerSupport && (
              <p className={styles.support}>
                If it feels like too much, you can{" "}
                <Link href="/support" onClick={onClose}>
                  talk to someone
                </Link>
                .
              </p>
            )}
          </section>
        )}

        {step === "done" && offerSupport && (
          <div className={styles.footer}>
            <button type="button" className={styles.continue} data-testid="checkin-close" onClick={onClose}>
              Continue
            </button>
          </div>
        )}

        {step !== "done" && (
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.continue}
              // Not `disabled`: it stays reachable, and pressing it says what's missing.
              aria-disabled={!canContinue}
              aria-describedby={`${headingId}-nudge`}
              data-testid="checkin-continue"
              onClick={() => {
                if (!canContinue) {
                  setNudge(true);
                  ref.current?.querySelector<HTMLElement>('[role="group"] button')?.focus();
                  return;
                }
                if (step === 1) go(2);
                else finish();
              }}
            >
              {step === 1 ? "Continue" : "Done"}
            </button>
            <p id={`${headingId}-nudge`} className={styles.nudge} role="status" data-testid="checkin-nudge">
              {nudge && !canContinue ? (step === 1 ? "Pick how you’re feeling to continue." : "Pick at least one to continue.") : ""}
            </p>
          </div>
        )}
      </div>
    </dialog>
  );
}
