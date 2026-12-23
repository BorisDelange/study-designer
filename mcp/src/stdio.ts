/**
 * The `study-designer` MCP server over stdio (Claude Code, Claude Desktop): one user, whose
 * credentials `mcp/.env` or the environment give (`SD_API_URL`, `SD_TOKEN` or `SD_USERNAME` /
 * `SD_PASSWORD`). stdout is the protocol's channel: diagnostics go to stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { SdApi } from "./api";
import { apiRoot, credentials, loadEnvFile } from "./env";
import { buildServer } from "./server";

loadEnvFile();
let api: SdApi;
try {
  api = new SdApi(apiRoot(), credentials());
} catch (err) {
  // No credentials yet: said once, on stderr, for the client's log (mcp/README.md says where to set them).
  console.error(`study-designer MCP: ${err instanceof Error ? err.message : err} See mcp/README.md.`);
  process.exit(1);
}
await buildServer(api).connect(new StdioServerTransport());
console.error(`study-designer MCP ready (${api.root})`);
