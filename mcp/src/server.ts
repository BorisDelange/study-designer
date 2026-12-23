/**
 * The `study-designer` MCP server: its tools (`tools.ts`) registered on an SDK server bound to one
 * user's API client. A tool's refusal (the server's, or a check's) comes back as a tool error the
 * model reads, never as a protocol error.
 */
import { McpServer } from "@modelcontextprotocol/server";
import { ApiError, type SdApi } from "./api";
import { EditError } from "./protocol-edit";
import { TOOLS, type ToolDef } from "./tools";

export const SERVER_NAME = "study-designer";

declare const __MCP_VERSION__: string | undefined;
const VERSION = typeof __MCP_VERSION__ === "string" ? __MCP_VERSION__ : "dev";

const INSTRUCTIONS =
  "Drives a Study Designer instance (clinical research protocols aligned with OMOP) as the user whose key it holds: every change is checked by the server against that user's rights. " +
  "Call get_context first: it names the protocols the user has open. Read before writing (get_protocol, read_protocol_document, get_protocol_section); " +
  "a write replaces a whole section or sets template fields, in French or English, and the user sees it in their open tab within seconds.";

/** What a tool's result or refusal says to the model. */
export function resultText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value, null, 1);
}

export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const extra = Object.entries(err.detail).filter(([k]) => k !== "code" && k !== "message" && k !== "current");
    return `Refused by Study Designer (${err.status} ${err.code}): ${err.message}${extra.length ? ` ${JSON.stringify(Object.fromEntries(extra))}` : ""}`;
  }
  if (err instanceof EditError) return err.message;
  return err instanceof Error ? err.message : String(err);
}

export async function runTool(def: ToolDef, args: unknown, api: SdApi): Promise<{ content: { type: "text"; text: string }[]; isError?: boolean }> {
  try {
    const parsed = def.input.parse(args ?? {});
    return { content: [{ type: "text", text: resultText(await def.run(parsed, { api })) }] };
  } catch (err) {
    return { content: [{ type: "text", text: errorText(err) }], isError: true };
  }
}

export function buildServer(api: SdApi, tools: readonly ToolDef[] = TOOLS): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: VERSION }, { instructions: INSTRUCTIONS });
  for (const def of tools) {
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.input,
        annotations: {
          title: def.title,
          readOnlyHint: def.kind === "read",
          destructiveHint: false,
          ...(def.idempotent || def.kind === "read" ? { idempotentHint: true } : {}),
          openWorldHint: false,
        },
      },
      (args: unknown) => runTool(def, args, api),
    );
  }
  return server;
}
