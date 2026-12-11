import { localStore } from "./local-store";

/**
 * "Pause moving background": stops the wave and the orb's breathing glow for
 * people who want stillness without turning on reduced motion system-wide.
 */
const store = localStore<boolean>("moodlift:still:v1", false, (value) => value === true);

export const useStill = store.useValue;
export const setStill = (still: boolean) => store.write(still);
