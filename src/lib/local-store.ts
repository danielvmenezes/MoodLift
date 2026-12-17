import { useSyncExternalStore } from "react";

/**
 * A JSON value in localStorage that components subscribe to. Snapshots are
 * cached by their raw string so useSyncExternalStore sees stable references,
 * and other tabs' writes arrive through the `storage` event. If storage is
 * unavailable (private mode, quota), values live in memory for the session.
 */
export function localStore<T>(key: string, empty: T, parse: (value: unknown) => T) {
  let cache: { raw: string | null; value: T } | null = null;
  let memoryOnly = false;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (memoryOnly && cache) return cache.value;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cache?.value ?? empty;
    }
    if (cache && cache.raw === raw) return cache.value;
    let value = empty;
    if (raw) {
      try {
        value = parse(JSON.parse(raw));
      } catch {
        value = empty;
      }
    }
    cache = { raw, value };
    return value;
  };

  const write = (value: T) => {
    const raw = JSON.stringify(value);
    try {
      localStorage.setItem(key, raw);
      memoryOnly = false;
    } catch {
      memoryOnly = true;
    }
    cache = { raw, value };
    listeners.forEach((listener) => listener());
  };

  /** Writes only if the value differs, so a sync with no news re-renders nothing. */
  const replace = (value: T) => {
    if (JSON.stringify(value) !== JSON.stringify(read())) write(value);
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  // The server (and the first client render) sees the empty value, so
  // hydration always matches; the stored value follows straight after.
  const useValue = () => useSyncExternalStore(subscribe, read, () => empty);

  return { read, write, replace, useValue };
}
