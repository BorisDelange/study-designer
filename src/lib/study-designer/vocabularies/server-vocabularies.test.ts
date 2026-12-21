import { afterEach, describe, expect, it, vi } from "vitest";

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

type Answer = { status?: number; json?: unknown };

/** A server answering by `METHOD path`, and the requests it got (with their bodies' sizes). */
async function setup(answer: (method: string, url: URL, body: unknown) => Answer) {
  vi.resetModules();
  const requests: string[] = [];
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setInterval, clearInterval }));
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, "http://sd.test");
    const method = init.method ?? "GET";
    const body = init.body instanceof Blob ? init.body.size : typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push(`${method} ${url.pathname}${url.search}${typeof body === "number" ? ` (${body} B)` : ""}`);
    const a = answer(method, url, body);
    return new Response(a.json === undefined ? null : JSON.stringify(a.json), { status: a.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  const client = await import("@/lib/api/client");
  client.storeSession({ access_token: "a", refresh_token: "r", user: { id: 1, username: "admin", role: "admin", active: true, profile: {}, displayName: "Admin", hasPassword: true, createdAt: null } });
  const store = await import("./server-vocabularies");
  return { requests, store };
}

const job = (status: string, extra: object = {}) => ({ id: "j1", status, progress: { rows: 0, bytesRead: 0, totalBytes: 0 }, result: null, error: null, ...extra });

describe("the vocabularies on the server", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("searches with the query, the filters and the limit in the address", async () => {
    const { requests, store } = await setup(() => ({ json: { concepts: [], more: false } }));
    await store.searchConcepts("heart rate", { vocabularyId: ["LOINC", "SNOMED"], domainId: "Measurement", standard: "S" }, 50);
    expect(requests).toEqual(["GET /api/v1/concepts?q=heart+rate&limit=50&vocabulary=LOINC&vocabulary=SNOMED&domain=Measurement&standard=S"]);
  });

  it("uploads the files once, inspects then imports them as jobs, polled", async () => {
    let polls = 0;
    const { requests, store } = await setup((method, url) => {
      if (url.pathname.endsWith("/uploads")) return { status: 201, json: { id: "u1", chunkBytes: 4 } };
      if (url.pathname.includes("/files/")) return { json: { received: 0 } };
      if (url.pathname.endsWith("/inspect")) return { status: 202, json: job("running") };
      if (url.pathname.endsWith("/import")) return { status: 202, json: job("running") };
      if (url.pathname.endsWith("/jobs/j1")) {
        polls++;
        return { json: polls === 1 ? job("done", { result: { conceptCounts: { UCUM: 2 } } }) : polls === 2 ? job("running", { progress: { rows: 1, bytesRead: 1, totalBytes: 2 } }) : job("done", { result: [{ vocabularyId: "UCUM" }] }) };
      }
      return { status: 404, json: { detail: { code: "not_found" } } };
    });
    vi.useFakeTimers();
    const files = [new File(["0123456789"], "athena.zip")];
    const inspecting = store.inspectAthena(files);
    await vi.runAllTimersAsync();
    expect((await inspecting).conceptCounts).toEqual({ UCUM: 2 });
    const progress: number[] = [];
    const importing = store.importAthena({ files, selected: ["UCUM"], conceptCounts: { UCUM: 2 }, vocabularies: [], release: null, sourceName: "athena.zip" }, (p) => progress.push(p.rows));
    await vi.runAllTimersAsync();
    expect(await importing).toEqual([{ vocabularyId: "UCUM" }]);
    expect(progress).toContain(1);
    // In chunks of the size the server takes; the import reuses the upload.
    expect(requests.filter((r) => r.startsWith("PUT") || r.startsWith("POST"))).toEqual([
      "POST /api/v1/vocabularies/uploads",
      "PUT /api/v1/vocabularies/uploads/u1/files/0?offset=0 (4 B)",
      "PUT /api/v1/vocabularies/uploads/u1/files/0?offset=4 (4 B)",
      "PUT /api/v1/vocabularies/uploads/u1/files/0?offset=8 (2 B)",
      "POST /api/v1/vocabularies/uploads/u1/inspect",
      "POST /api/v1/vocabularies/uploads/u1/import",
    ]);
  });

  it("words a download the server refused as the browser's import does, and cancels a job", async () => {
    const { requests, store } = await setup((method, url) => {
      if (url.pathname.endsWith("/uploads")) return { status: 201, json: { id: "u1", chunkBytes: 64 } };
      if (url.pathname.includes("/files/")) return { json: { received: 0 } };
      if (url.pathname.endsWith("/inspect")) return { status: 202, json: job("error", { error: { code: "no_concept", message: "No CONCEPT" } }) };
      if (url.pathname.endsWith("/import")) return { status: 202, json: job("running") };
      if (method === "DELETE") return { status: 204 };
      return { json: job("running") };
    });
    const files = [new File(["x"], "VOCABULARY.csv")];
    await expect(store.inspectAthena(files)).rejects.toThrow("sd.vocabularies.errors.noConcept");

    vi.useFakeTimers();
    const controller = new AbortController();
    const importing = store.importAthena({ files, selected: null, conceptCounts: {}, vocabularies: [], release: null, sourceName: "x" }, () => undefined, controller.signal);
    const settled = expect(importing).rejects.toThrow("sd.vocabImport.cancelled");
    await vi.advanceTimersByTimeAsync(800);
    controller.abort();
    await vi.runAllTimersAsync();
    await settled;
    expect(requests).toContain("DELETE /api/v1/vocabularies/jobs/j1");
  });

  it("sends a dictionary whole once synced", async () => {
    const existing = [{ id: "a", dictionaryId: "d1", sourcePath: "concept_sets/1.json", set: { id: 1, name: "One" } }];
    let sent: { conceptSets: { id: string }[] } | undefined;
    const { store } = await setup((method, url, body) => {
      if (method === "GET") return { json: existing };
      sent = body as typeof sent;
      return { json: (body as { dictionary: unknown }).dictionary };
    });
    const dictionary = { id: "d1", name: "D", createdAt: "x", syncedAt: "x", conceptSetCount: 1, unitConversionCount: 0, recommendedUnitCount: 0 };
    const added = { sourcePath: "concept_sets/2.json", set: { id: 2, name: "Two" } } as never;
    const saved = await store.applyDictionarySync(dictionary, { added: [added], updated: [], removed: [], unchanged: 1 }, { conceptSets: [], unitConversions: [], recommendedUnits: [], commit: "c1" });
    expect(saved).toMatchObject({ id: "d1", commit: "c1", conceptSetCount: 2 });
    expect(sent?.conceptSets.map((s) => s.id)[0]).toBe("a");
    expect(sent?.conceptSets).toHaveLength(2);
  });
});
