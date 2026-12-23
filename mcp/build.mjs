// The MCP server in one file (`mcp/dist/<entry>.mjs`), for the Docker image: esbuild, with Vite's
// import suffixes the site's code uses read as Vite reads them (`?raw` the file's text, `?url` no
// address: nothing served here). The bundle keeps the repository's layout (it reads
// src/lib/study-designer/types.ts and mcp/.env relative to itself).
//   node mcp/build.mjs            both entries (http, stdio)
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(readFileSync(resolve(here, "../package.json"), "utf-8"));

const viteSuffixes = {
  name: "vite-suffixes",
  setup(b) {
    b.onResolve({ filter: /\?(raw|url)$/ }, (args) => ({ path: resolve(args.resolveDir, args.path.replace(/\?(raw|url)$/, "")), namespace: args.path.endsWith("?raw") ? "raw" : "url" }));
    b.onLoad({ filter: /.*/, namespace: "raw" }, (args) => ({ contents: readFileSync(args.path, "utf-8"), loader: "text" }));
    b.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: "export default ''", loader: "js" }));
  },
};

await build({
  entryPoints: { http: resolve(here, "src/http.ts"), stdio: resolve(here, "src/stdio.ts") },
  outdir: resolve(here, "dist"),
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  tsconfig: resolve(here, "../tsconfig.json"),
  define: { __MCP_VERSION__: JSON.stringify(version), __APP_VERSION__: JSON.stringify(version) },
  // Some dependencies are CommonJS and require Node's modules.
  banner: { js: "import { createRequire as __sdRequire } from 'node:module'; const require = __sdRequire(import.meta.url);" },
  plugins: [viteSuffixes],
  logLevel: "warning",
});
console.error(`mcp/dist: http.mjs, stdio.mjs (Study Designer ${version})`);
