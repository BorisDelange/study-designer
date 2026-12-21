#!/usr/bin/env node
/**
 * The server-mode stack for the journeys (playwright.config.ts, project `server`): the site built
 * for server mode under a base path (`/sd`, as an SPE serves it under /docker-<id>/) into
 * dist-server/, then the API on a new temporary data folder, serving that site too
 * (SD_STATIC_DIR). E2E_SKIP_BUILD=1 reuses dist-server/. Needs uv (https://docs.astral.sh/uv/).
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = process.env.E2E_SERVER_PORT ?? "4328";
const base = "/sd";
const out = join(root, "dist-server");

if (!process.env.E2E_SKIP_BUILD) {
  const fetched = spawnSync("node", ["scripts/fetch-default-content.mjs"], { cwd: root, stdio: "inherit" });
  if (fetched.status) process.exit(fetched.status);
  const built = spawnSync("npx", ["astro", "build", "--outDir", out], { cwd: root, stdio: "inherit", env: { ...process.env, PUBLIC_API_URL: "/", BASE_PATH: base } });
  if (built.status) process.exit(built.status);
}

const data = mkdtempSync(join(tmpdir(), "sd-e2e-"));
const api = spawn("uv", ["run", "--frozen", "uvicorn", "app.main:app_factory", "--factory", "--port", port], {
  cwd: join(root, "api"),
  stdio: "inherit",
  env: { ...process.env, SD_DATA_DIR: data, SD_STATIC_DIR: out, SD_BASE_PATH: base, SD_SECRET_KEY: "" },
});
const stop = () => {
  api.kill("SIGTERM");
  rmSync(data, { recursive: true, force: true });
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
api.on("exit", (code) => {
  rmSync(data, { recursive: true, force: true });
  process.exit(code ?? 0);
});
