# MCP: Study Designer driven by an agent

Decided 2026-12-23, built on dev. The model is Linkr's `linkr` MCP server
(`../linkr/packages/linkr-mcp`, `docs/design/ai-agents-plan.md` §4 to §6 there): its design is
taken, and its code may be (both projects have the same author).

## Why

A protocol is a long document with many structured parts (criteria, variables, concept sets,
analyses, a template's own fields). An agent in the user's own client (Claude Code, Claude
Desktop, LibreChat beside an instance) can draft and revise those parts, search the instance's
vocabularies for concepts and read the generated SQL, while the user watches the protocol change
in the open tab.

## What, as Linkr's

- **One server, `study-designer`**, in TypeScript, in `mcp/` of this repository. It drives a
  **running instance in server mode** through its REST API. Client-only there is no server to
  drive: the MCP needs server mode.
- **The app's own logic, imported** through the `@/` alias, never rewritten: a protocol read and
  migrated as the site reads it (`readStoredProjectList`), its free texts per language
  (`protocolView` / `commitView`), its status history (`withStatusHistory`), its facets
  (`protocolFacets`), its Markdown (`exportToMarkdown`), its SQL (`generatedSql`), its template's
  fields (`readFieldValue`), the template library (`templateLibraryOf`).
- **As one user, never more.** Every call carries the user's credentials; the server re-checks
  every permission. stdio (Claude Code): `SD_API_URL` and a personal API key `SD_TOKEN` (`sdk_…`,
  Profile → API keys), or `SD_USERNAME` / `SD_PASSWORD`. HTTP (LibreChat…): each client sends its
  own key as `Authorization: Bearer sdk_…`, so each agent acts as its own user; a shared key
  (`SD_MCP_KEY`) acting with the stdio credentials is an option for a single user.
- **Annotated tools**: `readOnlyHint` on reads, `destructiveHint: false` with
  `idempotentHint` where true on writes, so a client approves reads alone and asks before a write.
  Approval lives in the client.
- **Written for a stranger**: each description says what a protocol, a section, a template field
  are. **Explicit ids**: tools take the protocol they act on; `get_context` gives the protocols the
  user has open in Study Designer now, as defaults for "this protocol".
- **Live in the open tab**: the page already polls `/protocols/revisions` every 10 s and merges a
  co-author's write section by section: an agent's write is one more co-author. Nothing new in
  the site.

## The tools (20, all listed: no gateway)

Linkr's gateway (`find_linkr_tools` and `run_linkr_*_tool`) exists for ~230 tools. Twenty fit in
a client's context: they are all listed directly. The gateway comes back if the list passes ~40.

| Kind | Tools |
|---|---|
| Context | `get_context` (the account, its role and permissions, the instance, the protocols open now), `list_protocols`, `get_protocol` (overview: identity, template, what each section holds), `read_protocol_document` (the protocol as Markdown), `get_protocol_section`, `get_protocol_format` (the document's TypeScript types), `get_template_fields` (the template's own pages and fields, with their values), `get_protocol_sql` |
| Writing | `create_protocol` (from a template of the library), `update_protocol_section` (one section replaced, checked), `set_template_fields` (values of the template's fields, checked per type), `new_ids` |
| Vocabularies | `search_concepts`, `get_concept`, `list_vocabularies`, `list_dictionary_concept_sets`, `get_dictionary_concept_set` |
| Libraries | `list_protocol_templates`, `get_library` (people, organisations, data models, cost tables, badge categories, statuses, member functions) |

**A section write** (`update_protocol_section`): the protocol is read, the section replaced in the
language given (the other language's texts kept, as the page writes them), its status history and
`updatedAt` stamped, then read back through the site's reader. If the reader drops or changes a
value the agent wrote, the write is refused with the paths in question: what the agent sends is
what is stored. Then it is sent with its revision and facets; on a revision conflict (the user
edited meanwhile) it is read again and the same replacement applied, three times at most.

## Out of reach by design (as Linkr's §6)

Members, sharing, users, roles and API keys; deleting a protocol; git (link, push); resets;
vocabulary imports; uploads. The libraries are read, not written (a later step if asked).

## Server side

One route: `GET /api/v1/protocols/open`, the protocols the caller has open now (presence of the
last 30 s), for `get_context`. Every MCP request carries `X-SD-Client: mcp`.

## Running it

- `npm run mcp` (stdio) and `npm run mcp:http` (port 3950), configured in `mcp/.env`; `npm run dev:all`
  runs the HTTP entry beside the site and the API, as Linkr's does
  (template `mcp/.env.example`); the repo's `.mcp.json` registers it for Claude Code.
- Docker: `docker/Dockerfile.mcp`, one bundled file (esbuild, `mcp/build.mjs`) in
  `node:22-alpine`; the compose service `mcp` under the profile `mcp` (both compose files),
  reached through the web container's nginx at `<base>/mcp` (502 while the profile is off). CI
  publishes the image beside the others on a tag (`$CI_REGISTRY_IMAGE/mcp:<tag>`).
- It calls the instance's API and nothing else.

## Later

- Library writes (people, organisations), with `library:edit`.
- Activity entries marked as made through the MCP (`X-SD-Client`), and a notification in the tab.
- Prompts (a guided "draft the protocol from this abstract") and skills.
- A gateway when the tools pass ~40.

## Steps

1. `mcp/`: API client, protocol read and write, tools, stdio and HTTP entries; unit tests
   (`mcp/**/*.test.ts`, with a fake API).
2. The server's `/protocols/open` route and its pytest test.
3. Docker image, compose profile, nginx location; `.mcp.json`; docs (`mcp/README.md`,
   `docs/architecture.md`, this plan's link from `docs/planning/README.md`).
