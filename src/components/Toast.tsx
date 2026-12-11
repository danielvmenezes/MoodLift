"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import styles from "./Toast.module.css";

const TOAST_MS = 5000;
const EXIT_MS = 150; // matches .leaving in Toast.module.css

/** A short message shown for a few seconds, e.g. "Saved to your journal". */
export function useToast() {
  const [shown, set] = useState(false);
  // Hovering or focusing the toast holds it, so its link can still be reached.
  const [held, setHeld] = useState(false);
  // After its time is up it fades out briefly before it's removed.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(() => setLeaving(true), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown, held]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      set(false);
      setLeaving(false);
    }, EXIT_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  // Leaving the page (it's kept alive, hidden) dismisses it.
  useLayoutEffect(
    () => () => {
      set(false);
      setHeld(false);
      setLeaving(false);
    },
    [],
  );
  // Showing or hiding on purpose cancels a fade in progress.
  const show = (next: boolean) => {
    setLeaving(false);
    set(next);
  };
  return { shown, leaving, set: show, setHeld };
}

type ToastState = ReturnType<typeof useToast>;

/** Floats just above the nav; the region is always there so it's announced. */
export function Toast({ toast, testId, children }: { toast: ToastState; testId?: string; children: ReactNode }) {
  const { shown, leaving, setHeld } = toast;
  return (
    <div className={styles.region} role="status">
      {shown && (
        <p
          className={`${styles.toast} ${leaving ? styles.leaving : ""}`}
          data-testid={testId}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {children}
        </p>
      )}
    </div>
  );
}

export const toastLinkClass = styles.link;
