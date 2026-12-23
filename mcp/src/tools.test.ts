import { describe, expect, it } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createExampleProtocol } from "@/lib/study-designer/example-study";
import { CURRENT_VERSION } from "@/lib/study-designer/persistence";
import { protocolView } from "@/lib/study-designer/protocol-texts";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { SdApi } from "./api";
import { credentialsFor, presentedKey } from "./http";
import { buildServer, runTool } from "./server";
import { TOOLS } from "./tools";

interface Row {
  revision: number;
  role: "owner" | "editor" | "viewer";
  body: StudyProtocol;
}

/** A Study Designer API in memory: the routes the tools call, a conflict on demand. */
function fakeServer(rows: Record<string, Row>, options: { conflictOnce?: string } = {}) {
  const calls: { method: string; path: string; auth: string | null; client: string | null; body?: unknown }[] = [];
  let conflict = options.conflictOnce;
  const out = (p: Row & { id: string }) => ({ id: p.id, revision: p.revision, formatVersion: CURRENT_VERSION, visibility: "members", role: p.role, createdBy: "Ada", updatedBy: "Ada", updatedAt: "2026-12-01T00:00:00Z", body: p.body });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, auth: headers.get("authorization"), client: headers.get("x-sd-client"), body });
    if (path === "/auth/me") return json(200, { id: 1, username: "ada", role: "editor", permissions: ["protocol:create"], displayName: "Ada Lovelace", profile: { firstName: "Ada", lastName: "Lovelace" } });
    if (path === "/libraries/protocol-templates" || path === "/libraries/protocol-statuses") return json(200, { kind: path, revision: 0, body: null });
    if (path === "/protocols/open") return json(200, { protocols: [{ id: "p1", name: "IMPACT" }] });
    if (path === "/health") return json(200, { status: "ok", version: "1.0.0" });
    if (path === "/protocols" && method === "GET") return json(200, Object.entries(rows).map(([id, r]) => out({ id, ...r })));
    if (path === "/concepts") return json(200, { query: url.searchParams.get("q"), vocabularies: url.searchParams.getAll("vocabulary") });
    const m = /^\/protocols\/([^/]+)$/.exec(path);
    if (m) {
      const id = decodeURIComponent(m[1]);
      const row = rows[id];
      if (method === "GET") return row ? json(200, out({ id, ...row })) : json(404, { detail: { code: "not_found", message: "No such protocol, or it is not shared with you." } });
      if (method === "PUT") {
        if (!row) {
          rows[id] = { revision: 1, role: "owner", body: body.body };
          return json(200, out({ id, ...rows[id] }));
        }
        if (conflict === id) {
          // The user saved meanwhile: their change of the context stays, the agent's write is applied again on it.
          conflict = undefined;
          row.revision += 1;
          row.body = { ...row.body, notes: "Écrit par l'utilisateur." };
          return json(409, { detail: { code: "revision_conflict", message: "The protocol changed since this edit began.", current: out({ id, ...row }) } });
        }
        if (body.revision !== row.revision) return json(409, { detail: { code: "revision_conflict", message: "moved", current: out({ id, ...row }) } });
        row.revision += 1;
        row.body = body.body;
        return json(200, out({ id, ...row }));
      }
    }
    return json(404, { detail: { code: "not_found", message: `No route ${method} ${path}` } });
  }) as typeof fetch;
  return { api: new SdApi("http://sd.test/api/v1", { token: "sdk_test" }, fetchImpl), calls };
}

const call = (name: string, args: unknown, api: SdApi) => runTool(TOOLS.find((t) => t.name === name)!, args, api);
const text = (r: { content: { text: string }[] }) => r.content[0].text;

function example(): StudyProtocol {
  return { ...createExampleProtocol(), id: "p1" };
}

describe("the tools, against the API", () => {
  it("gives the context: the account, the protocols open, the statuses", async () => {
    const { api, calls } = fakeServer({ p1: { revision: 3, role: "owner", body: example() } });
    const result = JSON.parse(text(await call("get_context", {}, api)));
    expect(result.account).toMatchObject({ username: "ada", role: "editor" });
    expect(result.openProtocols).toEqual([{ id: "p1", acronym: "IMPACT", title: example().generalInfo.title }]);
    expect(result.statuses.map((s: { id: string }) => s.id)).toContain("draft");
    expect(calls.every((c) => c.auth === "Bearer sdk_test" && c.client === "mcp")).toBe(true);
  });

  it("replaces a section, again on the protocol as it is after a conflict", async () => {
    const rows = { p1: { revision: 3, role: "editor" as const, body: example() } };
    const { api, calls } = fakeServer(rows, { conflictOnce: "p1" });
    const result = await call("update_protocol_section", { protocol_id: "p1", section: "objectives", value: { primaryObjective: "Décrire.", secondaryObjectives: [], primaryEndpoint: "", secondaryEndpoints: [] }, language: "fr" }, api);
    expect(result.isError).toBeUndefined();
    expect(rows.p1.revision).toBe(5);
    expect(protocolView(rows.p1.body, "fr").objectives.primaryObjective).toBe("Décrire.");
    // The user's change made meanwhile is kept.
    expect(rows.p1.body.notes).toBe("Écrit par l'utilisateur.");
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts.map((p) => (p.body as { revision: number }).revision)).toEqual([3, 4]);
    expect((puts[1].body as { facets?: unknown; format_version: number }).format_version).toBe(CURRENT_VERSION);
  });

  it("returns a refusal as a tool error the model reads", async () => {
    const { api } = fakeServer({ p1: { revision: 1, role: "viewer", body: example() } });
    const read = await call("update_protocol_section", { protocol_id: "p1", section: "notes", value: "x" }, api);
    expect(read.isError).toBe(true);
    expect(text(read)).toMatch(/you do not edit it/);
    const missing = await call("get_protocol", { protocol_id: "nope" }, api);
    expect(text(missing)).toMatch(/Refused by Study Designer \(404 not_found\)/);
    const bad = await call("update_protocol_section", { protocol_id: "p1", section: "not-a-section", value: 1 }, api);
    expect(bad.isError).toBe(true);
  });

  it("creates a protocol from the default template, its acronym unique", async () => {
    const rows: Record<string, Row> = { p1: { revision: 1, role: "owner", body: example() } };
    const { api } = fakeServer(rows);
    const created = JSON.parse(text(await call("create_protocol", { acronym: "SEPSIS", title: "Sepsis en réanimation", language: "fr" }, api)));
    const body = rows[created.id].body;
    expect(body.generalInfo).toMatchObject({ acronym: "SEPSIS", title: "Sepsis en réanimation", status: "draft", version: "1.0.0" });
    expect(body.createdBy).toBe("Ada Lovelace");
    const again = await call("create_protocol", { acronym: "sepsis", title: "Autre" }, api);
    expect(text(again)).toMatch(/already named sepsis/);
  });

  it("reads a protocol as Markdown and its SQL, and passes a concept search on", async () => {
    const { api } = fakeServer({ p1: { revision: 1, role: "owner", body: example() } });
    expect(text(await call("read_protocol_document", { protocol_id: "p1", language: "en" }, api))).toMatch(/^# IMPACT/);
    const sql = JSON.parse(text(await call("get_protocol_sql", { protocol_id: "p1" }, api)));
    expect(sql.map((s: { name: string }) => s.name)).toHaveLength(3);
    expect(sql[0].sql).toMatch(/SELECT/i);
    const found = JSON.parse(text(await call("search_concepts", { query: "sepsis", vocabularies: ["SNOMED"] }, api)));
    expect(found).toEqual({ query: "sepsis", vocabularies: ["SNOMED"] });
    expect(text(await call("get_protocol_format", {}, api))).toMatch(/export interface StudyProtocol/);
  });
});

describe("the HTTP entry", () => {
  it("acts with the key each client presents, or the shared one", () => {
    expect(presentedKey({ authorization: "Bearer sdk_abc" })).toBe("sdk_abc");
    expect(presentedKey({ "x-api-key": "sdk_def" })).toBe("sdk_def");
    expect(credentialsFor("sdk_abc", {})).toEqual({ token: "sdk_abc" });
    expect(credentialsFor("not-a-key", {})).toBeNull();
    expect(credentialsFor("shared-secret", { SD_MCP_KEY: "shared-secret", SD_TOKEN: "sdk_owner" })).toMatchObject({ token: "sdk_owner" });
    expect(credentialsFor(null, {})).toBeNull();
  });

  it("lists the tools, reads apart from writes", async () => {
    const { api } = fakeServer({});
    const handler = createMcpHandler(() => buildServer(api));
    const post = (body: unknown) =>
      handler.fetch(new Request("http://localhost/mcp", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" }, body: JSON.stringify(body) }));
    const res = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    const raw = await res.text();
    const payload = JSON.parse(raw.includes("data:") ? raw.split("\n").find((l) => l.startsWith("data:"))!.slice(5) : raw);
    const tools = payload.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools).toHaveLength(TOOLS.length);
    expect(tools.find((t) => t.name === "get_protocol")?.annotations.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === "update_protocol_section")?.annotations.readOnlyHint).toBe(false);
  });
});
