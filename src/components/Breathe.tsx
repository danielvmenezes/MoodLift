"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PHASES, PHASE_MS, SESSION_MS, addBreathSession, sessionsInWeek, useBreathSessions } from "@/lib/breathing";
import styles from "./Week.module.css";

type Status = "idle" | "running" | "done";

/**
 * A minute of box breathing. The orb grows on the in-breath and shrinks on
 * the out-breath; one animation-frame clock drives the phases so they never
 * drift. Under reduced motion the orb stays still and only the words change.
 */
export default function Breathe({ week }: { week: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [tick, setTick] = useState({ phase: 0, seconds: PHASE_MS / 1000 });
  const sessions = sessionsInWeek(useBreathSessions(), week);
  const startRef = useRef(0);

  useEffect(() => {
    if (status !== "running") return;
    startRef.current = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const elapsed = now - startRef.current;
      if (elapsed >= SESSION_MS) {
        addBreathSession();
        setStatus("done");
        return;
      }
      const phase = Math.floor(elapsed / PHASE_MS) % PHASES.length;
      const seconds = Math.ceil((PHASE_MS - (elapsed % PHASE_MS)) / 1000);
      setTick((t) => (t.phase === phase && t.seconds === seconds ? t : { phase, seconds }));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  // Leaving the page (it's kept alive, hidden) stops a session.
  useLayoutEffect(() => () => setStatus((s) => (s === "running" ? "idle" : s)), []);

  const start = () => {
    setTick({ phase: 0, seconds: PHASE_MS / 1000 });
    setStatus("running");
  };
  const phase = PHASES[tick.phase];

  return (
    <section className={styles.card} aria-labelledby="breathe-heading" data-testid="breathe">
      <h2 id="breathe-heading" className={styles.cardHeading}>
        Breathe
      </h2>
      <p className={styles.cardLead}>A minute of box breathing: in, hold, out, hold, four seconds each.</p>

      <div className={styles.orbStage}>
        <div
          className={styles.orb}
          data-testid="breathe-orb"
          data-phase={status === "running" ? phase.name : status}
          aria-hidden="true"
        />
        <p className={styles.orbLabel} aria-live="polite" data-testid="breathe-label">
          {status === "running" && (
            <>
              <span className={styles.orbPhase}>{phase.label}</span>
              <span className={styles.orbCount} aria-hidden="true">
                {tick.seconds}
              </span>
            </>
          )}
          {status === "done" && <span className={styles.orbPhase}>Nice. One minute of calm.</span>}
          {status === "idle" && <span className={styles.orbIdle}>Ready when you are</span>}
        </p>
      </div>

      <div className={styles.breatheFoot}>
        {status === "running" ? (
          <button type="button" className={styles.secondary} onClick={() => setStatus("idle")}>
            Stop
          </button>
        ) : (
          <button type="button" className={styles.primary} onClick={start} data-testid="breathe-start">
            {status === "done" ? "Breathe again" : "Start"}
          </button>
        )}
        <p className={styles.meta} data-testid="breathe-count">
          {sessions === 0 ? "No sessions yet this week" : `${sessions} ${sessions === 1 ? "session" : "sessions"} this week`}
        </p>
      </div>
    </section>
  );
}
