# Dual mode: client-only and server (draft)

Status: draft for phase 3. Nothing built. §4 needs decisions before step 2.

## 1. Goal

One codebase, two deployments:

- **client-only**, as today: a static site, projects in the browser, no account. Demos, teaching,
  a single author.
- **server**: projects stored on a server, with accounts. Several devices, several authors, a
  hospital's own instance next to its data warehouse.

Both read and write the same protocol format, so a project moves between them through JSON export
and import.

## 2. What Linkr does (`../linkr`)

- **One switch at build time**: `isServerMode()` is `!!import.meta.env.VITE_API_URL`
  (`apps/web/src/lib/api-client.ts`). `npm run build:client` builds with it empty.
- **Storage behind interfaces**: `apps/web/src/lib/storage/index.ts` declares one interface per
  entity (`ProjectStorage`: `getAll`, `getById`, `create`, `update`, `delete`…), implemented by
  `idb-storage.ts` (IndexedDB) and `api-storage.ts` (REST). Stores call the interface and never
  know which one runs.
- **Backend**: FastAPI + SQLAlchemy + Alembic, SQLite by default or PostgreSQL, JWT with refresh
  (`apps/api/`). Monorepo `apps/web`, `apps/api`, `packages/*` with npm workspaces and turbo.
- **Same export format both sides**, with a version both stamp (root `VERSION` file read by Vite
  and by the API) and golden tests that keep them identical.
- **Deployment**: Docker images (web, api), published by CI on a tag; GitLab Pages for the
  client-only build.
- **Tests per mode**: Playwright projects `client` (static build) and `server` (a running stack).

## 3. Steps

1. **Storage interface, client-only** (no server yet). Move `loadState` / `saveState` behind a
   `ProjectStorage`-like interface, asynchronous, per project rather than the whole state at
   once, with `localStorage` as the implementation. Persistence tests move with it. This alone
   changes nothing for users and is worth doing in phase 2.
2. **Backend skeleton**: the stack chosen in §4, project CRUD, a migration tool, its own test suite
   in the pre-push hook.
3. **API storage**: the second implementation, chosen by the build-time switch; login screen in
   server mode only.
4. **Packaging**: Docker image(s) and a compose file; the static site keeps deploying to Pages.
5. **Tests**: journeys in both modes (a Playwright project per mode, as Linkr).
6. **Linkr link**: decide whether a server instance talks to a Linkr instance (push a protocol as a
   Linkr project) rather than going through the ZIP export.

## 4. To decide

| Question | Options | Leaning |
|---|---|---|
| Backend language | Python FastAPI as Linkr (shared skills, possible code reuse) · Node (one language, the protocol types shared directly) | |
| Repo layout | keep a single package with `server/` beside `src/` · monorepo `apps/web` + `apps/api` as Linkr | |
| Site framework in server mode | keep the Astro static build served by the backend · move the app to Vite alone as Linkr | |
| Accounts | local accounts · the hospital's SSO (OIDC) · both | |
| Sharing | per-user projects only · shared projects with roles · real-time co-editing (much larger) | |
| Storage of a protocol | one JSON document per project (simplest, matches the export) · normalised tables | |
| Relation to Linkr | standalone server · a Linkr feature or plugin, reusing its accounts and storage | |
