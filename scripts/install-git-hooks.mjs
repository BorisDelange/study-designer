// Points git at the versioned hooks (scripts/git-hooks). Runs from `prepare` on
// every `npm install` / `npm ci`, CI included, so it must never fail the install.
import { execSync } from "node:child_process";
import { chmodSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hooksDir = path.join(root, "scripts", "git-hooks");

try {
  // CI runs the checks itself, and its checkout may not let git config be written.
  if (process.env.CI) process.exit(0);
  if (!existsSync(hooksDir) || !existsSync(path.join(root, ".git"))) process.exit(0);
  for (const f of readdirSync(hooksDir)) chmodSync(path.join(hooksDir, f), 0o755);
  execSync("git config core.hooksPath scripts/git-hooks", { cwd: root, stdio: "ignore" });
  console.log("✓ git hooks installed (core.hooksPath → scripts/git-hooks)");
} catch (e) {
  console.warn(`⚠ skipped git hook install: ${e.message}`);
}
