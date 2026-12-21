import { ApiError, apiJson } from "@/lib/api/client";
import { isListById, mergeById } from "./merge";
import type { StoredValue, StoredValueOptions } from "./stored-value";

/**
 * A kind on the server (server mode): the instance's library or setting of that kind
 * (`/libraries/<kind>`), or the account's profile (`kind: "profile"`, `/auth/me`). Its document is
 * the text the browser stores client-only, as JSON, so the same `parse` reads it: a kind never
 * written reads as a first visit does (`parse(null)`), its default content.
 *
 * A write shows at once (`current()`), and is sent after a short pause, the writes made meanwhile
 * sent as one: an edit typed letter by letter is one request. It carries the revision it was
 * based on; when another author wrote since (409), a list of items with ids is merged item by item
 * (`merge.ts`) and sent again, any other value sent over theirs.
 */

interface Library {
  revision: number;
  body: unknown;
}

const PAUSE_MS = 400;
/** A page back in front reads again, at most this often. */
const REFRESH_MS = 5000;

export function apiValue<T>({ kind, event, parse, serialize }: StoredValueOptions<T>): StoredValue<T> {
  const profile = kind === "profile";
  const fromBody = (body: unknown): T => parse(body === null || body === undefined ? null : JSON.stringify(body));
  const toBody = (value: T): unknown => {
    const raw = serialize(value);
    return raw === null ? null : JSON.parse(raw);
  };

  let value: T | undefined;
  /** The value as the server holds it, as last read or written, and its revision. */
  let stored: { revision: number; value: T } | undefined;
  let loading: Promise<void> | null = null;
  let lastRead = 0;
  let pending: { resolve: () => void; reject: (e: unknown) => void }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flushing: Promise<void> = Promise.resolve();

  const changed = () => window.dispatchEvent(new Event(event));

  async function fetchStored(): Promise<{ revision: number; value: T }> {
    if (profile) {
      const me = await apiJson<{ profile: unknown }>("/auth/me");
      return { revision: 0, value: fromBody(me.profile) };
    }
    const lib = await apiJson<Library>(`/libraries/${kind}`);
    return { revision: lib.revision, value: fromBody(lib.body) };
  }

  function load(): Promise<void> {
    loading ??= fetchStored()
      .then((s) => {
        lastRead = Date.now();
        stored = s;
        // An edit not sent yet stays what the page shows.
        if (!timer && !pending.length) {
          value = s.value;
          changed();
        }
      })
      .catch((err: unknown) => console.warn(`Could not read ${kind} from the server:`, err))
      .finally(() => {
        loading = null;
      });
    return loading;
  }

  async function send(): Promise<void> {
    if (!stored) await load();
    for (let attempt = 0; attempt < 4; attempt++) {
      const mine = value as T;
      try {
        if (profile) {
          await apiJson("/auth/me/profile", { method: "PUT", json: toBody(mine) });
          stored = { revision: 0, value: mine };
        } else {
          const res = await apiJson<Library>(`/libraries/${kind}`, { method: "PUT", json: { body: toBody(mine), revision: stored?.revision ?? 0 } });
          stored = { revision: res.revision, value: mine };
        }
        return;
      } catch (err) {
        const current = err instanceof ApiError && err.code === "revision_conflict" ? (err.detail.current as Library | undefined) : undefined;
        if (!current) throw err;
        const theirs = fromBody(current.body);
        const base = stored?.value;
        stored = { revision: current.revision, value: theirs };
        // Only what was written here since is sent over theirs.
        if (value === mine) {
          value = isListById(mine) && isListById(theirs) && isListById(base) ? (mergeById(base, mine, theirs) as T) : mine;
          changed();
        }
      }
    }
    throw new ApiError(409, "revision_conflict", "Others keep writing this: try again.");
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    const waiters = pending;
    pending = [];
    flushing = flushing.then(
      () =>
        send().then(
          () => waiters.forEach((w) => w.resolve()),
          (err: unknown) => {
            // Refused: the page shows the stored value again.
            if (stored && !timer && !pending.length) {
              value = stored.value;
              changed();
            }
            waiters.forEach((w) => w.reject(err));
          },
        ),
      () => undefined,
    );
    return flushing;
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => {
      if (timer) void flush();
    });
    window.addEventListener("focus", () => {
      if (stored && Date.now() - lastRead > REFRESH_MS && !timer && !pending.length) void load();
    });
  }

  return {
    current() {
      if (typeof window === "undefined") return undefined;
      if (!stored && !loading && value === undefined) void load();
      return value;
    },
    subscribe(onChange) {
      window.addEventListener(event, onChange);
      if (!stored) void load();
      return () => window.removeEventListener(event, onChange);
    },
    async read() {
      if (timer || pending.length) return value as T;
      await load();
      return (value ?? stored?.value) as T;
    },
    write(next) {
      value = next;
      changed();
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), PAUSE_MS);
      return new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
    },
    async clear() {
      clearTimeout(timer);
      timer = undefined;
      if (profile) await apiJson("/auth/me/profile", { method: "PUT", json: {} });
      else await apiJson(`/libraries/${kind}`, { method: "DELETE" });
      stored = { revision: 0, value: parse(null) };
      value = stored.value;
      changed();
    },
  };
}
