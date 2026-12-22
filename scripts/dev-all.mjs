#!/usr/bin/env node
// Run the site in server mode and the API together in one terminal, each line prefixed with its
// source. Ctrl+C stops both. Linkr's dev-all, written anew; no dependency of its own.
//
// Ports: WEB_PORT (default 4321) and API_PORT (default 8000). The site is told where the API is
// (PUBLIC_API_URL), the API which origin may call it (SD_CORS_ORIGINS, in dev-api.mjs).

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webPort = process.env.WEB_PORT || "4321";
const apiPort = process.env.API_PORT || "8000";

const procs = [
  {
    label: "web",
    color: "\x1b[36m",
    cmd: "npx",
    args: ["astro", "dev", "--port", webPort],
    env: { PUBLIC_API_URL: process.env.PUBLIC_API_URL ?? `http://localhost:${apiPort}/` },
  },
  { label: "api", color: "\x1b[35m", cmd: "node", args: [path.join(repoRoot, "scripts/dev-api.mjs")], env: { API_PORT: apiPort, WEB_PORT: webPort } },
];

const children = procs.map(({ label, color, cmd, args, env }) => {
  // Each child leads its own process group, so stopping signals the whole group: killing the
  // npx or uv wrapper alone would leave astro and uvicorn, which hold the ports, running.
  const child = spawn(cmd, args, { cwd: repoRoot, env: { ...process.env, ...env }, stdio: ["inherit", "pipe", "pipe"], detached: true });
  const prefix = `${color}${label}\x1b[0m │ `;
  for (const stream of [child.stdout, child.stderr]) {
    let buffered = "";
    stream.on("data", (chunk) => {
      buffered += chunk.toString();
      const lines = buffered.split("\n");
      buffered = lines.pop() ?? "";
      for (const line of lines) process.stdout.write(prefix + line + "\n");
    });
  }
  return child;
});

console.log(`\n  Study Designer, server mode  →  http://localhost:${webPort}   (Ctrl+C to stop)`);
console.log(`  API  →  http://localhost:${apiPort}/docs\n`);

// One side stopping takes the other down: a site without its API only shows *Server unreachable*.
let stopping = false;
const stopAll = (signal = "SIGTERM") => {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, signal);
    } catch {
      // Already gone.
    }
  }
};

process.on("SIGINT", () => stopAll("SIGINT"));
process.on("SIGTERM", () => stopAll("SIGTERM"));

for (const child of children) {
  child.on("exit", (code) => {
    stopAll();
    process.exitCode = code ?? 0;
  });
}
