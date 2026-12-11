"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import styles from "./Toast.module.css";

const TOAST_MS = 4000;

/** A short message shown for a few seconds, e.g. "Saved to your journal". */
export function useToast() {
  const [shown, set] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => set(false), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  // Leaving the page (it's kept alive, hidden) dismisses it.
  useLayoutEffect(() => () => set(false), []);
  return { shown, set };
}

/** Floats just above the nav; the region is always there so it's announced. */
export function Toast({ shown, testId, children }: { shown: boolean; testId?: string; children: ReactNode }) {
  return (
    <div className={styles.region} role="status">
      {shown && (
        <p className={styles.toast} data-testid={testId}>
          {children}
        </p>
      )}
    </div>
  );
}

export const toastLinkClass = styles.link;
