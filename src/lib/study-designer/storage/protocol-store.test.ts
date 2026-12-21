import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createExampleProtocol } from "../example-study";
import { STORAGE_KEY } from "../persistence";
import { localProtocolStore } from "./protocol-store";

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

describe("the protocols in localStorage", () => {
  let target: EventTarget;
  let storage: Storage;
  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    target = new EventTarget();
    vi.stubGlobal("window", target);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A `storage` event as another tab's write sends it. */
  const otherTab = (key: string | null, newValue: string | null) =>
    target.dispatchEvent(Object.assign(new Event("storage"), { key, newValue, storageArea: storage }));

  it("saves the state and loads it back; nothing stored, the protocols installed by default", async () => {
    const first = await localProtocolStore.load();
    expect(first.source).toBe("default");
    const protocol = createExampleProtocol();
    await localProtocolStore.save({ ...first.state, projects: [protocol] });
    const again = await localProtocolStore.load();
    expect(again.source).toBe("stored");
    expect(again.state.projects.map((p) => p.id)).toEqual([protocol.id]);
    expect(await localProtocolStore.storedText()).toBe(storage.getItem(STORAGE_KEY));
  });

  it("writes before its promise returns, so a save on pagehide lands", async () => {
    const { state } = await localProtocolStore.load();
    void localProtocolStore.save(state);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("rewrites the protocols from another page, and writes nothing for the same list", async () => {
    const { state } = await localProtocolStore.load();
    await localProtocolStore.save(state);
    const before = storage.getItem(STORAGE_KEY);
    await localProtocolStore.update((projects) => projects);
    expect(storage.getItem(STORAGE_KEY)).toBe(before);
    await localProtocolStore.update((projects) => projects.map((p) => ({ ...p, badges: [] })));
    expect((await localProtocolStore.readAll()).every((p) => p.badges?.length === 0)).toBe(true);
  });

  it("follows another tab's saves, each protocol read; a removed key or a cleared storage as no protocol", () => {
    const seen: string[][] = [];
    const stop = localProtocolStore.watch((theirs) => seen.push(theirs.map((p) => p.id)));
    const protocol = createExampleProtocol();
    otherTab(STORAGE_KEY, JSON.stringify({ version: 2, projects: [protocol, "not a protocol"] }));
    otherTab(STORAGE_KEY, "{not json");
    otherTab("linkr-sd-authors", "[]");
    otherTab(STORAGE_KEY, null);
    otherTab(null, null);
    stop();
    otherTab(STORAGE_KEY, null);
    expect(seen).toEqual([[protocol.id], [], []]);
  });
});
