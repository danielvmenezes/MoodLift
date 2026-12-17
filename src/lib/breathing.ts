import { localStore } from "./local-store";
import { queueChange, toIso, type SyncedTable } from "./sync-queue";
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

const KEEP_MS = 56 * 24 * 60 * 60 * 1000;
const NO_SESSIONS: string[] = [];

const sessionsStore = localStore("moodlift:breathe:v1", NO_SESSIONS, (v) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s))) : NO_SESSIONS,
);

export const useBreathSessions = sessionsStore.useValue;

export function addBreathSession(at = new Date()) {
  const cutoff = at.getTime() - KEEP_MS;
  sessionsStore.write([at.toISOString(), ...sessionsStore.read().filter((s) => Date.parse(s) >= cutoff)]);
  queueChange("breath_sessions", at.toISOString());
}

/** How many sessions were finished in week `week`. */
export const sessionsInWeek = (sessions: string[], week: string) =>
  sessions.filter((s) => weekKey(new Date(s)) === week).length;

export const breathingSync: SyncedTable = {
  name: "breath_sessions",
  columns: "at",
  keyColumns: ["at"],
  since: () => ({ column: "at", value: new Date(Date.now() - KEEP_MS).toISOString() }),
  keys: sessionsStore.read,
  toRow: (key) => (sessionsStore.read().includes(key) ? { at: key } : null),
  match: (key) => ({ at: key }),
  receive: (rows, pending) => {
    const kept = sessionsStore.read().filter((s) => pending.has(s));
    sessionsStore.replace([...new Set([...rows.map((r) => toIso(r.at)), ...kept])].sort().reverse());
  },
  clear: () => sessionsStore.write(NO_SESSIONS),
};
