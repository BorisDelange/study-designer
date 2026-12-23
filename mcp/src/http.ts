/**
 * The `study-designer` MCP server over streamable HTTP (LibreChat and other clients beside an
 * instance), at `/mcp`. Each client sends its OWN Study Designer API key (`sdk_…`, Profile → API
 * keys) as `Authorization: Bearer …` or `X-API-Key: …`, and acts as that user: the key is passed to
 * the API as it came, never kept, never logged.
 *
 * Optional single-user mode: `SD_MCP_KEY`, a shared secret, acts with the stdio credentials
 * (`SD_TOKEN` or `SD_USERNAME` / `SD_PASSWORD`). A request carrying an `Origin` (a browser's) is
 * refused unless `SD_MCP_ALLOWED_ORIGINS` lists it.
 */
import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { SdApi, type Credentials } from "./api";
import { apiRoot, credentials, loadEnvFile } from "./env";
import { buildServer } from "./server";

const MAX_BODY_BYTES = 1024 * 1024;

/** The key the request presents, if any. */
export function presentedKey(headers: IncomingMessage["headers"]): string | null {
  const auth = headers.authorization;
  if (typeof auth === "string") {
    const [scheme, token] = auth.split(/\s+/, 2);
    if (scheme?.toLowerCase() === "bearer" && token) return token;
  }
  const key = headers["x-api-key"];
  return typeof key === "string" && key ? key : null;
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The credentials a presented key acts with: its own (an `sdk_` key), the shared ones (`SD_MCP_KEY`), or none. */
export function credentialsFor(key: string | null, env: NodeJS.ProcessEnv = process.env): Credentials | null {
  if (!key) return null;
  if (env.SD_MCP_KEY && sameSecret(key, env.SD_MCP_KEY)) return credentials(env);
  return key.startsWith("sdk_") ? { token: key } : null;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Error("too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function answer(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(status < 400 ? { status: message } : { error: message }));
}

export function startHttp(env: NodeJS.ProcessEnv = process.env) {
  const root = apiRoot(env);
  const allowedOrigins = new Set((env.SD_MCP_ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean));
  const handler = createMcpHandler(({ authInfo }) => {
    const creds = credentialsFor(authInfo?.token ?? null, env);
    if (!creds) throw new Error("No credentials.");
    return buildServer(new SdApi(root, creds));
  });

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname === "/health") return answer(res, 200, "ok");
      if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return answer(res, 404, "Not found: the MCP endpoint is /mcp.");
      const origin = req.headers.origin;
      if (typeof origin === "string" && !allowedOrigins.has(origin)) return answer(res, 403, "This origin may not call the MCP server.");
      const key = presentedKey(req.headers);
      if (!credentialsFor(key, env)) {
        res.setHeader("WWW-Authenticate", "Bearer");
        return answer(res, 401, "Send your Study Designer API key (sdk_…, Profile → API keys) as Authorization: Bearer.");
      }
      const body = req.method === "POST" ? await readBody(req) : undefined;
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (typeof value === "string") headers.set(name, value);
        else if (Array.isArray(value)) for (const v of value) headers.append(name, v);
      }
      const request = new Request(new URL(url.pathname + url.search, `http://${req.headers.host ?? "localhost"}`), { method: req.method, headers, body: body && body.length ? new Uint8Array(body) : undefined });
      const response = await handler.fetch(request, { authInfo: { token: key!, clientId: "study-designer", scopes: [] } });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body) return res.end();
      for await (const chunk of response.body) res.write(chunk);
      res.end();
    } catch (err) {
      if (!res.headersSent) answer(res, err instanceof Error && err.message === "too large" ? 413 : 500, err instanceof Error && err.message === "too large" ? "Request too large." : "The MCP server failed on this request.");
      else res.end();
      if (!(err instanceof Error && err.message === "too large")) console.error(err);
    }
  });
  const port = Number(env.SD_MCP_PORT || 3950);
  const host = env.SD_MCP_HOST || "127.0.0.1";
  server.listen(port, host, () => console.error(`study-designer MCP on http://${host}:${port}/mcp (API ${root})`));
  return server;
}

// Run as the entry, not when a test imports it.
if (process.argv[1] && /http\.(ts|mjs|js)$/.test(process.argv[1])) {
  loadEnvFile();
  startHttp();
}
