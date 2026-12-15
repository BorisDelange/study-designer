import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

export default defineConfig({
  site: "https://study-designer.interhop.org",
  integrations: [react(), sitemap()],
  devToolbar: { enabled: false },
  // The directory was the Authors page: its old addresses lead to People.
  redirects: {
    "/authors": "/people",
    "/en/authors": "/en/people",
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
        "monaco-editor/esm/vs/editor/edcore.main.js",
        "monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js",
        "monaco-editor/esm/vs/basic-languages/html/html.contribution.js",
        "monaco-editor/esm/vs/basic-languages/css/css.contribution.js",
        "monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js",
      ],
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
