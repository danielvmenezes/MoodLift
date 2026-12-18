import { useSyncExternalStore } from "react";

/** The local calendar day of `date`, "YYYY-MM-DD". */
export function localDay(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function subscribeToDay(listener: () => void) {
  // React re-renders only if the day it reads has changed.
  document.addEventListener("visibilitychange", listener);
  window.addEventListener("focus", listener);
  return () => {
    document.removeEventListener("visibilitychange", listener);
    window.removeEventListener("focus", listener);
  };
}

/**
 * Today's local day, null on the server and during hydration. Read again
 * whenever the app comes back to the front, so a tab left open overnight
 * catches up the next day (but nothing changes under someone using it at
 * midnight).
 */
export const useToday = () => useSyncExternalStore(subscribeToDay, () => localDay(), () => null);
