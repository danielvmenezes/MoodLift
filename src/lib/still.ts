import { useSyncExternalStore } from "react";
import { localStore } from "./local-store";

/**
 * "Pause moving background": stops the wave and the orb's breathing glow for
 * people who want stillness without turning on reduced motion system-wide.
 */
const store = localStore<boolean>("moodlift:still:v1", false, (value) => value === true);

export const useStill = store.useValue;
export const setStill = (still: boolean) => store.write(still);

/**
 * Whether a full-screen layer (the check-in) hides the background, so the
 * wave needn't draw. Kept in memory only: it's about what's on screen now.
 */
let covered = 0;
const coverListeners = new Set<() => void>();

export function coverBackground() {
  covered++;
  coverListeners.forEach((listener) => listener());
  return () => {
    covered--;
    coverListeners.forEach((listener) => listener());
  };
}

export function useBackgroundCovered() {
  return useSyncExternalStore(
    (listener) => {
      coverListeners.add(listener);
      return () => coverListeners.delete(listener);
    },
    () => covered > 0,
    () => false,
  );
}
