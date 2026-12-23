# `study-designer` MCP server

An MCP server that lets an agent in the user's own client (Claude Code, Claude Desktop,
LibreChat beside an instance…) drive a **running Study Designer instance in server mode**:
read and revise protocols, fill their template's fields, search the instance's vocabularies,
read the generated SQL. Plan and decisions: [`docs/planning/mcp-plan.md`](../docs/planning/mcp-plan.md),
after Linkr's `linkr` server (its design, none of its code).

- **As one user, never more.** Every call goes through the REST API with the user's credentials:
  the server re-checks each permission (a viewer's agent reads, an editor's writes the protocols
  they edit, a reserved status needs `status:restricted`…).
- **The app's own logic**, imported through `@/` from `src/lib/`: a protocol is read, migrated,
  written per language, stamped and counted exactly as the site does it.
- **Live in the open tab.** The page polls the server every 10 s and merges a co-author's change
  section by section: the agent's write appears within seconds, the user's own typing kept.
- **Annotated**: reads carry `readOnlyHint`, so a client can approve them alone and ask before a
  write. No tool deletes anything.

Client-only builds have no server: the MCP needs server mode.

## Set up

Create an API key in Study Designer (*Profile → API keys*, `sdk_…`), then:

```bash
cp mcp/.env.example mcp/.env   # SD_API_URL and SD_TOKEN (or SD_USERNAME / SD_PASSWORD)
npm run mcp                    # stdio, for a client that starts it
npm run mcp:http               # HTTP at http://127.0.0.1:3950/mcp
npm run dev:all                # the site, the API and this HTTP entry, one terminal
```

**Claude Code**: the repository's `.mcp.json` registers `study-designer` (stdio, reading
`mcp/.env`) for sessions opened here. Elsewhere:
`claude mcp add study-designer -- npx --prefix /path/to/study-designer tsx /path/to/study-designer/mcp/src/stdio.ts`
with `SD_API_URL` and `SD_TOKEN` in the environment.

**LibreChat and other HTTP clients**: each user's own key, so each agent acts as its user:

```yaml
mcpServers:
  study-designer:
    type: streamable-http
    url: https://study-designer.example.org/mcp
    headers:
      Authorization: "Bearer {{SD_API_KEY}}"
```

**Docker**: `docker compose -f docker/docker-compose.yml --profile mcp up -d --build` adds the
`mcp` service (`docker/Dockerfile.mcp`), reached through the web container at `<base>/mcp`.
`npm run mcp:build` writes the same bundle to `mcp/dist/`.

Settings (`mcp/.env` or the environment):

| Variable | |
|---|---|
| `SD_API_URL` | The instance's address (its API's, or the site's when it serves the API under `/api/v1`). |
| `SD_TOKEN` | stdio: the user's API key (`sdk_…`). Or `SD_USERNAME` and `SD_PASSWORD`. |
| `SD_MCP_PORT`, `SD_MCP_HOST` | HTTP: where it listens (`3950`, `127.0.0.1`; `0.0.0.0` in the image). |
| `SD_MCP_KEY` | HTTP, single user: a shared secret acting with `SD_TOKEN`'s user. |
| `SD_MCP_ALLOWED_ORIGINS` | HTTP: browsers' origins allowed (a request with an `Origin` is refused otherwise). |

Every request to the API carries `X-SD-Client: mcp`.

## Tools

| Kind | Tool | What it does |
|---|---|---|
| Context | `get_context` | The account, its role and permissions, the instance's version, the protocols the user has open now, the statuses. Start here. |
| | `list_protocols` | The protocols the user reads, with their role in each. |
| | `get_protocol` | One protocol at a glance: identity, template, fields filled, what each section holds. |
| | `read_protocol_document` | The whole protocol as Markdown, in French or English. |
| | `get_protocol_section` | One section as JSON: the value `update_protocol_section` replaces. |
| | `get_protocol_format` | The protocol document's TypeScript declarations (`src/lib/study-designer/types.ts`). |
| | `get_template_fields` | The template's own pages and fields: type, what each takes, value. |
| | `get_protocol_sql` | The Scripts page's SQL, generated or as edited. |
| Writing | `create_protocol` | A new protocol from a library template (the default one when none is named). |
| | `update_protocol_section` | One section replaced, in one language; refused when Study Designer would not store it as written. |
| | `set_template_fields` | Template fields set by id, each checked against its type; all or nothing. |
| | `new_ids` | Ids for new items. |
| Vocabularies | `search_concepts`, `get_concept`, `list_vocabularies` | The OMOP vocabularies imported on the instance. |
| | `list_dictionary_concept_sets`, `get_dictionary_concept_set` | Ready-made concept sets of the instance's data dictionaries. |
| Libraries | `list_protocol_templates`, `get_library` | The templates, people, organisations, data models, cost tables… read only. |

**Out of reach by design**: members and sharing, users, roles and API keys, deleting a
protocol, git, resets, vocabulary imports, uploads, library writes.

## Code

| File | |
|---|---|
| `src/stdio.ts`, `src/http.ts` | The entries: one user from `mcp/.env`; or each HTTP client's own key. |
| `src/server.ts` | The SDK server: the tools registered with their annotations; refusals as tool errors. |
| `src/tools.ts` | The tools. |
| `src/protocol-edit.ts` | A section replaced or fields set as the page does it, read back by the site's reader (pure). |
| `src/protocol-io.ts` | A protocol read and written with its revision and facets; applied again on a conflict. |
| `src/api.ts`, `src/env.ts` | The API client (key, or sign-in refreshed) and the settings. |
| `build.mjs` | The one-file bundle (esbuild) for the image. |

Tests: `mcp/src/*.test.ts`, run by `npm test` (a fake API in memory).
