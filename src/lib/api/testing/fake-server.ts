/**
 * A server in memory for the unit tests of the API's stores: the libraries and the protocols as
 * the real one keeps them (`api/app/routes`), each with its revision and the 409 that refuses a
 * write based on an older one. `fetch` is replaced by its `fetch`.
 */

interface Row {
  revision: number;
  body: unknown;
  updatedBy: string | null;
}

export function fakeServer() {
  const libraries = new Map<string, Row>();
  const protocols = new Map<string, Row>();
  const requests: string[] = [];
  let me = "Me";

  const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const protocolOut = (id: string, r: Row) => ({ id, revision: r.revision, formatVersion: 2, visibility: "members", role: "owner", createdBy: null, updatedBy: r.updatedBy, updatedAt: "2026-12-21T00:00:00Z", body: r.body });

  async function fetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
    const url = new URL(String(input), "http://site");
    const method = (init.method ?? "GET").toUpperCase();
    const path = url.pathname.replace(/^\/api\/v1/, "");
    requests.push(`${method} ${path}`);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    let m: RegExpMatchArray | null;
    if ((m = path.match(/^\/libraries\/([\w-]+)$/))) {
      const row = libraries.get(m[1]);
      const out = () => ({ kind: m![1], revision: row?.revision ?? 0, body: row?.body ?? null });
      if (method === "GET") return json(200, out());
      if (method === "PUT") {
        if ((body.revision ?? 0) !== (row?.revision ?? 0)) return json(409, { detail: { code: "revision_conflict", current: out() } });
        const next = { revision: (row?.revision ?? 0) + 1, body: body.body, updatedBy: me };
        libraries.set(m[1], next);
        return json(200, { kind: m[1], ...next });
      }
    }
    if (path === "/protocols" && method === "GET") return json(200, [...protocols].map(([id, r]) => protocolOut(id, r)));
    if (path === "/protocols/revisions") return json(200, { revisions: Object.fromEntries([...protocols].map(([id, r]) => [id, r.revision])), present: [] });
    if ((m = path.match(/^\/protocols\/([\w-]+)$/))) {
      const id = m[1];
      const row = protocols.get(id);
      if (method === "GET") return row ? json(200, protocolOut(id, row)) : json(404, { detail: { code: "not_found" } });
      if (method === "DELETE") {
        protocols.delete(id);
        return json(204, null);
      }
      if (method === "PUT") {
        if (row && body.revision !== row.revision) return json(409, { detail: { code: "revision_conflict", current: protocolOut(id, row) } });
        const next = { revision: (row?.revision ?? 0) + 1, body: body.body, updatedBy: me };
        protocols.set(id, next);
        return json(200, protocolOut(id, next));
      }
    }
    return json(404, { detail: { code: "not_found" } });
  }

  return {
    fetch,
    libraries,
    protocols,
    requests,
    /** Another account's write, straight into the server. */
    writeAs(name: string, store: Map<string, Row>, key: string, value: unknown) {
      const row = store.get(key);
      store.set(key, { revision: (row?.revision ?? 0) + 1, body: value, updatedBy: name });
    },
    setMe(name: string) {
      me = name;
    },
  };
}
