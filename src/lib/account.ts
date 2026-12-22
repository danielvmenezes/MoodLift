import type { AuthError, Session, SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { breathingSync } from "./breathing";
import { checkinsSync } from "./checkins";
import { journalSync } from "./journal";
import { practicesSync } from "./practices";
import { skipWelcome } from "./preview";
import {
  onQueued,
  ownerStore,
  pendingFor,
  pendingStore,
  queueChange,
  settle,
  type Row,
  type SyncedTable,
} from "./sync-queue";

/**
 * Accounts: signing in, and keeping this device and the account in step.
 * Pages always read the copy on this device, so they work the same online or
 * offline; a sync sends queued changes, then fetches whatever other devices
 * have saved. Without an account, people get a preview (preview.ts).
 */

const TABLES: SyncedTable[] = [journalSync, checkinsSync, breathingSync, practicesSync];
const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_MS = 30_000;
/** The longest the daily check-in waits to hear from the account. */
const SETTLE_MS = 3_000;
const PAGE = 1000;
const BATCH = 200;

// ---------- State ----------

type Account = {
  status: "loading" | "out" | "in";
  id: string | null;
  email: string | null;
  /** The last attempt to save something failed; it's still queued. */
  saveFailed: boolean;
  /** Signed out, or the first sync is over: this device is as current as it gets. */
  settled: boolean;
};

const INITIAL: Account = { status: "loading", id: null, email: null, saveFailed: false, settled: false };
let account = INITIAL;
const listeners = new Set<() => void>();

function update(change: Partial<Account>) {
  account = { ...account, ...change };
  listeners.forEach((listener) => listener());
}

export const useAccount = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => account,
    () => INITIAL,
  );

/**
 * Whether this is someone without an account; undefined until that's known.
 * A device that still holds an account's data isn't in preview, so nobody is
 * locked out because their session couldn't be renewed offline.
 */
export function usePreview(): boolean | undefined {
  const { status } = useAccount();
  const owner = ownerStore.useValue();
  if (status === "in" || owner) return false;
  return status === "out" ? true : undefined;
}

export const useHasUnsavedChanges = () => Object.keys(pendingStore.useValue()).length > 0;

/** Whether there's anything here to bring into a new account. */
export const hasDeviceData = () => ownerStore.read() === null && TABLES.some((table) => table.keys().length > 0);

// ---------- Client ----------

const AUTH_KEY = "moodlift:auth:v1";
let client: Promise<SupabaseClient> | null = null;

async function connect() {
  const { createClient } = await import("@supabase/supabase-js");
  const created = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { storageKey: AUTH_KEY, detectSessionInUrl: false },
      // sync() has its own retry; the client's would keep "Sign out" waiting.
      db: { retry: false },
      global: {
        // A stalled request would hold up every sync after it.
        fetch: (input, init) =>
          fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
      },
    },
  );
  created.auth.onAuthStateChange((_event, session) => onSession(session));
  return created;
}

/**
 * Browser only. The library is large, so it's loaded when someone has a session
 * or is about to start one, not on every visit.
 */
function db(): Promise<SupabaseClient> {
  return (client ??= connect().catch((error) => {
    client = null; // Couldn't be downloaded; the next call tries again.
    throw error;
  }));
}

/** Gets the library ready while someone fills in the form. */
export const prepareSignIn = () => void db().catch(() => {});

function hasSavedSession() {
  try {
    return localStorage.getItem(AUTH_KEY) !== null;
  } catch {
    return false;
  }
}

/** One tab at a time, so a slow fetch can't overwrite what another tab just saved. */
const exclusively = <T>(task: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request("moodlift:sync", task) as Promise<T>) : task();

// ---------- Sync ----------

/** Sends one table's queued changes. Returns false if any are still queued. */
async function push(table: SyncedTable, userId: string): Promise<boolean> {
  const pending = pendingFor(table.name);
  const onConflict = ["user_id", ...table.keyColumns].join(",");
  const supabase = await db();
  const save = (rows: Row[]) => supabase.from(table.name).upsert(rows, { onConflict });
  const saves: { key: string; row: Row }[] = [];
  let ok = true;

  for (const [key, at] of pending) {
    const row = table.toRow(key);
    if (row) {
      saves.push({ key, row: { ...row, user_id: userId } });
      continue;
    }
    const { error } = await supabase.from(table.name).delete().match({ ...table.match(key), user_id: userId });
    if (error) ok = false;
    else settle(table.name, new Map([[key, at]]));
  }

  const settleKeys = (keys: string[]) => settle(table.name, new Map(keys.map((key) => [key, pending.get(key)!])));
  for (let i = 0; i < saves.length; i += BATCH) {
    const batch = saves.slice(i, i + BATCH);
    const { error } = await save(batch.map(({ row }) => row));
    if (!error) {
      settleKeys(batch.map(({ key }) => key));
    } else if (/^2[23]/.test(error.code ?? "") && batch.length > 1) {
      // The database refused a row; save the others rather than block them.
      for (const { key, row } of batch) {
        const { error: refused } = await save([row]);
        if (refused) ok = false;
        else settleKeys([key]);
      }
    } else {
      ok = false;
    }
  }
  return ok;
}

/** Every row of one table the device should have, or null if they couldn't be read. */
async function fetchRows(table: SyncedTable, userId: string): Promise<Row[] | null> {
  const supabase = await db();
  const since = table.since?.();
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table.name).select(table.columns).eq("user_id", userId);
    if (since) query = query.gte(since.column, since.value);
    for (const column of table.keyColumns) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) return null;
    rows.push(...(data as unknown as Row[]));
    if (data.length < PAGE) return rows;
  }
}

async function isCurrent(userId: string) {
  const { data } = await (await db()).auth.getSession();
  return data.session?.user.id === userId && ownerStore.read() === userId;
}

async function syncOnce(userId: string) {
  // Another tab may have signed out, or in as someone else, while this waited.
  if (!(await isCurrent(userId))) return;
  let saved = true;
  for (const table of TABLES) saved = (await push(table, userId)) && saved;
  update({ saveFailed: !saved });

  const results = await Promise.all(TABLES.map((table) => fetchRows(table, userId)));
  if (!(await isCurrent(userId))) return;
  TABLES.forEach((table, i) => {
    const rows = results[i];
    if (rows) table.receive(rows, new Set(pendingFor(table.name).keys()));
  });
}

let running: Promise<void> | null = null;
let again = false;
let retry: ReturnType<typeof setTimeout> | undefined;

/** Syncs now, or once more after the sync in progress. */
function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  clearTimeout(retry);
  running = (async () => {
    try {
      do {
        again = false;
        const { id } = account;
        if (id) await exclusively(() => syncOnce(id));
      } while (again);
    } catch {
      update({ saveFailed: true });
    } finally {
      running = null;
      update({ settled: true });
      if (account.saveFailed && account.id) retry = setTimeout(sync, RETRY_MS);
    }
  })();
  return running;
}

/**
 * Makes this device's data the account's. Data from before signing in is
 * brought along; data left by a different account is not theirs, so it goes.
 */
function adopt(userId: string) {
  const owner = ownerStore.read();
  if (owner === userId) return;
  if (owner) {
    TABLES.forEach((table) => table.clear());
    pendingStore.write({});
  }
  ownerStore.write(userId);
  TABLES.forEach((table) => queueChange(table.name, ...table.keys()));
}

let settling: ReturnType<typeof setTimeout> | undefined;

/** Stops waiting for the first sync once it has taken too long. */
function settleInTime() {
  clearTimeout(settling);
  settling = setTimeout(() => {
    if (!account.settled) update({ settled: true });
  }, SETTLE_MS);
}

function onSession(session: Session | null) {
  if (!session) return update({ status: "out", id: null, email: null, saveFailed: false, settled: true });
  const { id, email } = session.user;
  // Also fires on every tab focus and token refresh, for the same person.
  if (account.id === id) return;
  // What the account holds isn't here yet, even if signed out was settled.
  update({ status: "in", id, email: email ?? null, settled: false });
  settleInTime();
  adopt(id);
  void sync();
}

let started = false;

/** Picks up a saved session and keeps syncing for as long as the page is open. */
export function startAccount() {
  if (started) return;
  started = true;
  onQueued(() => void sync());
  // connect() reports the saved session; without one there's nothing to load.
  const resume = () => {
    if (hasSavedSession()) void db().catch(() => {});
  };
  if (hasSavedSession()) resume();
  else onSession(null);
  // Signed in from another tab.
  window.addEventListener("storage", (event) => {
    if (event.key === AUTH_KEY) resume();
  });
  window.addEventListener("online", () => {
    resume();
    void sync();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void sync();
  });
  settleInTime();
}

// ---------- Actions ----------

export const MIN_PASSWORD = 8;
const OFFLINE = "Couldn’t connect. Check your internet and try again.";

function explain(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don’t match an account.";
    case "user_already_exists":
    case "email_exists":
      return "There’s already an account with that email. Sign in instead.";
    case "same_password":
      return "That’s already your password. Choose a new one.";
    case "weak_password":
      return "That password is too easy to guess. Try a longer one.";
    case "email_address_invalid":
    case "validation_failed":
      return "Check your email address and try again.";
    case "over_request_rate_limit":
      return "Too many tries. Wait a few minutes, then try again.";
  }
  return error.name === "AuthRetryableFetchError"
    ? OFFLINE
    : "Something went wrong. Try again in a moment.";
}

/** Returns what went wrong, or null once signed in. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const supabase = await db().catch(() => null);
  if (!supabase) return OFFLINE;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? explain(error) : null;
}

/** Returns what went wrong, or null once the account exists and is signed in. */
export async function signUp(email: string, password: string): Promise<string | null> {
  const supabase = await db().catch(() => null);
  if (!supabase) return OFFLINE;
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return explain(error);
  // Only if "Confirm email" is on in Supabase, which the app doesn't expect.
  return data.session ? null : "Check your email for a link to finish creating your account.";
}

/** Returns what went wrong, or null once the password is changed. */
export async function changePassword(current: string, next: string): Promise<string | null> {
  const supabase = await db().catch(() => null);
  if (!supabase) return OFFLINE;
  if (!account.email) return "Something went wrong. Try again in a moment.";
  // Checking the current password also starts a fresh session, which Supabase
  // asks for before a password change (if "Secure password change" is on).
  const check = await supabase.auth.signInWithPassword({ email: account.email, password: current });
  if (check.error) {
    return check.error.code === "invalid_credentials" ? "That isn’t your current password." : explain(check.error);
  }
  const { error } = await supabase.auth.updateUser({ password: next });
  return error ? explain(error) : null;
}

/** Ends the session here and takes the account's data off this device. */
async function leave() {
  // They know about accounts; don't greet them with the welcome screen.
  skipWelcome();
  // Together, so clearing this device doesn't wait on the network.
  const supabase = await db();
  await Promise.all([
    supabase.auth.signOut({ scope: "local" }),
    exclusively(async () => {
      ownerStore.write(null);
      pendingStore.write({});
      TABLES.forEach((table) => table.clear());
    }),
  ]);
}

/** Signs out, unless that would lose unsaved changes and `force` isn't set. */
export async function signOut(force = false): Promise<"done" | "unsaved"> {
  if (!force) {
    await sync();
    if (Object.keys(pendingStore.read()).length > 0) return "unsaved";
  }
  await leave();
  return "done";
}

/** Deletes the account and everything in it. Returns false if it couldn't. */
export async function deleteAccount(): Promise<boolean> {
  const { error } = await (await db()).rpc("delete_account");
  if (error) return false;
  await leave();
  return true;
}
