/**
 * The MCP server's settings: the environment, completed by `mcp/.env` (gitignored; template
 * `mcp/.env.example`). A variable already set wins over the file.
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apiRootOf, type Credentials } from "./api";

/** The lines of a `.env` file as variables: `KEY=value`, `#` comments, quotes taken off. */
export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let value = m[2];
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    out[m[1]] = value;
  }
  return out;
}

export function loadEnvFile(path = fileURLToPath(new URL("../.env", import.meta.url))): void {
  if (!existsSync(path)) return;
  for (const [key, value] of Object.entries(parseEnvFile(readFileSync(path, "utf-8")))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function apiRoot(env: NodeJS.ProcessEnv = process.env): string {
  return apiRootOf(env.SD_API_URL || "http://localhost:8000");
}

export function credentials(env: NodeJS.ProcessEnv = process.env): Credentials {
  return { token: env.SD_TOKEN || undefined, username: env.SD_USERNAME || undefined, password: env.SD_PASSWORD || undefined };
}
