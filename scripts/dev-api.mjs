#!/usr/bin/env node
// Run the API for development: uvicorn with reload, from api/, so its data folder is api/data/
// and api/.env is read. uv installs the environment on the first run.
//
// The port is API_PORT (default 8000); the site's origins allowed to call it, SD_CORS_ORIGINS,
// default to the dev site's on WEB_PORT (default 4321). Extra arguments go to uvicorn:
// `npm run dev:api -- --port 8123`.

import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiDir = path.join(repoRoot, "api");
const apiPort = process.env.API_PORT || "8000";
const webPort = process.env.WEB_PORT || "4321";

if (spawnSync("uv", ["--version"], { stdio: "ignore" }).error) {
  console.error("uv is needed to run the API: https://docs.astral.sh/uv/getting-started/installation/");
  process.exit(1);
}

const env = {
  ...process.env,
  SD_CORS_ORIGINS: process.env.SD_CORS_ORIGINS ?? `http://localhost:${webPort},http://127.0.0.1:${webPort}`,
};
const args = ["run", "uvicorn", "app.main:app_factory", "--factory", "--reload", "--reload-dir", "app", "--port", apiPort, ...process.argv.slice(2)];

console.log(`\n  API  →  http://localhost:${apiPort}   (interactive docs at /docs)\n`);

const child = spawn("uv", args, { cwd: apiDir, stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
