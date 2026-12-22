import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8"));

function readCommit() {
  if (process.env.CI_COMMIT_SHORT_SHA) return process.env.CI_COMMIT_SHORT_SHA;
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

// Where the site is served: the root, or a path (an SPE serves it under /docker-<id>/). Every
// internal address goes through it (src/lib/base-path.ts); the server image is built with it.
const base = process.env.BASE_PATH && process.env.BASE_PATH !== "/" ? process.env.BASE_PATH.replace(/\/+$/, "") : undefined;

export default defineConfig({
  site: "https://study-designer.interhop.org",
  base,
  integrations: [react(), sitemap()],
  devToolbar: { enabled: false },
  // Each page is a document of its own: the one a link leads to is fetched as the pointer rests
  // on it, so that the click does not wait for the network (same origin, nothing else).
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  // The directory was the Authors page: its old addresses lead to People.
  // Astro puts the source under the base, not the destination.
  redirects: {
    "/authors": `${base ?? ""}/people`,
    "/en/authors": `${base ?? ""}/en/people`,
  },
  vite: {
    plugins: [tailwindcss()],
    // Monaco's core and its language contributions, prebundled together when the dev
    // server starts: found one by one as pages open them, they were bundled apart and
    // a contribution could register its language with another copy of the editor,
    // which then showed the SQL without highlighting.
    optimizeDeps: {
      include: [
        "@monaco-editor/react",
        "monaco-editor/editor",
        "monaco-editor/features/register.all",
        "monaco-editor/languages/definitions/sql/register",
        "monaco-editor/languages/definitions/html/register",
        "monaco-editor/languages/definitions/css/register",
        "monaco-editor/languages/definitions/markdown/register",
      ],
    },
    // Monaco's package exports its ESM modules only; its prebuilt stylesheet
    // (`sql/load-monaco.ts`) is reached by its path.
    resolve: {
      alias: [{ find: /^monaco-editor\/min\/(.*)$/, replacement: fileURLToPath(new URL("./node_modules/monaco-editor/min/$1", import.meta.url)) }],
    },
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __APP_COMMIT__: JSON.stringify(readCommit()),
    },
  },
  i18n: {
    defaultLocale: "fr",
    locales: ["fr", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
