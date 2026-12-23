# Dual mode: client-only and server

Status: steps 1 to 10 built 2026-12-21, on `dev`; what is built is described in architecture.md
(*Persistence*, *Vocabularies*, *Server mode*) and testing.md. What differs from the design below
is listed in §0; what stays open is in §4 (after the steps) and §5 (question 11). The questions of
§5 were decided on 2026-12-21, each as its leaning. Linkr 2.4.7 (`../linkr`) was read for this on
2026-12-21.

## 0. As built: where it differs from the design

- **Libraries:** one document per kind (table `libraries`, keyed by kind, with a revision), the
  text the browser stores client-only, rather than one `entries` row per item (§3.2). On a
  conflict, a list of items with ids is merged item by item, rather than the entry reloaded (§3.4).
- **The instance's settings** (summary, organisation, catalogs) are library kinds written with
  `instance:edit`, not a table `instance_settings`. Private catalogs and their tokens are not built.
- **Default content:** bundled in the site at build time, as client-only; a kind never written
  reads as its default content. The first-run wizard offers to install the example protocols on
  the server; it installs nothing else (§3.3).
- **Files** are read by any signed-in account that has their id; the rights are those of the
  documents that name them. Orphans are removed by `POST /files/gc` (the admin), which no screen
  calls yet.
- **Polling:** one request for every protocol, `GET /protocols/revisions?open=<id>`, which also
  records the presence, rather than one per protocol (§3.4). `GET /protocols` returns the
  documents whole, not summaries (§3.5).
- **Layout of `api/app/`:** flat modules (`models.py`, `deps.py`, `security.py`,
  `permissions.py`, `vocabularies.py`…) and `routes/`, not the subpackages of §3.8.
- **One process:** the vocabulary import jobs, and the uploads they read, are kept in the server's
  memory, so the API runs as one process (§2's last lesson does not hold for them). The rest keeps
  no state in memory.
- **Vocabularies:** CONCEPT and VOCABULARY only, as client-only; relationships, ancestors and
  synonyms are not imported yet, and `GET /concepts/{id}` gives the concept alone (§3.9). Each
  vocabulary is `vocabularies/concept/v-<hash of its id>.parquet`. Data dictionaries: the site
  still reads the repository or ZIP and sends the dictionary whole.
- **The server calls nothing outside** yet: git and private catalogs are not built, so there is no
  `SD_GIT_ALLOWED_HOSTS` (§3.6).
- **Security:** the ZIP guard on the server is the vocabulary import's; an archive is still read
  in the browser and its protocols sent one by one, so there is no archive upload (§3.1, §3.7).
- **Images:** published by CI on a tag to the project's registry (`$CI_REGISTRY_IMAGE/web:<tag>`,
  `/api:<tag>`); their public names wait for question 11.
- **Not tested here:** the Docker images were not built on the machine they were written on (no
  Docker there); the compose files and nginx's configuration are untested.

## 1. Goal

One codebase, two deployments of the same site:

- **client-only**, as today: a static site with no account, where everything stays in the
  browser. For demos, teaching and a single author. It must never break, and its storage keys
  and files stay as they are.
- **server**: protocols, libraries and files stored on a server, with accounts. It allows
  several devices and several authors per protocol, and an instance of a hospital's own next to
  its data warehouse (Linkr's SPE). Git, private catalogs and a link to Linkr come with it.

Both modes read and write the same files: the protocol backup, the archive, and each page's
export. A user moves from one mode to the other with the archive of *Versioning & export*,
which is already built.

## 2. What Linkr does, and what to take from it

| Linkr (`../linkr`) | Take for Study Designer |
|---|---|
| **The mode is a build-time switch.** `isServerMode()` is `!!VITE_API_URL` (`apps/web/src/lib/api-client.ts`). `VITE_API_URL=/` gives relative `/api/v1/…` calls, so no backend address is baked into the bundle. | **Yes.** The switch already exists: `lib/deployment.ts`, `PUBLIC_API_URL`. Use relative URLs as well. |
| **Storage sits behind one interface per entity** (`lib/storage/index.ts`). It is asynchronous in both modes. `idb-storage.ts` and `api-storage.ts` implement it, and `initStorage()` picks one at boot. In server mode IndexedDB is never opened, and stores that exist only in the browser are no-ops. | **Yes.** In server mode no protocol or library is read from `localStorage`. |
| **FastAPI, SQLAlchemy 2, Alembic.** SQLite is the default, PostgreSQL is an option (`LINKR_DATABASE_URL`). The data folder (`LINKR_DATA_DIR`) holds `linkr.db`, files stored by hash (`_files/<sha256>`) and one git repository per entity. | **Yes,** with the same layout. |
| **Tables per entity.** Nested or bilingual fields go in JSON columns (`PortableJSON`, deliberately not JSONB, which reorders keys). | **One JSON document per protocol or entry,** in a `PortableJSON` column, with a few envelope columns. See §3.2. |
| **The export is built twice,** in TypeScript and in Python, with golden tests on both sides. Linkr's docs call this "the most frequently recurring defect class". | **No.** The format logic stays in TypeScript only, and the server does not read documents. See §3.1. |
| **Accounts:** local, bcrypt, JWT access and refresh tokens in `localStorage`, sent as `Authorization: Bearer` (so no CSRF). SSO through a trusted header behind a proxy secret. A first-run wizard (`/setup/status`, `/setup/initialize`, optional `LINKR_SETUP_TOKEN`). API keys (`lnk_…`, stored hashed). | **Yes,** copied. OIDC later. |
| **Roles in code** (`core/permissions.py`, `resource:action` catalogues, system roles, `admin` sees everything). Workspace members, with project members as an override. The server enforces them; the UI only hides what a role cannot do. | **Yes,** one level lower: the instance stands where Linkr's workspace does, and the protocol where Linkr's project does. |
| **No optimistic locking,** last writer wins. Collaboration goes through git's three-way pull. | **No.** Study Designer saves a whole protocol every 300 ms, so last writer wins would lose a co-author's edits without a word. A revision check is in the first version. See §3.4. |
| **Git on the server:** one repository per entity, tokens per user and host sealed with AES-256-GCM (`core/crypto.py`), an SSRF guard (`LINKR_GIT_ALLOWED_HOSTS`). | **Yes,** in step 8. The tree pushed is the one the client builds (`archive.ts`). |
| **Security:** explicit CORS origins, a body limit checked before parsing, ZIP guards, security headers, a refusal of the example secret, an audit log in JSONL with a hash chain. No rate limiting: Linkr leaves that to the SPE gateway. | **Yes,** with a lighter audit, since Study Designer holds no patient data. See §3.7. |
| **Docker:** a web image (Node build, then nginx, `ARG BASE_PATH`), an API image, a compose file and its hub variant with pinned tags, images published by CI on a tag. | **Yes,** without R or the MCP image. |
| **Tests:** pytest in `apps/api/tests`, an isolated data folder per test, httpx `ASGITransport`. Playwright projects `client`, `server-setup` and `server`, the latter enabled by `E2E_SERVER_URL`. Linkr's CI runs no tests. | **Yes,** but CI keeps running the tests, the API's included. |

Linkr's own lessons, to avoid repeating:

- Its storage was moved to the API entity by entity, with IndexedDB as a fallback. The leftovers
  had to be cleaned up later (a purge of stale IndexedDB, a service worker to unregister). Here,
  each kind moves whole.
- Long requests died at the gateway's timeout. Nothing here is long, except an import of a large
  archive and a git clone. Those answer `202` and are polled, as Linkr's `core/deferred.py` does.
- Data was validated on save, but import, pull and seed bypass the save. Here, the client
  already checks every protocol it reads (`protocol-shape.ts`), whatever it comes from.
- A single worker was assumed (its notification hub, its audit chain). Here, nothing is kept in
  the process's memory, so several workers stay possible.

## 3. Design

### 3.1 The server stores documents it does not read

Study Designer's format is TypeScript: `migrateProject`, `protocol-shape.ts`, `fillMissingFields`,
the archive and every export. The client already checks and migrates everything it reads. So the
server is a store of documents with accounts, rights, revisions and files. Beyond an envelope, it
does not interpret what it stores:

- **On write,** the server checks the envelope (id, lineage, format `version`), the size, that
  the body is JSON, and the rights.
- **On read,** the client runs the same readers as for a file (`readStoredProjectList`). A
  protocol it cannot read is shown as such and is never overwritten, which the revision check
  enforces.
- **Every computation stays in the browser,** in both modes: the SQL, Word, PDF, Excel and
  Markdown exports, the report, the sample size, the budget and the archive. No Python twin, no
  golden tests on two sides, and no root `VERSION` file needed. The format versions
  (`CURRENT_VERSION`, `ARCHIVE_VERSION`) stay in the code that reads them. The server has its own
  version (`pyproject.toml`), shown in `/health` next to the site's (`package.json`).
- **Two exceptions,** where the server reads a tree because it acts on it: git (step 8: it
  commits the tree the client built, and returns the tree it pulled for the client to read), and
  the import of an archive too large for the browser to send in one go (chunked upload, as
  Linkr's `routes/uploads.py`).

### 3.2 What moves to the server

| Today (client-only) | Server mode | Scope |
|---|---|---|
| Protocols, `localStorage` `linkr-study-designer` (the whole state) | table `protocols`: one row per protocol. Envelope: `id`, `lineage_id`, `acronym`, `format_version`, `revision`, `updated_at`, `updated_by`, `created_by(_details)`, `visibility`. The document itself goes in `body` (JSON). | members (§3.3) |
| Attachments, IndexedDB `linkr-sd-attachments` | `_files/<sha256>` on disk, and a table `files` (id, sha, name, type, size, owner, protocol or entry). The protocol document keeps its `attachments` list as today. | the protocol's rights |
| Protocol templates, `linkr-sd-protocol-templates` | table `entries`, `kind = template`, the same envelope | instance |
| Word files of templates, IndexedDB `linkr-sd-templates` | `_files/`, linked to their template | instance |
| People `linkr-sd-authors`, organisations `linkr-sd-organizations` | `entries`, `kind = person / organization` | instance |
| Data models `linkr-sd-data-models` | `entries`, `kind = data-model` | instance |
| Cost references `linkr-sd-cost-references` | `entries`, `kind = cost-table`, and their attachments | instance |
| Badge categories `linkr-sd-badge-categories` | `entries`, `kind = badge-categories` (one document) | instance |
| Summary `linkr-sd-instance`, organisation `linkr-sd-organization` | table `instance_settings` | instance, admin |
| Catalogs `linkr-sd-catalogs` | instance settings, with the tokens of private catalogs on the server | instance, admin |
| Profile `linkr-sd-profile` | the account (`users`: name, email, affiliation, profession, ORCID) | the user |
| Theme, widths, columns, Simple / Advanced, folded groups, last template, report options | **stay in `localStorage`**: these are preferences of this browser | the browser |
| Vocabularies and data dictionaries, IndexedDB `linkr-study-designer-vocabularies` | **on the server, as in Linkr**: imported once for the instance, rewritten as Parquet by DuckDB under `vocabularies/<table>/` of the data folder, searched through the API (§3.9) | instance |

The libraries share one table, because they share their behaviour: an envelope (`id`,
`lineage_id`, `revision`, authoring) and a JSON body. Each kind keeps its own parser on the
client (`parseAuthorLibrary`, `readTemplateFolder`…).

### 3.3 Accounts, roles, sharing

- **Accounts:** local accounts and the trusted header, both as in Linkr. The first-run wizard
  creates the admin and installs the default content. In an SPE there is no internet, so the
  image carries `default-content/`, as `content:fetch` already writes it at build time.
- **Global roles** (`users.role`): `admin` (Users, Roles, the instance's settings, everything),
  `editor` (creates protocols, edits the libraries), `viewer` (reads what is shared with them).
  The roles in code are `resource:action` catalogues, Linkr's.
- **Protocol members:** `protocol_members(protocol_id, user_id, role)`, where the role is
  `owner`, `editor` or `viewer`. Whoever creates a protocol is its owner. The protocol's
  `visibility` is `members` or `instance` (every account reads it). An action that writes
  requires `editor`. The members are managed in a *Members* tab of the protocol's edit dialog.
- **Authoring:** `stampAuthored` reads the account instead of the profile. `updatedBy` appears,
  shown on the cards and in the header.
- **Settings:** the *Users* and *Roles* tabs, which today show `server-mode-notice.tsx`, are
  filled in. *Reset* is for the admin only, per kind, after typing the instance's name.

### 3.4 Concurrent edits

A protocol is saved whole, 300 ms after the last change. Two authors open on the same protocol
must not erase each other.

- **Revision:** each `PUT /protocols/{id}` carries the `revision` it was based on. The server
  answers `409` with the current document when the revision has moved.
- **Merge by section:** on a `409`, the client merges three versions: the one it based its edit
  on, the server's, and its own. The unit is a section of the protocol (the `UPDATE_SECTION`
  key, whose list is in `sections-config.ts` and in the template). A section changed on one side
  only takes that side. A section changed on both sides takes the change made last, as
  `tab-sync.ts` already does protocol by protocol, and the page says so, naming the section and
  the co-author. The merge is pure and unit tested: an extension of `tab-sync.ts`.
- **Following the others:** the open protocol asks the server whether it changed every 10 s
  (`GET /protocols/{id}/revision`), or on the browser's `focus`, and merges the same way. This
  replaces the `storage` event of client-only mode, which stays as it is. A badge in the header
  names who else has the protocol open (a heartbeat on the same request). Server-Sent Events
  only if polling proves too slow.
- **Out of scope:** real-time co-editing, character by character (CRDT, Yjs). It would be a
  rewrite of the state and is not needed for protocols written section by section.
- **Libraries:** the same revision check. On a conflict the screen reloads the entry and says
  so: these entries are short, and editing one is a single dialog.

### 3.5 The site in server mode

- **Same Astro build, still static,** with `PUBLIC_API_URL=/` (§5, question 3). The islands
  already wait for their data (`loaded`, `hydrated`, nothing shown before the read: see
  `ui-patterns.md`). They will wait for the API instead of `localStorage`.
- **An auth gate in `BaseLayout`:** an island that, in server mode, covers the page with the
  setup wizard (`/setup`), the login screen or *Server unreachable* until a session exists.
  Linkr's `AuthGate` does this. In client-only mode it renders nothing.
- **Each page is its own HTML document,** so every navigation reloads its data. List endpoints
  return summaries (the envelope, the title, the badges), and the full document is read only
  when a protocol opens. This is enough to start; caching in `sessionStorage` only if it proves
  slow.
- **Files:** `<img src>` cannot carry a Bearer token. The client fetches the bytes with its
  header and makes a `blob:` URL, which `AttachmentsContext` already does from IndexedDB.
- **Base path:** an SPE serves the site under `/docker-<id>/`. Astro has a build-time `base`,
  which the Docker build receives (`ARG BASE_PATH`, as Linkr). The work is to send every
  internal link, the redirects, the 404 page and `routes.ts` through it, then check it with a
  journey under a base. No `base` is set today.

### 3.6 Network calls

AGENTS.md says *no backend, no telemetry*, and lists the only calls a user triggers. In server
mode the second half becomes: **the server calls out only on a user's action** (git, a catalog,
a private repository), **to hosts the admin allowed** (`SD_GIT_ALLOWED_HOSTS`, the SSRF guard of
Linkr). It still sends no telemetry. The rule and the list of calls in `architecture.md` are
updated in the same change. The calls a user triggers from the browser (dictionaries, DOI,
public catalogs) stay as they are. In an SPE they fail cleanly, since there is no internet.

### 3.7 Security

The protocols hold no patient data: the SQL is written here and run elsewhere. Even so, an
instance sits next to a warehouse and holds unpublished protocols. Copied from Linkr:

- bcrypt hashing, password policy, timing equalized on unknown accounts;
- sessions revoked by a password change;
- explicit CORS (`*` refused);
- body limit before parsing (1 MB on `auth` and `setup`);
- ZIP guards (the client's `zip-guard.ts` has a server twin, on archive uploads);
- `secret.key` generated with mode 0600, refusal of the example secret;
- security headers in nginx.

The **activity log** is a table: who created, changed, shared or deleted what, and logins. It
is read by the admin, and its retention is configurable. Linkr's hash-chained JSONL is kept for
reads of patient data, which Study Designer does not do.

### 3.9 Vocabularies

Client-only, a user imports an ATHENA release into IndexedDB (`vocabularies/`), each browser
its own copy. In server mode they move to the server, as Linkr does (`services/vocabulary_library.py`,
*Workspace vocabularies* in its architecture): one library for the instance, one version per
vocabulary, imported once by someone allowed to, read by everyone.

- **Not in the app's database.** A full ATHENA release is several GB: `CONCEPT` alone is
  millions of rows. In SQLite it would swell the file that holds the protocols and their backups.
  Linkr rewrites each imported vocabulary as Parquet with DuckDB
  (`<data folder>/vocabularies/<table>/vocab-<id>.parquet`), and queries them with DuckDB. The
  same here: DuckDB is a Python package (MIT), with no server to run beside the API.
- **The import is a job:** the ZIP is uploaded in chunks, then inspected (per vocabulary: new,
  same version, other version), then the vocabularies ticked are written. The page polls the
  job. Size bounds apply to the extraction, as in Linkr's `core/safe_zip.py`.
- **Reading:** `GET /vocabularies` (the inventory), `GET /concepts?q=…&vocabulary=…&domain=…`
  (search, paged), `GET /concepts/{id}` (details, relationships, ancestors once imported). The
  concept pickers and the Vocabularies page call these instead of IndexedDB, behind the same
  interface as the rest (the vocabularies' store, not behind one yet, gets its interface then).
- **Data dictionaries** (GitHub repositories today) are installed on the server the same way.
  In an SPE with no internet, they arrive as a ZIP.
- **What it brings:** the relationships, ancestors and synonyms that client-only mode leaves out
  for size (see the planner) become possible on the server.

### 3.8 Layout of the repository

Lean (§5, question 2): the site stays at the root (`src/`, `package.json`, the docs' paths
unchanged), and the API goes in `api/`. It is a Python project managed with `uv`, holding
`app/`, `alembic/` and `tests/`. Docker goes in `docker/`. A Linkr-style monorepo (`apps/web`,
`apps/api`) would move every path the docs and the CI name, for nothing the API needs.

```
api/
  app/main.py, config.py (SD_ prefix: SD_DATA_DIR, SD_DATABASE_URL, SD_SECRET_KEY…)
  app/core/       security, deps, permissions, crypto, body_limit, activity
  app/models/     users, roles, protocols, protocol_members, entries, files, instance_settings, activity
  app/routes/     auth, setup, users, roles, protocols, entries, files, instance, health
  alembic/, tests/
docker/
  Dockerfile.web  (node build with PUBLIC_API_URL and BASE_PATH, then nginx)
  Dockerfile.api  (python slim, uv, non-root user)
  nginx.conf, docker-compose.yml, docker-compose.hub.yml
```

## 4. Steps

Each step leaves both modes working, and is merged into `dev` once its tests pass.

| # | Step | Needs | Effort |
|---|---|---|---|
| 1 | **Storage behind interfaces, client-only.** *Built 2026-12-21.* `StoredValue<T>` for each kind kept as one value, `ProtocolStore` for the protocols, `FileStore` and `WordFileStore` for the bytes; asynchronous, a snapshot for `useSyncExternalStore`, a write seen at once (a field keeps its caret). The local implementation writes the same keys as before, with the same fallbacks. Contract tests in `storage/*.test.ts`. As built, `ProtocolStore.save` takes the whole state: the API's implementation sends the protocols that changed since its last save, one by one. | nothing | L |
| 2 | *Built 2026-12-21.* **API skeleton:** `api/`, config, SQLite or PostgreSQL, Alembic and its test against the models, `/health`, pytest, the pre-push hook (pytest when `api/` changes), the CI `test` stage. | §5 questions 1 and 2 | M |
| 3 | *Built 2026-12-21.* **Accounts:** setup, login, refresh, logout, change password, users, roles in code, trusted header, API keys; the account's profile. | 2 | L |
| 4 | *Built 2026-12-21* (libraries one document per kind, §0). **Documents:** `protocols` (summaries, document, revision, `409`), `protocol_members`, `entries` per kind, `files` (upload, hash, read, garbage collection of orphans), `instance_settings`, the activity log. | 3 | L |
| 5 | *Built 2026-12-21.* **The site in server mode:** the API implementation of step 1's interfaces, the auth gate, `/setup` and login, the *Users*, *Roles* and *Members* tabs, the author and `updatedBy` on cards, *Reset* for the admin, the error boundary and the notices worded for a server (an unreadable protocol, a refused save, *Server unreachable*). | 1, 4 | L |
| 6 | *Built 2026-12-21.* **Concurrent edits:** the merge by section (pure, unit tested), `409` handled, polling the open protocol, the badge naming who else has it open. | 5 | M |
| 7 | *Built 2026-12-21; the images not built here (§0).* **Packaging:** the images, nginx, compose (hub variant with pinned tags), the base path, default content in the image, the wizard's step that installs it; images published by CI on a tag. | 5 | M |
| 8 | *Built 2026-12-21.* **Journeys per mode:** Playwright projects `client` (today's) and `server` (a stack started by the config: uvicorn on a temporary data folder, plus the site built with `PUBLIC_API_URL`), first run, two accounts on one protocol, a journey under a base path. | 5, 7 | M |
| 9 | *Built 2026-12-21* (CONCEPT and VOCABULARY only, §0). **Vocabularies on the server** (§3.9): the import as a job (inspect, then write the ticked vocabularies), DuckDB over Parquet, the search and concept endpoints, the data dictionaries installed on the server; the Vocabularies page and the concept pickers read them through the API. | 4, 5 | L |
| 10 | *Built 2026-12-21, but the tutorials on `linkr-website`.* **Docs:** `architecture.md` (the server, the API, the mode switch), `testing.md`, `conventions.md` (Python), AGENTS.md (commands, the network rule), the tutorials on `linkr-website` (installing, accounts, sharing a protocol). | each step | M |

Once the server exists (already in the [planner](README.md), *Phase 3*):

- **Git tab** of *Versioning & export*, Linkr's `GitRepositoryTab`. A repository per protocol or
  per instance (to decide then). The server commits the tree the client builds and pushes it with
  the user's token, sealed. A pull returns the tree, which the client reads through the archive
  import and its conflict queue.
- **Protocol versions as git commits,** with history and diff (see *Versions* in the planner).
- **Private catalogs and repositories,** the token kept on the server (`catalog-sources.ts`).
- **Linkr link:** push a protocol to a Linkr instance as a project through Linkr's API (with the
  user's `lnk_…` key), rather than through the ZIP of `export-linkr.ts`.
- **OIDC,** an **MCP** on the API (Linkr's `linkr-mcp`; built 2026-12-23, [mcp-plan.md](mcp-plan.md)), an **export of everything** on the server
  side.

## 5. Decided

Decided 2026-12-21: each as its leaning, the vocabularies on the server (question 9).

| # | Question | Options | Leaning |
|---|---|---|---|
| 1 | Backend language | **Python FastAPI** as Linkr (the same stack, auth, permissions, crypto and git code to copy, one team) · Node (a single language, but nothing to copy) | FastAPI: the server does not read the format (§3.1), so the TypeScript types are not needed on the server |
| 2 | Layout | **`api/` beside `src/`** · monorepo `apps/web` + `apps/api` with turbo, as Linkr | `api/` (§3.8) |
| 3 | Site in server mode | **the same static Astro build**, served by nginx · Astro SSR (`@astrojs/node`) · Vite alone, as Linkr | the static build: the islands already read their data after hydration |
| 4 | Storage of a protocol | **one JSON document with an envelope** · normalised tables | the document: it matches the backup and the migrations stay in TypeScript |
| 5 | Visibility of a protocol by default | **members only**, shareable with the whole instance · the whole instance reads everything | members only: an unpublished protocol is a researcher's |
| 6 | Libraries (people, templates, data models, costs) | **shared by the instance**, edited by `editor` and above · per user · both (personal and shared) | shared: they are the instance's reference, as in a Linkr workspace |
| 7 | Concurrent edits | **revision + merge by section + polling** (§3.4) · locking a protocol while it is edited · last writer wins, as Linkr | revision and merge |
| 8 | Session tokens | **Bearer in `localStorage`**, as Linkr (no CSRF; exposed to an XSS) · httpOnly cookie + CSRF token | as Linkr, for one model across both apps; the content is shown without raw HTML and sanitized |
| 9 | Vocabularies in server mode | ~~in the browser~~ · **on the server**, as Linkr | decided 2026-12-21: on the server (§3.9) |
| 10 | Relation to Linkr | **a standalone server**, with Linkr's patterns, pushing to Linkr later · a module of Linkr's server, reusing its accounts | standalone: the two apps already exchange through files, and a hospital may want one without the other |
| 11 | Image names | `interhop/study-designer:web-X.Y.Z` / `api-X.Y.Z` · something else | to settle at the first release |
