# Architecture

As-built reference. What is planned but not built lives in [`planning/`](planning/README.md).

## Stack

| Concern | Choice |
|---|---|
| Site | Astro 5, static output: two app pages (`/`, `/en/`) and two About pages |
| App | React 19, the whole app is one island (`StudyDesignerApp`, `client:load`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`), OKLCH tokens in `src/styles/global.css`, dark mode via `.dark` on `<html>` |
| Components | shadcn/ui pattern: Radix primitives + `class-variance-authority` + `cn()` (`src/lib/utils.ts`) |
| Editors | `@monaco-editor/react` (SQL, loaded on demand), react-markdown + remark-gfm + rehype-raw |
| Drag and drop | `@dnd-kit` |
| Exports | `docx`, `docxtemplater` + `pizzip` (Word templates), ExcelJS, JSZip |
| Tests | Vitest (unit), Playwright (end-to-end), see [testing.md](testing.md) |

## Layout of `src/`

```
src/
├── pages/                    # index.astro (FR), en/index.astro, about.astro, en/about.astro
├── layouts/BaseLayout.astro  # HTML shell, theme bootstrap, navbar, footer
├── components/
│   ├── layout/               # Navbar, NavbarMobile, Footer, ThemeToggle, LanguageSwitcher
│   ├── ui/                   # Shared primitives (tabs), LinkrLogo, SourceCodeButtons
│   └── study-designer/       # The app
│       ├── StudyDesignerApp.tsx  # Entry: provider + AppContent
│       ├── AppContent.tsx        # Dashboard or editor (sidebar + header + section)
│       ├── ProjectDashboard.tsx  # Project cards, create / import (conflicts) / back up
│       ├── SectionRouter.tsx     # activeSectionId → section component
│       ├── context/              # StudyDesignerContext: reducer, persistence, t()
│       ├── sections/             # One component per section
│       ├── criteria/             # Criteria tree + one form per criterion type
│       ├── variables/            # Variables, concept set picker, dictionaries
│       ├── analysis/ schema/ sql/ timeline/ ui/
└── lib/
    ├── i18n.ts               # Labels (fr, en) and locale helpers
    ├── version.ts            # App version, commit, source URL
    └── study-designer/       # Pure logic: types, defaults, persistence, SQL, exports, parsers
```

## Page shell

`BaseLayout.astro` renders navbar, page, footer. An app page passes `fullHeight`: the body is
exactly the viewport (`h-dvh`) and the app scrolls inside its own panes, so the sidebar always
reaches the footer. The About pages scroll as documents. An inline script applies the theme
(`localStorage.theme`, else `prefers-color-scheme`) before paint.

The navbar is an Astro component with inline FR/EN ternaries. The footer (`Footer.astro`) renders
`StatusBar`, a React island fed with `sd.footer.*` labels; the app itself uses the `sd.*` label
table through its context. UI components follow Linkr's: see [ui-patterns.md](ui-patterns.md).

The header's settings menu (`SettingsMenu.tsx`: back up every protocol, reset) sits outside the
app's React island, so it sends window events (`lib/study-designer/app-events.ts`) that
`StudyDesignerContext` answers. It shows only on app pages (`Navbar appActions`), where something
listens.

The protocol sidebar can be dragged from 52 px (an icon rail, labels in tooltips) to 440 px;
released under 180 px it snaps to the rail (`hooks/use-resizable-sidebar.ts`, adapted from
Linkr's; width in `localStorage` `linkr-sd-sidebar-width`).

## Version and footer

`package.json` `version` and the short commit hash are injected at build time by
`astro.config.mjs` (`__APP_VERSION__`, `__APP_COMMIT__`; CI's `CI_COMMIT_SHORT_SHA`, else
`git rev-parse`) and read through `src/lib/version.ts`. The footer shows the version as a link to
its commit on Framagit (the hash in its tooltip), the deployment mode (`lib/deployment.ts`: client-only unless the build
sets `PUBLIC_API_URL`, as Linkr decides with `VITE_API_URL`) and the source code dialog.
`vitest.config.ts` defines the same constants.

## State

One `useReducer` in `context/StudyDesignerContext.tsx`, typed by `StudyDesignerAction`
(`lib/study-designer/types.ts`). The state holds every project, the active project and section,
the view (`dashboard` | `editor`), the edit mode and the user's saved schema presets. Sections are
controlled components: they read the active project and dispatch `UPDATE_SECTION` with the
section key and its new value. Labels come from the same context: `t(key)` returns the key itself
when a label is missing.

## URLs

Every page and tab has its URL, on Linkr's model (`lib/study-designer/routes.ts`):
`/protocols/<short id>/<section>?tab=<tab>`, under `/en` for English. The short id is the first
8 characters of the protocol's UUID, longer only when two protocols share them, resolved back by
prefix (`lib/short-id.ts`, copied from Linkr). There is no router: the reducer stays the source of
truth and the URL follows it.

- On load, `StudyDesignerContext` reads the path (`applyRoute`) into the state it loads. A protocol
  this browser does not hold, or an ambiguous prefix, opens the dashboard.
- A change of page pushes a history entry (`pathForState`, `hooks/use-location.ts`); Back and
  Forward dispatch `APPLY_ROUTE`.
- Tabs keep their choice in `?tab=` through `useUrlTab` (adapted from Linkr's hook; its rules in
  `hooks/url-tab.ts`, copied verbatim). The default tab writes no parameter.
- The site is static, so a protocol URL has no file behind it. `src/pages/404.astro`, which the
  host serves for a missing path, sends `/protocols/…` to the app page of its language with the
  path in `?p=`; the app puts it back in the address bar (`takeRedirectedPath`). The visitor sees
  the protocol URL throughout, and the page answers 200.
- The language switcher reads the current address when clicked, so it keeps the page.

## Persistence

`lib/study-designer/persistence.ts` stores the whole state as JSON under `localStorage`
`linkr-study-designer`, stamped `version: 2`. Saving is debounced by 300 ms and flushed on
`pagehide`, so a reload right after an edit keeps it. `migrateProject` runs on load and on import:
v1 → v2 renames `ethics` to `regulatory`. A schema change to `StudyProtocol` that an older file
would misread needs a new migration step and a version bump of `CURRENT_VERSION`.

Each protocol has an `id` (its local key, in URLs) and a `lineageId`, Linkr's identity across
browsers: minted once, kept through renames, backups and imports; a duplicate gets a new one and
records its source in `parentLineageId`. A protocol saved before lineages takes its `id` as its
lineage (the id travelled with its backups). Importing a backup (`import-merge.ts`): a protocol
whose lineage, or id, is already here is a conflict, asked about one at a time in Linkr's
`ImportConflictDialog`: **Replace** (the file's version, under the local id) or **Keep both** (a
copy with a new id and lineage, and an acronym that is not taken). The others are added as they
are.

JSON import accepts `{ version, projects }` or a bare array of projects. A first visit, or
unreadable data, starts from `createInitialState()`: one example study (`example-study.ts`).

Other keys: `theme`, `linkr-sd-advanced-mode` (sidebar Simple / Advanced),
`linkr-sd-sidebar-width`.

## Sections

`lib/study-designer/sections-config.ts`, in sidebar order. *Advanced* sections show only in the
sidebar's Advanced mode.

| Id | Content |
|---|---|
| `general-info` | Acronym, title, study type and objective, dates, version, status, authors (sortable) |
| `context` | Background and rationale (Markdown) |
| `objectives` | Primary and secondary objectives (Markdown) |
| `data-sources` | Data sources description |
| `concept-sets` | Concept sets, OHDSI format, from the INDICATE dictionary or hand-made |
| `criteria` | Inclusion / exclusion tree |
| `sample-size` | Sample size justification |
| `variables` | Variables, temporal anchors, time windows, aggregates |
| `missing-data` | Missing data strategy |
| `analysis` | Statistical analysis plan |
| `timeline` | Study phases and their visualization |
| `regulatory` | Regulatory information |
| `references` | Bibliography: DOI lookup, BibTeX / RIS / pasted citations, Vancouver / APA / Harvard |
| `custom-sections` | User-defined sections (advanced) |
| `schema` | Database schema mapping, OMOP / MIMIC presets and saved presets (advanced) |
| `scripts` | Generated SQL in Monaco (advanced) |
| `export` | JSON, ZIP, Word (built-in or from a template), Excel, Markdown, Linkr |

## Criteria

A tree of groups (`AND` / `OR`, each group or criterion can be excluded or disabled) rendered by
`criteria/CriteriaGroupNodeComponent.tsx`. Criterion types, one form each in
`criteria/criteria/`: age, sex, death, period, duration, care site, concept, free text.

## SQL generation

`lib/study-designer/sql-builder.ts` turns a protocol and its schema mapping into three scripts:
`buildCohortSql` (the `cohort` view from the criteria tree, per statistical unit),
`buildFilteredViewsSql` (one view per concept set) and `buildWideSql` (one column per variable).
The SQL is PostgreSQL-flavoured, shown to the user and never executed by the app. Not every
criterion type reaches the SQL yet (see the planning).

## Backup and exports

The page is split in two, and the UI keeps the words apart:

- **Backup** (*sauvegarde*): the whole protocol as a JSON file (`persistence.ts`,
  `exportSingleProjectJson`; names in `backup.ts`). It is the only file Study Designer imports
  back, so it is also how a protocol moves to another browser or to a colleague. The dashboard
  card menu and the header's settings menu (every protocol) offer it too.
- **Exports**: documents for people and other software, never read back.

The protocol report (`lib/study-designer/report/`) is one self-contained HTML file: inline CSS
and script, Linkr's logo inlined, no network request. `report-template.ts` holds the stylesheet
and the pagination script of the A4 report template the Rennes CDC reports use (the design
Linkr's cohort report follows), kept verbatim. The script paginates the document into A4 sheets
with a header, page numbers and a table of contents with page numbers, then sets
`body[data-ready]`. `render-html.ts` builds the report from the protocol (pure, unit tested; rich
text through `markdown-html.ts`, which escapes raw HTML; criteria as sentences through
`describe-criteria.ts`). The **PDF** is the same HTML printed: `print.ts` loads it in an
off-screen A4 frame, waits for `data-ready`, and opens the print dialog, where the user picks
"Save as PDF" (Linkr's approach).

Other exports, `lib/study-designer/export-*.ts`: Markdown, Word (`docx`), Word from a user template with
placeholders (`export-template.ts`, loaded on demand), Excel (summary, authors, variables,
timeline, custom sections, data collection sheet), and a Linkr project ZIP (`export-linkr.ts`:
`project.json`, README, the criteria converted to a Linkr cohort, the generated SQL scripts as IDE
files).

## i18n

`src/lib/i18n.ts` holds one flat table per locale; every app key starts with `sd.` (a leftover of
the linkr-website monorepo). `getStudyDesignerLabels(locale)` is passed from the Astro page to
`<StudyDesignerApp labels>`. French is the default locale, served at `/`; English at `/en/`.

## Network calls

None at load. Only on a user's action:

- concept set catalog and sets: `indicate-eu.github.io/data-dictionary-content`,
  `raw.githubusercontent.com/indicate-eu/data-dictionary-content` (`concept-sets.ts`);
- DOI metadata: `doi.org`, `api.crossref.org` (`reference-utils.ts`).

## Deployment

GitLab Pages from Framagit (`.gitlab-ci.yml`): the `test` stage runs typecheck and unit tests;
branches build `dist/`; the default branch builds and publishes it as `public/`. The site URL is
`site` in `astro.config.mjs`. `public/` in the repo holds Astro's static assets (favicon); CI
replaces it with the build.
