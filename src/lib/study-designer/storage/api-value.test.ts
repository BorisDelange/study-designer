import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServer } from "@/lib/api/testing/fake-server";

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

type Person = { id: string; name: string };

async function setup() {
  vi.resetModules();
  const server = fakeServer();
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("fetch", server.fetch);
  const client = await import("@/lib/api/client");
  client.storeSession({ access_token: "a", refresh_token: "r", user: { id: 1, username: "me", role: "editor", active: true, profile: {}, displayName: "Me", hasPassword: true, createdAt: null } });
  const { apiValue } = await import("./api-value");
  const people = apiValue<Person[]>({
    kind: "people",
    key: "unused",
    event: "test:people",
    parse: (raw) => (raw === null ? [{ id: "default", name: "Default" }] : (JSON.parse(raw) as Person[])),
    serialize: (list) => JSON.stringify(list),
  });
  return { server, people };
}

describe("a kind on the server", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reads a kind never written as a first visit does, then what was written", async () => {
    const { server, people } = await setup();
    expect(await people.read()).toEqual([{ id: "default", name: "Default" }]);
    const done = people.write([{ id: "a", name: "Ada" }]);
    await vi.advanceTimersByTimeAsync(500);
    await done;
    expect(server.libraries.get("people")).toMatchObject({ revision: 1, body: [{ id: "a", name: "Ada" }] });
  });

  it("shows a write at once, and sends the writes of one pause as one request", async () => {
    const { server, people } = await setup();
    await people.read();
    const writes = ["A", "Ad", "Ada"].map((name) => people.write([{ id: "a", name }]));
    expect(people.current()).toEqual([{ id: "a", name: "Ada" }]);
    await vi.advanceTimersByTimeAsync(500);
    await Promise.all(writes);
    expect(server.requests.filter((r) => r.startsWith("PUT"))).toHaveLength(1);
  });

  it("merges, item by item, a list another author wrote since it was read", async () => {
    const { server, people } = await setup();
    server.writeAs("Bob", server.libraries, "people", [{ id: "a", name: "Ada" }, { id: "b", name: "Bea" }]);
    await people.read();
    // Bob renames Bea and adds Cy; this page renames Ada.
    server.writeAs("Bob", server.libraries, "people", [{ id: "a", name: "Ada" }, { id: "b", name: "Beatrix" }, { id: "c", name: "Cy" }]);
    const done = people.write([{ id: "a", name: "Ada L." }, { id: "b", name: "Bea" }]);
    await vi.advanceTimersByTimeAsync(500);
    await done;
    const merged = [{ id: "a", name: "Ada L." }, { id: "b", name: "Beatrix" }, { id: "c", name: "Cy" }];
    expect(server.libraries.get("people")?.body).toEqual(merged);
    expect(people.current()).toEqual(merged);
  });
});
