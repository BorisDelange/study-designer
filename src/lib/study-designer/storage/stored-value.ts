import { isServerMode } from "@/lib/deployment";
import { apiValue } from "./api-value";
/**
 * One kind's stored value (the author directory, the data models, the profile…), whatever
 * holds it: this browser's `localStorage` today, the server's API in server mode
 * (docs/planning/dual-mode-plan.md, step 1). Callers never touch the storage itself.
 *
 * Asynchronous in both modes, as Linkr's storage interfaces (`apps/web/src/lib/storage/`): a
 * server answers later. `current()` gives what was last read, for `useSyncExternalStore`.
 */
export interface StoredValue<T> {
  /**
   * The value as last read, or undefined until it is (always, during the server render). The
   * same object while nothing changes, so React can compare snapshots.
   */
  current(): T | undefined;
  /** Follows the value's changes: this page's writes, another tab's, later the server's. */
  subscribe(onChange: () => void): () => void;
  /** Reads the value as stored now. */
  read(): Promise<T>;
  /**
   * Replaces the value. `current()` gives it as soon as `write` returns, so a field edited
   * through the store keeps its caret (React needs the new value within the input's event).
   * Rejects when the storage refuses (quota, private browsing); `current()` then keeps the
   * stored value.
   */
  write(value: T): Promise<void>;
  /** Removes the value: the next read gives what a first visit would. */
  clear(): Promise<void>;
}

/** A kind kept under one `localStorage` key. */
export interface LocalValueOptions<T> {
  key: string;
  /** Dispatched on `window` after this tab writes, for the screens of the page to follow. */
  event: string;
  /**
   * The value of a stored text: `null` when nothing was ever stored (a first visit), `""` when
   * the browser refuses to be read (site data blocked).
   */
  parse: (raw: string | null) => T;
  /** The text to store; null removes the key (a value that is empty is not kept). */
  serialize: (value: T) => string | null;
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return "";
  }
}

/**
 * A kind in this browser's `localStorage`. Its writes happen before their promise returns, so a
 * write made while the page is hidden (`pagehide`) still lands.
 */
export function localValue<T>({ key, event, parse, serialize }: LocalValueOptions<T>): StoredValue<T> {
  let cache: { raw: string | null; value: T } | undefined;
  const current = (): T => {
    const raw = readRaw(key);
    if (!cache || cache.raw !== raw) cache = { raw, value: parse(raw) };
    return cache.value;
  };
  const changed = () => window.dispatchEvent(new Event(event));
  return {
    current: () => (typeof window === "undefined" ? undefined : current()),
    subscribe(onChange) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key || e.key === null) onChange();
      };
      window.addEventListener(event, onChange);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(event, onChange);
        window.removeEventListener("storage", onStorage);
      };
    },
    read: async () => current(),
    async write(value) {
      const raw = serialize(value);
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
      changed();
    },
    async clear() {
      try {
        localStorage.removeItem(key);
      } catch {
        // Storage blocked: nothing could have been stored.
      }
      changed();
    },
  };
}

/** A kind, as each module declares its store. */
export interface StoredValueOptions<T> extends LocalValueOptions<T> {
  /** Its name on the server: `/libraries/<kind>`, or `profile` for the account's profile. */
  kind: string;
}

/** The store of a kind for this build: the server's in server mode, this browser's otherwise. */
export function storedValue<T>(options: StoredValueOptions<T>): StoredValue<T> {
  return isServerMode() ? apiValue(options) : localValue(options);
}
