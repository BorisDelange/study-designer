# Code conventions

How code is written in this repo. When in doubt, match the surrounding code: consistency matters
more than any single rule.

## Universal rules

- **TypeScript strict** (`astro/tsconfigs/strict`). `npm run typecheck` must pass. No new `any`;
  the few existing ones in parsers of outside data are legacy, not a precedent.
- **Path alias**: import from `src/` with `@/` (`@/lib/utils`, `@/lib/study-designer/types`).
  Relative imports stay inside one feature folder.
- **Labels**: every user-facing string of the app goes through `t("sd.…")`, with the key in both
  `fr` and `en` of `src/lib/i18n.ts`. Keys are dotted by area (`sd.criteria.…`, `sd.export.…`).
  The navbar uses inline FR/EN ternaries, and the About text is written once per language (`components/about/`); the footer reads `sd.footer.*`.
- **No `console.log`** in committed code. `console.warn` / `console.error` for real failures.
- **UI follows Linkr**: shared components, type scale, colours and wording are in
  [ui-patterns.md](ui-patterns.md). Colors go through theme tokens (`bg-card`,
  `text-muted-foreground`), not raw palette classes, except the tinted icon squares that page
  describes. Violet is the Study Designer accent.

## Where code goes

| Kind | Place | Naming |
|---|---|---|
| Pure logic (no React, no DOM) | `src/lib/study-designer/` | kebab-case file, camelCase exports |
| App components | `src/components/study-designer/<area>/` | PascalCase file and default export |
| Shared primitives | `src/components/ui/` | as shadcn names them |
| Site chrome | `src/components/layout/` | PascalCase |
| Unit tests | next to the code, `*.test.ts` | |
| End-to-end journeys | `e2e/*.spec.ts`, server mode's in `e2e/server/` | |
| A store's API implementation (server mode) | beside its local one in `src/lib/study-designer/storage/` (or its feature's folder), imported dynamically when `isServerMode()` | `api-<kind>.ts`, `server-<feature>.ts` |
| Server components (sign-in, members, account) | `src/components/server/` | PascalCase |
| The API | `api/app/` (routes in `api/app/routes/`), tests in `api/tests/` | snake_case modules |

Keep logic out of components when it can be tested alone: a builder, a parser, a migration, a
format conversion belongs in `lib/`, where a unit test can reach it.

**File size**: aim under ~600 lines; when changing a large file substantially, extract the part
you touch rather than growing it.

**Both modes**: a screen never asks which mode it runs in to read or write data; it goes through
its kind's store, and the store picks (`stored-value.ts`, `protocol-store.ts`,
`vocabulary-store.ts`). What only a role may do is hidden with `useCan()` (always allowed
client-only); the server refuses it anyway.

**Plain HTTP**: a server instance may be reached over HTTP on an intranet, where browsers withhold
`crypto.randomUUID`, `crypto.subtle` and `navigator.clipboard`. Use `randomUUID()`
(`lib/random-uuid.ts`), `sha256()` (`lib/sha256.ts`) and `copyText()` (`lib/clipboard.ts`)
instead.

## Components

- shadcn/ui pattern: Radix primitive + `cva` variants + `cn()` for class merging. The primitives
  in `src/components/ui/` are copies of Linkr's; keep them diffable against Linkr.
- Props as a named `interface` ending in `Props`, destructured in the signature.
- Hooks first, then effects, then handlers, then the JSX.
- A destructive action (delete, reset) goes through `ui/ConfirmDialog`, never straight from the click.
  Other dialogs use `DialogShell`; no hand-made overlay.
- Accessibility: a form label is tied to its control, a clickable card is a button or a link, an
  icon-only button has an `aria-label`. Several existing components do not yet (see the planning);
  new code does.

## State and persistence

- Every change to a protocol goes through the reducer (`UPDATE_SECTION` for section data).
- A change to the shape of `StudyProtocol` that an older saved project or JSON file would misread
  needs a migration in `persistence.ts` (`migrateProject`), a bump of `CURRENT_VERSION`, and a test.
- Defaults for new fields go in `defaults.ts`, and the example study (`example-study.ts`) is kept
  representative.

## Python (`api/`)

- **Python 3.12, managed with uv**: `uv sync`, `uv run …`; dependencies in `pyproject.toml`, locked
  in `uv.lock` (committed). `uv run ruff check .` must pass (its rules in `pyproject.toml`).
- **Type hints** on every function signature.
- **FastAPI**: a route's rights through its dependencies (`current_user`, `require("<permission>")`,
  `app/deps.py`), never checked by hand in its body; a refusal through `refusal(status, code,
  message)`, its `code` translated by the site (`sd.server.error.<code>`, both locales).
- **The database**: SQLAlchemy 2 models in `app/models.py`, each with a docstring saying what it
  holds; a model change comes with its Alembic migration (`api/alembic/versions/`, numbered),
  which `test_migrations.py` checks. SQLite and PostgreSQL both: nothing specific to one.
- **The server does not read the protocol format**: protocols and libraries are documents the site
  reads and migrates. What the server needs of one goes in its envelope.
- **Settings** in `app/config.py`, `SD_` prefixed, with a safe default or a refusal to start.
- **Docstrings** say what a module or route is for and its contract, as comments do in TypeScript.

## Comments

Default to none: name things well. Write one only for what the code cannot say: a non-obvious
why, an invariant an edit would break, a domain fact (OMOP rule, citation style), opaque code
(regex, generated SQL), a contract on an exported function. Deferred work is
`// TODO(scope): what and why`, never prose. No commented-out code.

## Generated SQL

The SQL builder interpolates schema names and user values into text the user will run on a
clinical database. Escape string literals, keep identifiers to what the schema mapping declares,
and never let user text close a comment (`*/`) or a literal. Any change to the builder updates its
unit tests and, if the output moves, its snapshots.

## Dependencies

Prefer MIT / Apache-2.0 / BSD / ISC. GPL / LGPL are compatible with CeCILL v2.1; AGPL is not. Check
the bundle impact of anything heavy and load it on demand (`import()`) when only one section needs
it, as Monaco and the Word template export already are.

## Commits

English, plain and descriptive subject, no emojis, no AI attribution. Never change the version
number unless asked.
