import { localStore } from "./local-store";
import { weekKey } from "./week";

/** Box breathing: four even phases, a minute in all. */
export const PHASES = [
  { name: "in", label: "Breathe in" },
  { name: "hold-in", label: "Hold" },
  { name: "out", label: "Breathe out" },
  { name: "hold-out", label: "Hold" },
] as const;
export const PHASE_MS = 4000;
export const ROUNDS = 4;
export const SESSION_MS = PHASES.length * PHASE_MS * ROUNDS;

// ---------- Finished sessions: ISO timestamps, newest first ----------

const KEEP_DAYS = 56;
const NO_SESSIONS: string[] = [];

const sessionsStore = localStore("moodlift:breathe:v1", NO_SESSIONS, (v) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s))) : NO_SESSIONS,
);

export const useBreathSessions = sessionsStore.useValue;

export function addBreathSession(at = new Date()) {
  const cutoff = at.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  sessionsStore.write([at.toISOString(), ...sessionsStore.read().filter((s) => Date.parse(s) >= cutoff)]);
}

/** How many sessions were finished in week `week`. */
export const sessionsInWeek = (sessions: string[], week: string) =>
  sessions.filter((s) => weekKey(new Date(s)) === week).length;
