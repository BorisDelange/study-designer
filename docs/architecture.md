# Architecture

As-built reference. What is planned but not built lives in [`planning/`](planning/README.md).

## Stack

| Concern | Choice |
|---|---|
| Site | Astro 5, static output: two app pages (`/`, `/en/`), two templates pages (`/templates`, `/en/templates`) and two About pages |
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
├── pages/                    # index, about, profile, templates (FR) and the same under en/
├── layouts/BaseLayout.astro  # HTML shell, theme bootstrap, navbar, footer
├── components/
│   ├── layout/               # Navbar, NavbarMobile, HeaderActions, Footer, StatusBar
│   ├── profile/              # ProfilePage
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
│       ├── templates/            # Templates page (its own island), edit dialog, export dialog
│       ├── analysis/ schema/ sql/ timeline/ ui/
└── lib/
    ├── i18n.ts               # Labels (fr, en) and locale helpers
    ├── version.ts            # App version, commit, source URL
    ├── user-profile.ts       # The user's profile and the authoring it stamps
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

The header follows Linkr's (`Header.tsx`): the site's pages in the middle (Protocols,
Vocabularies, Templates, About), and on the right, in Linkr's order and styles
(`HeaderActions.tsx`), *Docs* as an amber button to the tutorials, the language, the theme, then
the user's avatar. As in Linkr there is no settings button: the avatar's menu holds the Profile
and, on app pages (`Navbar appActions`), the actions on every protocol (back up all, reset).
Those sit outside the app's React island, so they send window events
(`lib/study-designer/app-events.ts`) that `StudyDesignerContext` answers.

## Profile and authoring

After Linkr's front-only mode: the profile (first and last name, email, affiliation, profession,
ORCID) is edited on `/profile` and kept in this browser (`localStorage` `linkr-sd-profile`,
`lib/user-profile.ts`). What the user creates is signed with a snapshot of it, Linkr's
`stampAuthored`: `createdBy` (the name) and `createdByDetails` (the fields filled in). A protocol
is signed when it is created or duplicated; an import keeps the author it came with, so the
person who made a protocol stays credited on any computer. As in Linkr there is no `updatedBy`.
Cards show the author as Linkr's author chip (initials, name, details in the tooltip); a protocol
made before authoring shows its first listed author. In General information, *Add me* adds the
profile to the authors.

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
`linkr-sd-sidebar-width`, `linkr-sd-profile` (the user's profile), `linkr-sd-last-template` (the template last used for an
export).

Loading and importing also give a protocol saved by an older version the sections and fields
added since (`fillMissingFields`): the screens tolerated a missing field, the exports did not.

### Word templates

The user's Word templates (`.docx` with `[[placeholders]]`) are binary, so they live in IndexedDB,
database `linkr-sd-templates`, store `templates` (`lib/study-designer/template-store.ts`, thin).
Each record holds the file bytes and its metadata (`template-library.ts`): `id`, `lineageId`
(identity across browsers, as for protocols; a duplicate records `parentLineageId`), name,
description, file name, size, dates, and `createdBy` / `createdByDetails`: the profile of whoever
created, imported or duplicated it (an imported library keeps its authors), as for protocols.

The templates page (`/templates`, `/en/templates`; `components/study-designer/templates/`, its own
island outside the app's provider) lists them as cards: *New template* stores the starter
template (`template-starter.ts`, built with `docx`, every placeholder), *Import* takes several
`.docx` and library files at once (`template-import.ts`), and the card menu edits (name,
description, replace the file), downloads, duplicates and deletes. Every document is read as the
export will read it (`template-inspect.ts`, docxtemplater): an unreadable file or a malformed
placeholder is refused, and placeholders outside `TEMPLATE_PLACEHOLDERS` show as a warning.

*Export all* writes one ZIP, `templates/*.docx` plus `manifest.json`
(`format: "study-designer-templates"`, `version: 1`, each entry's metadata and path), which
*Import* reads back on another computer. A template whose lineage is already here is a conflict,
asked about one at a time in `ImportConflictDialog`: **Replace** (under the local id) or **Keep
both** (a copy with a new lineage). A plain ZIP of `.docx` files is read too, without metadata.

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
| `sample-size` | Sample size justification, with a calculator (see *Sample size calculator*) |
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

## Sample size calculator

Edit mode only, in `sections/sample-size/`. The user picks a method in a select grouped by study
goal; each option says when it applies. The inputs are not saved: *Insert result* appends a
Markdown justification (assumptions, each criterion, the final N and its source) to the section's
text, and that text is what the protocol keeps.

- `lib/study-designer/sample-size.ts`: the formulas, pure and unit tested against the published
  worked examples. Prediction model development follows Riley et al., BMJ 2020;368:m441 (box 1:
  criteria B1–B4 binary, T1–T3 time-to-event, C1–C4 continuous), with the details of its
  supplementary material as the authors' `pmsampsize` package computes them (max(R²_CS),
  continuous criteria). Group comparisons and the precision of a proportion are the textbook
  normal-approximation formulas (Fleiss; Cohen).
- `lib/study-designer/sample-size-methods.ts`: the method list, the inputs of each, the R²_CS
  sources (Nagelkerke R² × max(R²_CS), an existing model's R²_CS, or its likelihood ratio χ²), and
  the inserted text.

An info icon beside the calculator's title cites the sources, with a link to the paper's DOI.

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
  card menu, the dashboard's storage band and the user menu (every protocol) offer it too.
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
placeholders (`export-template.ts`, loaded on demand; the placeholder list is in
`template-placeholders.ts` so the export page does not load docxtemplater; the dialog picks a
stored template, the last used one first, or a one-off file it can keep), Excel (summary, authors, variables,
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
