import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localValue, type StoredValue } from "./stored-value";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

const KEY = "linkr-sd-test";
const EVENT = "study-designer:test-changed";

/** A list of names, kept as `{ names }`; an empty list is not kept. */
const names = (): StoredValue<string[]> =>
  localValue<string[]>({
    key: KEY,
    event: EVENT,
    parse: (raw) => (raw === null ? ["default"] : raw ? (JSON.parse(raw) as { names: string[] }).names : []),
    serialize: (list) => (list.length ? JSON.stringify({ names: list }) : null),
  });

describe("a kind kept in localStorage", () => {
  let target: EventTarget;
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    target = new EventTarget();
    vi.stubGlobal("window", target);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads what a first visit gets until something is stored, then what was written", async () => {
    const store = names();
    expect(await store.read()).toEqual(["default"]);
    await store.write(["a", "b"]);
    expect(await store.read()).toEqual(["a", "b"]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ names: ["a", "b"] });
  });

  it("gives the written value at once, before its promise settles, so a field keeps its caret", () => {
    const store = names();
    void store.write(["typed"]);
    expect(store.current()).toEqual(["typed"]);
  });

  it("keeps the same snapshot while nothing changes, and a new one once the stored text does", async () => {
    const store = names();
    await store.write(["a"]);
    const first = store.current();
    expect(store.current()).toBe(first);
    // Another tab wrote the key.
    localStorage.setItem(KEY, JSON.stringify({ names: ["b"] }));
    expect(store.current()).not.toBe(first);
    expect(store.current()).toEqual(["b"]);
  });

  it("tells this page's screens on a write or a clear, and follows another tab's writes and a cleared storage", async () => {
    const store = names();
    const onChange = vi.fn();
    const unsubscribe = store.subscribe(onChange);
    await store.write(["a"]);
    await store.clear();
    expect(onChange).toHaveBeenCalledTimes(2);
    for (const key of [KEY, null, "linkr-sd-other"]) target.dispatchEvent(Object.assign(new Event("storage"), { key }));
    expect(onChange).toHaveBeenCalledTimes(4);
    unsubscribe();
    await store.write(["b"]);
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("removes the key for a value the kind does not keep, and on clear", async () => {
    const store = names();
    await store.write(["a"]);
    await store.write([]);
    expect(localStorage.getItem(KEY)).toBeNull();
    await store.write(["a"]);
    await store.clear();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await store.read()).toEqual(["default"]);
  });

  it("rejects a write the browser refuses, and keeps the stored value", async () => {
    const store = names();
    await store.write(["kept"]);
    localStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    await expect(store.write(["lost"])).rejects.toThrow("QuotaExceededError");
    expect(store.current()).toEqual(["kept"]);
  });

  it("reads a browser that refuses to be read as the empty text, not as a first visit", async () => {
    localStorage.getItem = () => {
      throw new Error("SecurityError");
    };
    expect(await names().read()).toEqual([]);
  });
});
