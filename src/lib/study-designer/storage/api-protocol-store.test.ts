import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeServer } from "@/lib/api/testing/fake-server";
import { createDefaultProtocol } from "../defaults";
import type { StudyDesignerState, StudyProtocol } from "../types";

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

async function setup(...seed: StudyProtocol[]) {
  vi.resetModules();
  const server = fakeServer();
  for (const p of seed) server.writeAs("Me", server.protocols, p.id, JSON.parse(JSON.stringify(p)));
  vi.stubGlobal("localStorage", memoryStorage());
  const target = new EventTarget();
  vi.stubGlobal("window", Object.assign(target, { setInterval, clearInterval }));
  vi.stubGlobal("fetch", server.fetch);
  const client = await import("@/lib/api/client");
  client.storeSession({ access_token: "a", refresh_token: "r", user: { id: 1, username: "me", role: "editor", active: true, profile: {}, displayName: "Me", hasPassword: true, createdAt: null } });
  const { apiProtocolStore } = await import("./api-protocol-store");
  const meta = await import("./server-protocols");
  return { server, store: apiProtocolStore, meta };
}

const state = (projects: StudyProtocol[]): StudyDesignerState => ({ projects, activeProjectId: null, activeSectionId: "summary", sidebarCollapsed: false, view: "dashboard", editMode: false });
const named = (name: string): StudyProtocol => ({ ...createDefaultProtocol(), name });

describe("the protocols on the server", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads each protocol, and sends only the ones changed since", async () => {
    const a = named("A");
    const b = named("B");
    const { server, store, meta } = await setup(a, b);
    const load = await store.load();
    expect(load.state.projects.map((p) => p.name)).toEqual(["A", "B"]);
    expect(meta.serverProtocols().meta.get(a.id)?.role).toBe("owner");
    server.requests.length = 0;
    const [la, lb] = load.state.projects;
    await store.save(state([{ ...la, name: "A2" }, lb]));
    expect(server.requests).toEqual([`PUT /protocols/${a.id}`]);
    expect(server.protocols.get(a.id)?.revision).toBe(2);
    // Nothing changed: nothing sent.
    server.requests.length = 0;
    await store.save(state([{ ...la, name: "A2" }, lb]));
    expect(server.requests).toEqual([]);
  });

  it("merges a co-author's save section by section, and says which sections both changed", async () => {
    const a = { ...named("A"), updatedAt: "2026-12-01T00:00:00.000Z" };
    const { server, store, meta } = await setup(a);
    const [mine] = (await store.load()).state.projects;
    const handed: StudyProtocol[][] = [];
    const stop = store.watch((theirs) => handed.push(theirs));
    // Bob changes the context; this page changes the objectives.
    server.writeAs("Bob", server.protocols, a.id, { ...a, context: { ...a.context, content: "Bob's" }, updatedAt: "2026-12-02T00:00:00.000Z" });
    await store.save(state([{ ...mine, objectives: { ...mine.objectives, primaryObjective: "Mine" }, updatedAt: "2026-12-03T00:00:00.000Z" }]));
    const stored = server.protocols.get(a.id)?.body as StudyProtocol;
    expect(stored.context.content).toBe("Bob's");
    expect(stored.objectives.primaryObjective).toBe("Mine");
    expect(meta.serverProtocols().notes).toEqual([]);
    // The page gets the merge, Bob's context with it: else its next save would send its own back.
    await new Promise((r) => setTimeout(r, 0));
    expect(handed.at(-1)?.[0].context.content).toBe("Bob's");
    stop();
    // Both change the context: the later one stays, and the page is told.
    server.writeAs("Bob", server.protocols, a.id, { ...stored, context: { ...stored.context, content: "Bob again" }, updatedAt: "2026-12-04T00:00:00.000Z" });
    await store.save(state([{ ...stored, context: { ...stored.context, content: "Mine again" }, updatedAt: "2026-12-05T00:00:00.000Z" }]));
    expect((server.protocols.get(a.id)?.body as StudyProtocol).context.content).toBe("Mine again");
    expect(meta.serverProtocols().notes[0]).toMatchObject({ protocolId: a.id, sections: ["context"], kept: "mine", by: "Bob" });
  });

  it("hands over what co-authors saved, and deletes a protocol removed here", async () => {
    const a = named("A");
    const b = named("B");
    const { server, store } = await setup(a, b);
    await store.load();
    const seen: string[][] = [];
    vi.useFakeTimers();
    const stop = store.watch((theirs) => seen.push(theirs.map((p) => p.name)));
    server.writeAs("Bob", server.protocols, b.id, { ...b, name: "B by Bob" });
    await vi.advanceTimersByTimeAsync(10_500);
    expect(seen.at(-1)).toEqual(["A", "B by Bob"]);
    stop();
    vi.useRealTimers();
    await store.save(state([a]));
    expect(server.protocols.has(b.id)).toBe(false);
  });
});
