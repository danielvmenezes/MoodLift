import { localStore } from "./local-store";

/**
 * What still has to reach the signed-in person's account. Every change is
 * saved on this device first, then its key is queued here; account.ts sends
 * the queue whenever it can, so nothing is lost offline or on a closed tab.
 *
 * Only keys are queued. When one is sent, the row is read from its store: if
 * it's there it's saved, and if it's gone it's deleted.
 */

export type TableName = "journal_entries" | "checkins" | "breath_sessions" | "practice_ticks";
export type Row = Record<string, unknown>;

/** How one kind of saved data maps to its table. Keys are unique per table. */
export type SyncedTable = {
  name: TableName;
  columns: string;
  /** The primary key's columns besides user_id. */
  keyColumns: string[];
  /** Only fetch rows from here on, for data the device doesn't keep forever. */
  since?: () => { column: string; value: string };
  keys: () => string[];
  /** The row for `key`, or null if it has been deleted here. */
  toRow: (key: string) => Row | null;
  /** The primary key columns and values for `key`. */
  match: (key: string) => Record<string, string | number>;
  /** Takes the account's rows, keeping this device's version of `pending` keys. */
  receive: (rows: Row[], pending: Set<string>) => void;
  clear: () => void;
};

/** The account this device's data belongs to; null if it's nobody's yet. */
export const ownerStore = localStore<string | null>("moodlift:owner:v1", null, (v) => (typeof v === "string" ? v : null));

/** "table/key" → when it last changed, so a change made mid-save stays queued. */
type Pending = Record<string, number>;
export const pendingStore = localStore<Pending>("moodlift:pending:v1", {}, (v) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number"))
    : {},
);

let notify = () => {};
/** Calls `listener` after each queued change. */
export function onQueued(listener: () => void) {
  notify = listener;
}

/** Queues changed rows. Does nothing while this device's data has no account. */
export function queueChange(table: TableName, ...keys: string[]) {
  if (!ownerStore.read() || keys.length === 0) return;
  const all = pendingStore.read();
  const entries = keys.map((key) => [`${table}/${key}`, Math.max(Date.now(), (all[`${table}/${key}`] ?? 0) + 1)]);
  pendingStore.write({ ...all, ...Object.fromEntries(entries) });
  notify();
}

/** The queued keys of one table, with their change stamps. */
export function pendingFor(table: TableName): Map<string, number> {
  const prefix = `${table}/`;
  return new Map(
    Object.entries(pendingStore.read()).flatMap(([id, at]) => (id.startsWith(prefix) ? [[id.slice(prefix.length), at]] : [])),
  );
}

/** Drops keys that were saved, unless they changed again in the meantime. */
export function settle(table: TableName, saved: Map<string, number>) {
  const left = Object.entries(pendingStore.read()).filter(
    ([id, at]) => !(id.startsWith(`${table}/`) && saved.get(id.slice(table.length + 1)) === at),
  );
  pendingStore.write(Object.fromEntries(left));
}

/** Text Postgres will accept: no NUL characters or halves of a cut-off emoji. */
export const cleanText = (text: string) => new TextDecoder().decode(new TextEncoder().encode(text)).replaceAll("\0", "");

/** Postgres timestamps in the form the app uses ("…Z", milliseconds). */
export const toIso = (value: unknown) => new Date(String(value)).toISOString();
