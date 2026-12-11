"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import styles from "./Toast.module.css";

const TOAST_MS = 5000;

/** A short message shown for a few seconds, e.g. "Saved to your journal". */
export function useToast() {
  const [shown, set] = useState(false);
  // Hovering or focusing the toast holds it, so its link can still be reached.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(() => set(false), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown, held]);
  // Leaving the page (it's kept alive, hidden) dismisses it.
  useLayoutEffect(
    () => () => {
      set(false);
      setHeld(false);
    },
    [],
  );
  return { shown, set, setHeld };
}

type ToastState = ReturnType<typeof useToast>;

/** Floats just above the nav; the region is always there so it's announced. */
export function Toast({ toast, testId, children }: { toast: ToastState; testId?: string; children: ReactNode }) {
  const { shown, setHeld } = toast;
  return (
    <div className={styles.region} role="status">
      {shown && (
        <p
          className={styles.toast}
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
