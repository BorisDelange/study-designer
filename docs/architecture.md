# Architecture

As-built reference. What is planned but not built lives in [`planning/`](planning/README.md).

## Stack

| Concern | Choice |
|---|---|
| Site | Astro 5, static output, each page in French (`/…`) and English (`/en/…`): the Summary (`/summary`), the protocols app (`/`), the Statistics (`/statistics`), the templates (`/templates`), the people directory (`/people`; `/authors` redirects there), the cost references (`/cost-references`), the Vocabularies (`/vocabularies`), the data models (`/data-models`), the Catalog (`/catalog`), Versioning & export (`/versioning`), Settings (`/settings`), the profile (`/profile`), About (`/about`) and the 404 page |
| App | React 19, one application as Linkr's: a single island (`AppShell`, `client:load`) holds the sidebar, the header and the footer, and shows the page the address names (`StudyDesignerApp`, `SummaryApp`, `ProtocolTemplatesApp`, `AuthorLibraryApp`, `CostReferencesApp`, `VocabulariesApp`, `DataModelsApp`, `CatalogApp`, `VersioningApp`, `SettingsApp`, `StatisticsApp`, `ProfilePage`, `AboutPage`), each loaded when first opened; see *Page shell* |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`), OKLCH tokens in `src/styles/global.css`, dark mode via `.dark` on `<html>` |
| Components | shadcn/ui pattern: Radix primitives + `class-variance-authority` + `cn()` (`src/lib/utils.ts`) |
| Editors | `@monaco-editor/react` with Monaco 0.58 bundled, not fetched from its CDN (`monaco-editor/editor`, its features, the SQL, HTML, CSS and Markdown definitions, loaded on demand: `sql/load-monaco.ts`; its prebuilt stylesheet through an alias of `astro.config.mjs`, as the package exports its ESM modules only), react-markdown + remark-gfm (no raw HTML: what a remote file or an import writes is shown as Markdown only) |
| Drag and drop | `@dnd-kit` |
| Exports | `docx`, `docxtemplater` + `pizzip` (Word templates), ExcelJS, JSZip |
| Tests | Vitest (unit), Playwright (end-to-end), see [testing.md](testing.md) |
| Server (server mode) | `api/`: Python 3.12, FastAPI, SQLAlchemy 2, Alembic, SQLite or PostgreSQL, DuckDB over Parquet for the vocabularies; see [Server mode](#server-mode) |

## Layout of `src/`

```
src/
├── pages/                    # index (the protocols), summary, statistics, templates, people, cost-references, vocabularies, data-models, catalog, versioning, settings, profile, about, 404 (FR) and the same under en/ (no 404)
├── layouts/BaseLayout.astro  # Every address's HTML file: the page's title and labels, theme and sidebar bootstrap, the application (AppShell)
├── components/
│   ├── layout/               # AppSidebar (+ sidebar-parts), Navbar, NavbarMobile, HeaderActions, Footer, StatusBar
│   ├── about/                # The About text, once per language
│   ├── profile/              # ProfilePage
│   ├── app/                  # The application: AppShell (frame, links, the page shown), AppHeader, page-registry (each page's code)
│   ├── about/                # About page
│   ├── settings/             # Settings page: badge categories, reset, organisation
│   ├── summary/              # Summary page
│   ├── statistics/           # Statistics page: dashboards, widgets, their editor
│   ├── ui/                   # Shared primitives, most of them Linkr's (see ui-patterns.md), LinkrLogo, SourceCodeButtons
│   └── study-designer/       # The app
│       ├── StudyDesignerApp.tsx  # Entry: provider + AppContent
│       ├── AppContent.tsx        # Dashboard or editor (sidebar + header + section)
│       ├── ProjectDashboard.tsx  # Protocol cards, filters, create, import (conflicts)
│       ├── ProjectMenu.tsx       # A protocol's actions (edit, duplicate, delete), from its card or the header chip
│       ├── StudyDesignerHeader.tsx, StudyDesignerSidebar.tsx, StudyDesignerMobileSidebar.tsx  # A protocol's header, sidebar and mobile menu, portalled into the shell
│       ├── SectionRouter.tsx     # activeSectionId → the Summary, or the template's page (FieldsSection)
│       ├── context/              # StudyDesignerContext: reducer, persistence, t()
│       ├── sections/             # One component per section
│       ├── criteria/             # Criteria tree + one form per criterion type
│       ├── variables/            # Variables, concept set picker, dictionaries
│       ├── templates/            # Templates page, edit dialog, export dialog
│       ├── data-models/          # Data models page: cards, a model's page, import
│       ├── cost-references/      # Cost references page: cost tables, a row a job or an item
│       ├── catalog/              # Catalog page, the catalogs' settings, the import dialog (ZIP, Git, catalog)
│       ├── vocabularies/         # The Vocabularies page
│       ├── authors/              # People directory page, picker, edit dialog
│       ├── versioning/           # Versioning & export page: the archive's export and import
│       ├── schema/               # Mapping view (as Linkr's), summary, applying a model to the protocol
│       ├── analysis/ sql/ ui/
├── hooks/                    # Shared hooks: the address (use-location, use-url-tab), the libraries in localStorage, the concept search, the sidebar's size
└── lib/
    ├── i18n.ts               # Labels (fr, en), the labels a page carries, locale helpers
    ├── ui-labels.ts          # uiLabel(): the labels of the primitives copied from Linkr
    ├── version.ts            # App version, commit, source URL
    ├── user-profile.ts       # The user's profile and the authoring it stamps
    └── study-designer/       # Pure logic: types, defaults, persistence, SQL, exports, parsers
        └── vocabularies/     # Dictionaries, ATHENA import, IndexedDB store
```

## Page shell

Linkr's layout (`App.tsx`): the body is exactly the viewport (`h-dvh`). On the left, `AppSidebar`
runs its full height; beside it, a column holds the header, the page (`<main>`) and the footer. A
page scrolls inside `<main>`; the protocols and the templates fill it and scroll inside their own
panes (`isFullHeightPage`). Inline scripts of `BaseLayout.astro` apply the theme
(`localStorage.theme`, else `prefers-color-scheme`) and the sidebar's width (`--sd-sidebar-w`)
before paint.

**One application** (decided 2026-12-22, [planning/single-page-app-plan.md](planning/single-page-app-plan.md)),
as Linkr: the frame stays and only the page changes, what is loaded stays loaded.

- `AppShell` (`components/app/`) is the one island of every HTML file. The page is a function of
  the address (`lib/app-pages.ts`: `pageOfPath`, `pagePath`, `pageTitle`; `/` and `/protocols/…`
  are the protocols'), read through `useLocation`, as the pages read their own part of it (a
  protocol, `?tab=`, `?id=`). No router library.
- A click on a link of the site to a page of the same language opens it in place (`goTo`,
  `lib/app-navigation.ts`, through `navigate`; a link to the page already shown is followed as on
  Back, by a `popstate`). Another language, another site, a new tab or window, a download, an
  address that names no page (an old one that redirects, a file) are the browser's
  (`navigationKind`). A new page starts at its top (`<main>` is keyed by the page) and sets the
  window's title.
- Each page's code is loaded the first time it opens (`page-registry.ts`), not through
  `React.lazy`: React holds a suspended tree back for a moment before showing it, which each page
  change would wait. The HTML file of an address fetches its own page's code beside the shell's (a
  `<script>` in each `src/pages/*.astro`), and a link the pointer rests on fetches its page's.
- Astro still writes an HTML file per address (`/templates/`, `/en/templates/`…), each the same
  shell with its page's title and description, so a link, a reload and the host need nothing new.
  The page's part renders in the browser only (`mounted`): the protocols, the templates and the
  rest are read there. The 404 page sends a protocol's address to the app as before, and shows the
  application's not-found page for any other.
- What a page held is let go when it closes: the protocol and template editors give the sidebar back
  to the site's pages; the protocol's last change, still in the save's debounce, is saved then
  (`StudyDesignerContext`, as on `pagehide`); the Scripts editor's unsaved files ask before another
  page opens (`lib/leave-guard.ts`, the browser's `confirm`), as `beforeunload` asks before the
  window closes. A page that fails to load or render says so with *Reload* (`PageBoundary`).

A portal that serves the build should serve it compressed (the portal's build writes a `.gz` beside
each text file, which GitLab Pages serves).

**Sidebar** (`layout/AppSidebar.tsx`, in the shell): the logo and the collapse button
(`PanelLeftClose`, `PanelLeftOpen` once folded) at the top, the site's pages (Summary, Protocols, Templates, People, Cost
references, Vocabularies, Data models, Catalog, Versioning & export; `AppShell`) under a *Menu* label, Settings at the bottom (About is in the header). Its rows and label are Linkr's (`layout/sidebar-parts.tsx`,
shared with the protocol's sections and the mobile menus; see ui-patterns.md). It can be
dragged from 52 px (an icon rail, labels in tooltips) to 440 px; released under 180 px it snaps to
the rail; the width is kept in `localStorage` `linkr-sd-sidebar-width` and is the same on every
page. A drag the browser cancels, or whose pointer capture is lost, ends as a release does. Its state lives in `lib/app-sidebar-store.ts`, a module the shell and the pages share. Inside a protocol the app sets `mode: "project"`: the page list gives
way to a slot (`#sd-sidebar-slot`) the app renders into with a portal (`StudyDesignerSidebar`:
back to the protocols, Simple / Advanced, then the sections under the protocol's acronym, grouped by stage), as a project takes over
Linkr's sidebar. Its actions are in the header's chip. The app
portals only once the sidebar has hydrated (`ready`), so React never hydrates over it. Below
`lg` the sidebar is hidden: the header's menu button lists the pages; inside a protocol the
protocol's own menu button takes its place (`global.css` hides the site's) and opens the sections
in a panel sliding from the left (`StudyDesignerMobileSidebar`). A protocol's address loading (a
reload, a link, the language switch) shows neither the site's page list nor the page's name before
the app opens the protocol: an inline script of `BaseLayout` marks the page (`data-sd-opening`,
`global.css` hides `[data-sd-site-nav]` and `[data-header-title]`), `AppContent` clears the mark
once loaded. The language switch goes to the app page with the protocol's address in `?p=`
directly, not through the 404 page.

**Header** (`app/AppHeader.tsx`), Linkr's `Header.tsx`: 48 px, the page's name at the left in
`text-[13px] font-medium`; inside a protocol the app renders into the header's slot
(`#sd-header-slot`) its breadcrumb (back arrow, the protocol's name as a chip, the section) and
the read / edit switch with the save state, which hides the page's name (`global.css`). The chip
is Linkr's header entity chip: a click (or a right click) opens the protocol's menu
(`ProjectMenu`, the same as on its dashboard card: edit, duplicate, delete; a protocol's backup is
on its *Backup & export* page). On the
right, in Linkr's order and styles (`HeaderActions.tsx`): *Docs* as an amber button to the
tutorials, *About* (an `Info` icon to the About page, shown as current there), the language, the
theme, then the user's avatar, whose menu holds the Profile. Each button names itself in a
`Tooltip`. The header works in a browser that blocks site data: the profile reads as empty and the
theme holds until the page is left.

**Summary** (`/summary`, `components/summary/SummaryApp.tsx`, first in the sidebar, above the
protocols): Study Designer's page, as a Linkr workspace's Summary (Study Designer stands where a
workspace does, with no level above). A card with its name and a line on what it is for (edited in a
dialog), its organisation at the right (Settings); then Overview (its README beside the latest
protocols, templates, cost tables and data models, and a count of each, each a link), README and
Licence (`instance-info.ts`, key `linkr-sd-instance`: its name, description and README each in
both languages, a name of before read as both; the page edits its own language's; reset as *This
Study Designer*). It reads the stored protocols as the page's language shows them
(`protocolView`), and follows a change made in another tab (`storage`). A browser that refuses to
store says so in a dialog rather than losing the edit; so do Settings' organisation and the Profile.

**Settings** (`/settings`, `components/settings/SettingsApp.tsx`, outside the protocols' provider): two groups of tabs, as Linkr's. *Study Designer*: *Badges* (the badge categories, see
*Badges*) and *Reset*. *Accounts*: *Organization*, the one organisation this Study Designer belongs
to (Study Designer stands where a Linkr workspace does, with no level above, so one rather than a
list; `instance-organization.ts`, key `linkr-sd-organization`, reset as *This Study Designer*; its card opens its
dialog by a click or from the keyboard), then
*Users* and *Roles*, which say that they need the server mode (`ui/server-mode-notice.tsx`). *Reset* (`ResetPanel.tsx`, `lib/study-designer/reset.ts`)
lists each kind this browser holds, one per line, all ticked at first: protocols (the example
comes back), people and organisations (the directory), templates (their Word files in IndexedDB;
the default ones come back), data models, cost references (the default tables come back),
vocabularies and dictionaries (IndexedDB), the profile (the user's name and details), this Study
Designer (its Summary's name, description, README and licence, and its organisation), and
preferences (every other `linkr-sd-*` key and `theme`, the catalogs added among them; the
catalogs' last loads are kept, they are public data). The attachments' database is shared by the
protocols, the templates' and the cost tables' READMEs: a kind reset deletes the files it holds
that no kind kept holds (`attachmentsToReset`), never the whole database. After a confirmation, it clears them and reloads the page
with `?reset=done`, which says so once. A database held open by another tab stops the reset with
a message. The About page's text is in `components/about/AboutPage.tsx`, one block per language.

The footer is `StatusBar`, fed with `sd.footer.*` labels by the shell; the app itself uses the
`sd.*` label table through its context, each page reading it with
`getStudyDesignerLabels(locale)` (see *i18n*). UI components follow Linkr's: see
[ui-patterns.md](ui-patterns.md).

## Protocol statuses

A protocol's status (`generalInfo.status`) is the id of one of the instance's statuses
(`lib/study-designer/protocol-statuses.ts`, `hooks/use-protocol-statuses.ts`; Settings, *Statuses*
tab, `ProtocolStatusesPanel`; `localStorage` `linkr-sd-protocol-statuses`, the library
`protocol-statuses` in server mode, written with `instance:edit`). A status has labels in French
and English, a colour (the badge palette), a **stage** (`open`, `active`, `closed`: what the
filters and statistics count, whatever the names; the Linkr export's `draft`/`active`/`archived`)
and **restricted**: in server mode only `status:restricted` (admin, editors) sets it or takes it
off, which the server checks on each write (`routes/protocols.py`, `status_restricted`) and logs
(`protocol.status`). Until the instance stores a list, it is the four of before with their ids
(`approved` restricted), so no protocol needed migrating. A status removed stays on the protocols
that have it, shown by its id in grey and marked unknown (`StatusPill`).

- **Labels**: the pages through `statusName(id, locale)`, the exports through
  `statusLabel(id, t)` (the language of `t`, `sd.locale`).
- **History** (`statusHistory`: status, ISO date, who): each change is appended by the reducer
  (`withStatusHistory` in `UPDATE_SECTION` of `generalInfo` and `REPLACE_PROJECT`; who is
  `status-author.ts`: the account, else the profile). A protocol that had a status before its
  first change starts its history with it, undated. `reachedAt(protocol, status)` reads it.

## Member functions (assignees)

Server mode: what a member does in a project (referent, project lead, methodologist, data
manager, DPO), apart from their access role in it. The instance's list
(`lib/study-designer/member-functions.ts`, `hooks/use-member-functions.ts`; Settings, *Functions*
tab, `MemberFunctionsPanel`; the library `member-functions`, written with `instance:edit`) gives
each function labels in French and English, a colour and an **assignee** flag, as GitLab's. The
owner picks a member's functions in the *Members* tab, beside their role (`MembersPanel`,
`FunctionPicker`); the server stores their ids on the membership (`ProtocolMember.functions`,
migration `0004`) and serves them to every reader with the protocol (`functions`:
`[{userId, displayName, functions}]`, in `ProtocolMeta.functions`). An assignee shows on the
protocol's card (`card-assignee`), and the protocols list filters on them (*Assigned to*, *Me*
first: `filterProjects(…, assigneesOf)`). A function removed from the list stays on the members
that hold it, by its id. Client-only there are no members, so the tab says it is server only.

## Statistics

The **Statistics** page (`/statistics`, `components/statistics/StatisticsApp.tsx`; in the sidebar
for `stats:read`, the admin and the reviewer, and always client-only, where it counts the
browser's own protocols) shows the instance's **dashboards**, each a grid of **widgets**. The plan:
`docs/planning/research-portfolio-plan.md` §5.

The widgets draw their series in one muted blue of the theme's (`--stat-series`, `global.css`, its own
step in dark mode; Tailwind's `stat-series`).

- **Facets** (`portfolio-facets.ts`, pure): what a protocol is counted by, worked out from its
  document and its template: its status and dated history, template (lineage and name), study
  type, badges, the value of each typed field of its template (choice, multiple choice, yes-no,
  number, date; a field with a tag keyed `tag:<tag>`, so the same field across templates is one
  dimension, else `field:<template>:<id>`, with its choices' labels), and indicators (variables,
  concept sets, criteria, the budget's total in cents with its currency). In server mode the
  protocol store sends them with each write (`facets`, `Protocol.facets`, migration `0005`); the
  page reads every protocol's through `GET /protocols/facets` (`stats:read`: no document, with the
  members' functions), working out those not sent yet from the document when it has it; the
  admin's *Recompute* sends them again for every protocol (`PUT /protocols/{id}/facets`, which
  leaves the revision). `storage/portfolio-source.ts` holds both ways.
- **Sums** (`portfolio-stats.ts`, pure): a widget has a title in both languages, a **measure**
  (the number of protocols, or the sum or median of an indicator or a number field), a
  dimension to **group by** (status, stage, template, study type, assignee, badges or a badge
  category, a date by month, quarter or year: made, changed, or when a status was first
  reached; a template field, a number in bins) and, for a table, a second one to **split by**;
  **filters** (statuses, stages, templates, badges that must all be there, a period on one of
  the dates), and a **display**: a number, bars, a line (every period between the first and the
  last, the empty ones included) or a table. A protocol with several values (badges, assignees,
  a multiple choice) counts in each group, once in the total; those with none are a last group.
  Each widget downloads as CSV (`widgetCsv`; a cell that would run as a formula is kept as text).
- **Dashboards**: the library `dashboards` (`instance:edit`; `localStorage`
  `linkr-sd-dashboards` client-only), the default overview until one is stored (count, by
  status, by template, made per quarter, by study type and stage).
- **Layout** (`DashboardGrid.tsx`, `react-grid-layout`, MIT, as Linkr's): a grid of 12 columns;
  each widget keeps its place (`layout`: x, y, w, h in cells, `readLayout` keeps it within the
  grid), and one with none takes the first free spot at its display's size (`placeWidgets`).
  *Edit layout* (Linkr's *Edit*) lets the admin move a widget by its title and resize it by its
  corner, and shows *Add a widget*; each move is saved when it ends; *Lock layout* fixes it.
  Narrower than 720 px, the widgets stack in reading order.
- **The widget's dialog**: two tabs, *Content* (its title in the page's language, display,
  measure, groups) and *Protocols counted* (the filters, their count on the tab).
- **Charts** (`WidgetView.tsx`): drawn in HTML and SVG, no charting library: one series in one
  hue, values in the text colours, a tooltip on each bar and a crosshair on the line.

## Badges

As in Linkr, a protocol carries `badges` (`ProtocolBadge`: id, free label, one of Linkr's preset
colours), edited in the protocol's edit dialog, shown on its card and filtered on in the
protocols page's toolbar (`lib/study-designer/badges.ts`). The labels of the other protocols are
offered as suggestions, so tags converge on one spelling. The Linkr export writes them in
`entity.json` when there are some.

**Badge categories** are Linkr's workspace badge categories (GitLab's scoped labels), here for
the whole browser since there are no workspaces (`lib/study-designer/badge-categories.ts`,
`hooks/use-badge-categories.ts`; `localStorage` `linkr-sd-badge-categories`,
`{ version: 1, categories }`, in declared order). A category (`BadgeCategory`: id, name in `fr`
and `en`, colour, `exclusive`) is a naming convention, not a container:

- A badge keeps the whole `Category::value` in its `label` (split on the first `::`), and its
  category is found again from the prefix on every read, in either language, case aside. No new
  field on the protocol, so no migration; the Linkr export carries the label as it is.
- A category's name shows in the page's language, else the other one. A badge added under a
  category is prefixed with the name in the page's language and takes the category's colour.
- **Display**: a two-tone chip (`CategoryChip`, `ui/ProtocolBadges.tsx`), the category filled,
  the value outlined, on cards and in the editor. The protocols page's *Badges* filter groups the
  values under their category, in declared order, then *No category* (`badgeFilterOptions`).
- **Entry** (`BadgeEditor`): a category is picked, then the value typed; free text, a typed
  `Category::value` included, stays possible. A value of an **exclusive** category replaces the
  one the protocol has (`addCategorizedBadge`), and the editor says so before.
- **Rename** rewrites every stored protocol's badges that use the category, each in the language
  its prefix was written in, after a confirmation that gives the count (`renameBadgeCategory`,
  through `protocolStore.update`, `storage/protocol-store.ts`: the panel runs outside the protocol app).
  **Delete** rewrites nothing: the badges keep their label and lose the two-tone display.
- Names cannot contain `:` and are unique across both languages of every category, since a
  prefix is looked up in either (`categoryNameError`).
- Managed in the *Badges* tab of Settings (`components/settings/BadgeCategoriesPanel.tsx`,
  `{ t, locale }`, no provider needed). In the archive (*Versioning & export*); *Reset* clears
  them with the preferences.
- **The report** (HTML and PDF) prints a categorized badge in two tones too, the category in the
  report's language (`ReportOptions.badgeCategories`, read when the report is made).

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

A protocol's authors (`sections/general-info/AuthorsPanel.tsx`): in edit mode each card folds
(avatar, name, role chips) and unfolds to its fields; *Collapse all* / *Expand all* and a search
(name, affiliation, email, ORCID, role) sit above the list, with the add buttons (*Add author*,
*Add from the directory*, *Add me*). A new blank author opens unfolded. Dragging reorders; it is
off while a search hides some authors.

## Version and footer

`package.json` `version` and the short commit hash are injected at build time by
`astro.config.mjs` (`__APP_VERSION__`, `__APP_COMMIT__`; CI's `CI_COMMIT_SHORT_SHA`, else
`git rev-parse`) and read through `src/lib/version.ts`. The footer shows the version as a link to
its commit on Framagit (the hash in its tooltip), the deployment mode (`lib/deployment.ts`: client-only unless the build
sets `PUBLIC_API_URL`, as Linkr decides with `VITE_API_URL`) and the source code dialog.
`vitest.config.ts` defines the same constants.

## State

One `useReducer` in `context/StudyDesignerContext.tsx`, its reducer in `lib/study-designer/app-reducer.ts`
(pure, unit-tested), typed by `StudyDesignerAction`
(`lib/study-designer/types.ts`). The state holds every project, the active project and section,
the view (`dashboard` | `editor`) and the edit mode. The data models live outside it (see *Data
models*). Sections are
controlled components: they read the active project and dispatch `UPDATE_SECTION` with the
section key and its new value. Labels come from the same context: `t(key)` returns the key itself
when a label is missing. The context gives the open protocol twice: `activeProject`, its view in
the page's language, which the pages read, and `storedProject`, as stored with each text in each
language, which a backup writes (see *Texts in each language*).

The island's root (`StudyDesignerApp.tsx`) wraps the app in an error boundary
(`StudyDesignerAppErrorBoundary.tsx`): an error while rendering shows a message, *Reload* and
*Download a copy of the stored data* (the raw `linkr-study-designer` value), instead of an empty
page, and writes nothing. Above the page, `StudyDesignerAppNotices.tsx` says what the context
reports about storage (`storage`): protocols it could not read, a save the browser refused.

## URLs

Every page and tab has its URL, on Linkr's model (`lib/study-designer/routes.ts`):
`/protocols/<short id>/<section>?tab=<tab>`, under `/en` for English. The short id is the first
8 characters of the protocol's UUID, longer only when two protocols share them, resolved back by
prefix (`lib/short-id.ts`, copied from Linkr). There is no router: the reducer stays the source of
truth and the URL follows it.

- On load, `StudyDesignerContext` reads the path (`applyRoute`) into the state it loads. A protocol
  this browser does not hold, an ambiguous prefix, or an address that cannot be read, opens the
  dashboard: the app always hydrates.
- A change of page pushes a history entry (`pathForState`, `hooks/use-location.ts`); Back and
  Forward dispatch `APPLY_ROUTE`.
- Tabs keep their choice in `?tab=` through `useUrlTab` (adapted from Linkr's hook; its rules in
  `hooks/url-tab.ts`, copied verbatim). The default tab writes no parameter.
- The site is static, so a protocol URL has no file behind it. `src/pages/404.astro`, which the
  host serves for a missing path, sends `/protocols/…` to the app page of its language with the
  path in `?p=`; the app puts it back in the address bar (`takeRedirectedPath`, which returns
  only a path that resolves on the site's own origin: the browser reads `\` as `/`). The visitor
  sees the protocol URL throughout, and the page answers 200. A path the app cannot read (a
  malformed escape such as `%E0`) opens the dashboard.
- The language switcher reads the current address when clicked, so it keeps the page.

## Persistence

**Behind interfaces** (`lib/study-designer/storage/`, step 1 of
[planning/dual-mode-plan.md](planning/dual-mode-plan.md)): no screen reads or writes the browser's
storage for a kind of data; it goes through that kind's store, asynchronous as a server's API will
be, so that server mode swaps the implementation and nothing else.

- **`StoredValue<T>`** (`storage/stored-value.ts`) for a kind kept as one value: the people
  (`authorStore`), the organisations (`organizationStore`), the data models (`dataModelStore`), the
  cost tables (`costLibraryStore`), the protocol templates (`templateLibraryStore`), the badge
  categories (`badgeCategoryStore`), this Study Designer's details (`instanceInfoStore`,
  `instanceOrganizationStore`), the profile (`profileStore`) and the catalogs read
  (`catalogSettingsStore`). Each is declared in its kind's module, so a page bundles only the kinds
  it reads. `current()` is a snapshot for `useSyncExternalStore` (undefined until read: the server
  render shows nothing rather than an empty list), `subscribe` follows this page's writes and the
  other tabs', `read`, `write` (rejects when refused) and `clear`. A write is seen in `current()` as
  soon as `write` returns: an edit typed in a field must reach the store within its event, or React
  moves the caret. The local implementation (`localValue`: a key, a change event, `parse` and
  `serialize`, `null` from `serialize` removing the key) writes before its promise returns. Screens
  read it through `useStoredValue` (`hooks/use-stored-value.ts`), which the kinds' hooks wrap.
- **`ProtocolStore`** (`storage/protocol-store.ts`) for the protocols: `load` (the checks and
  migrations below, and what could not be read), `save`, `readAll` and `update` for pages outside the
  app (`hooks/use-stored-protocols.ts`), `watch` (another tab's saves, each protocol read) and
  `storedText` (the stored data as found, for the error boundary). Its local implementation is
  `persistence.ts`, as below.
- **`FileStore`** (`attachmentFileStore`, `attachment-store.ts`) and **`WordFileStore`**
  (`wordFileStore`, `template-store.ts`) for the bytes, in IndexedDB.

Left in `localStorage` on purpose: the preferences of this browser (theme, widths, columns,
Simple / Advanced, folded groups, report options, the template last used), the catalogs' last loads
(a cache of public data), and the moves of data an older version kept (`adoptLegacyDataModels`,
`moveWordTemplates`). *Reset* (`reset.ts`) clears this browser's keys and databases client-only,
and calls each kind's `DELETE` in server mode (`resetServerData`). The vocabularies and data
dictionaries have a store of their own (`vocabularies/vocabulary-store.ts`, below).

In server mode each store has an API implementation, chosen once by `isServerMode()`: see
[Server mode](#server-mode).

`lib/study-designer/persistence.ts` stores the whole state as JSON under `localStorage`
`linkr-study-designer`, stamped `version: 2`. Saving is debounced by 300 ms and flushed on
`pagehide`, so a reload right after an edit keeps it. `migrateProject` runs on load and on import:
v1 → v2 renames `ethics` to `regulatory`. A schema change to `StudyProtocol` that an older file
would misread needs a new migration step and a version bump of `CURRENT_VERSION`.

**Every protocol is checked before the app reads it** (`protocol-shape.ts`, from `migrateProject`
and `importProjectsJson`): anything in the list that is not an object is dropped; a protocol with
no id gets one, one whose id an earlier one took gets a new one (and its own lineage when it had
none); the criteria tree is made walkable (a group at the root, `children` lists, string ids,
missing or repeated ones minted, a node that is neither a group nor a criterion dropped); a
section or a section's list of the wrong kind (`generalInfo` a text, `variables` an object) takes
its default; the attachments are normalized (below). **A backup a later Study Designer wrote**
(`version` above `CURRENT_VERSION`) is refused (`ProtocolFileError` `too-new`), as is a list that
holds no protocol at all.

**Loading never loses stored protocols** (`readState`). Each protocol is migrated on its own: one
that cannot be read is left out and counted, the others load. A stored value that is no state
(not JSON, no `projects` list) loads as no protocols. In both cases, and for a state a later
Study Designer wrote, the stored value is first copied, unchanged, to
`linkr-study-designer.corrupt-<ISO time>` (once: a copy holding it already is reused), and the
page says so with a button to download it (`study-designer-stored-data-<date>.json`, which the
dashboard imports back). The empty state shown for an unreadable value is never saved: saving
starts with the user's first change, the original being in its copy. When the browser refuses even
the copy, nothing is saved at all (`mayOverwriteStored`) until the user has downloaded the value.
The versioning page's import refuses to write protocols in that case too
(`StoredStateUnreadableError`), and no attachment is deleted while stored protocols are unread.
Nothing stored at all (a first visit) loads the protocols installed by default.

**A refused save** (quota, private browsing) is said in a red notice above the page; the state
stays in the page and the save is tried again on the next change, the notice going once one
succeeds.

**Two tabs** of the app share the stored state. Each listens to `storage` for its key: when the
other tab saves, its protocols are merged into this tab's (`tab-sync.ts`, the reducer's
`MERGE_STORED`), against the protocols as this tab last read or wrote them. Per protocol: changed
on one side only, that side's; changed on both, the one changed last (`updatedAt`), this tab's on a
tie; deleted on one side, deleted unless the other side changed it since (an edit is never lost to
a deletion); new on either side, kept. The open protocol deleted there sends this tab to the
dashboard. The protocols' reset on the Settings page removes the key, which the other tabs follow
as a deletion of every protocol they did not change.

Each protocol has an `id` (its local key, in URLs) and a `lineageId`, Linkr's identity across
browsers: minted once, kept through renames, backups and imports; a duplicate gets a new one and
records its source in `parentLineageId`. A protocol saved before lineages takes its `id` as its
lineage (the id travelled with its backups). The example protocol's lineage is fixed
(`EXAMPLE_LINEAGE_ID`), so the one an archive holds is recognized after a reset or in another
browser, not added beside the new example. Importing a backup (`import-merge.ts`): a protocol
whose lineage, or id, is already here is a conflict, asked about one at a time in Linkr's
`ImportConflictDialog`: **Replace** (the file's version, under the local id) or **Keep both** (a
copy with a new id and lineage, and an acronym that is not taken). The others are added as they
are.

JSON import accepts `{ version, projects }` (versions 1 and 2), a bare array of projects, or a
file of the previous Study Designer (see below). A first visit starts from the protocols
installed by default (`defaultProtocols`, see *Network calls*, *Installed, not built in*).

Data models (see *Data models*) carry the same identity, Linkr's: an `entityId` (readable, the
name of the exported file) and a `lineageId`. One saved before that takes its `id` as lineage and
its label as `entityId` on load (`migrateSchemaPresets`, no version bump: added fields). They were
the state's `customSchemaPresets` until they got their own page: `readState` moves that list to
`linkr-sd-data-models` (`adoptLegacyDataModels`; a library already stored there wins) and drops
it from the state, unless the browser refuses to store it, so nothing is lost. The data models
page does the same move on its first visit (`adoptStoredLegacyDataModels`). No version bump: the
protocols are unchanged, and the move is decided on the field's presence.

Vocabularies and data dictionaries live in IndexedDB, not in this state (see *Vocabularies*).

Other keys: `theme`, `linkr-sd-advanced-mode` (sidebar Simple / Advanced),
`linkr-sd-sidebar-width`, `linkr-sd-profile` (the user's profile), `linkr-sd-last-template` (the template last used for an
export), `linkr-sd-concept-columns` (the columns shown in a concept set's table, `useColumnVisibility`),
`linkr-sd-concept-set-columns` (the columns shown in the protocol's table of concept sets),
`linkr-sd-sidebar-closed-groups` (the protocol sidebar's folded section groups), `linkr-sd-cost-references`
(the cost reference tables, see *Cost references*), `linkr-sd-organizations`
(the directory's organisations), `linkr-sd-authors`
(the author directory), `linkr-sd-data-models` (the data models), `linkr-sd-badge-categories`
(the badge categories, see *Badges*), `linkr-sd-catalogs` (the catalogs this browser reads, see
*Catalog*), `linkr-sd-catalog-cache:<id>` (each catalog's last load and when), `linkr-sd-report-options` (the
report export's options, per protocol, see *Exports*). *Reset*, on the Settings page, clears
the kinds ticked (see *Settings*).

Loading and importing also give a protocol saved by an older version the sections and fields
added since (`fillMissingFields`): the screens tolerated a missing field, the exports did not.
A protocol saved before the Data collection page gets the default columns, and a malformed
column list is repaired (`normalizeDataCollection`, `data-collection.ts`; no version bump: an
added field).

### Files of the previous Study Designer

Before this app, Study Designer was one page of the Linkr website (November 2025 to February
2026, French only). `importProjectsJson` also reads its files, through `legacy-import.ts`, so every
caller takes them: the dashboard's *Import*, and the *Versioning & export* page's Import, which
recognizes them with `isLegacyStudyFile` and passes its language for the labels the conversion adds:

- the saved file, `<acronym>_definition_<date>.json`: its whole state (`JSON.stringify(state)`):
  `metadata`, `inclusion`, `exclusion`, `anchors`, `variables`, `analyses`, `secondaryObjectives`,
  `secondaryEndpoints`, `primaryAnalysisConfig`. Earlier versions stored criteria as plain strings
  and secondary objectives as `{ objective, endpoints }`; both are read;
- its JSON export, `<acronym>_study_<date>.json` (`format_version`, `study`, `selection_criteria`,
  `time_anchors`, 1-based ids), brought back to the saved file's shape first.

Detection is structural (`isLegacyStudyFile`): an object without `projects` or `generalInfo`, with
`metadata` (title or acronym) or two of the old lists. Anything else still fails with "Invalid
import format". The file gives one protocol, with a new id and lineage, run through
`migrateProject`. The labels the conversion adds come from the caller's `t` (French when none is
passed); the file's own text is kept as written.

| Previous version | Here |
|---|---|
| `metadata.title`, `acronym` | `generalInfo.title`, `acronym` (and `name`) |
| `metadata.description` (its form called it *Contexte et justification*) | `context.content` |
| `metadata.primary_objective`, `primary_endpoint` | `objectives.primaryObjective`, `primaryEndpoint` |
| `metadata.sample_size` | `sampleSize.content` |
| `metadata.statistical_unit` (free text) | `statisticalUnit: "patient"` when it says patient; otherwise the README's list |
| `inclusion` | a criteria group *Inclusion criteria* (AND) |
| `exclusion` | a group *Non-inclusion criteria*, OR and negated: NOT (A OR B …) |
| `age` (`>=`, `<=`, `=`, `between`, in years) | `age` at admission, `min` / `max` (inclusive) |
| `los` (same operators, hours, days, weeks) | `duration` of the hospital visit, hours or days (weeks × 7) |
| `unit` (admission ward) | `care_site` at unit level, the ward's name as item |
| `custom`, plain-string criteria | `text` |
| `>` / `<`, age in months or days, the ward *Autre*, an unknown type | `text`, with the old page's own sentence ("Âge > 17 années") |
| `anchors[]` `{ name, description }` | `anchors`, type `text` (free text) |
| `variables[].time_anchor` (index into `anchors`) | `temporalAnchor`, the new anchor's id |
| `time_window_start` / `_end` ("-0 hours", "+24 hours", "-∞") | `timeWindowStart` / `End` (before / after the anchor, empty = no limit), `timeWindowUnit`; two units become hours (seconds to days) or months (months, years) |
| `aggregate_function` FIRST, LAST, MIN, MAX, MEAN, MEDIAN, COUNT, SUM, ANY | `first` … `sum`, ANY → `presence` |
| `concept_id`, `concept_name`, `concept_category` | a sentence in the variable's `description`: the id is the old tool's own dictionary, not OMOP, so it is never a concept id here; the variable is a concept-set variable with no set yet |
| `analyses[]` descriptive, linear / logistic regression, Kaplan-Meier, Cox | `table_1`, `linear_regression`, `logistic_regression`, `kaplan_meier`, `cox_regression`, variables by id |
| prediction model with one algorithm | that algorithm's type (`random_forest`, `xgboost`…) |
| other analyses (correlation, comparisons, several algorithms, *other*) | `other`, the old type and its variables written in the description |
| `metadata.primary_analysis_type` + `primaryAnalysisConfig` | an analysis with `endpointType: "primary"` |
| `secondaryObjectives`, `secondaryEndpoints` (and nested endpoints) | `objectives.secondaryObjectives`, `secondaryEndpoints` |

What finds no place is not dropped. A variable's or an analysis's leftovers go to its description
(a time window that cannot be put in one unit, an anchor index that points nowhere, an unknown
key). The rest (statistical unit, main hypothesis, an endpoint's planned analysis, unknown keys,
the list of variables to check) is listed in the protocol's README, under a heading *Imported
from the previous version*, written only when needed (on the Summary, where the protocol opens).

### Protocol templates

A protocol template is a protocol's structure and its documents (`lib/study-designer/protocol-template.ts`;
the plan: [planning/protocol-templates-plan.md](planning/protocol-templates-plan.md)). The default
template (`DEFAULT_TEMPLATE`, read from `default-template/template.json`, the content of its
repository `linkr-public-content/protocol-templates/research-study`) is installed by default, not
built in: no badge says so, nor that it was changed (as Linkr has no built-in entities). Changed,
the library holds it under its id until *Reset*, which brings back the version installed
(`defaultTemplateEntry`; `ownTemplates` are the others). A card's "…" menu edits a template's name,
description, version and **badges** (`TemplateMetaDialog`, the header chip's dialog: its Metadata tab,
`BadgeEditor` as a protocol's, suggestions from the other templates' badges; `ProtocolTemplate.badges`,
read by `readBadges`), duplicates, exports or deletes it; a click on the card opens it. The card shows
the badges only (no documents nor count of protocols), and the toolbar filters by them
(`badgeFilterOptions`, `filterTemplates`). A content repository can mark one of its templates
`"preferred": true` in its `git-links.json` (one at most, else `content:fetch` fails): that template
is the one used by default in a browser whose library was never stored (`defaultLibraryTemplates`). The user's are in `localStorage`
`linkr-sd-protocol-templates` (`protocol-template-library.ts`, unit tested), each a `LibraryTemplate`
(`{ template }`), changed in place. **No version history** (decided 2026-12-12, as Linkr): the
version is a number set by hand in the template's edit dialog (`VersionField`: major, minor, patch), git keeps
the history; new protocols take the template as it is (`currentVersion`). A library or a file of
before listing published versions (`versions`) is read as its template, the list dropped. A
template has an `id`, a `lineageId` (its identity across browsers, kept by its copies; a copy
records `parentLineageId`), a name and description in each language, a README and a licence, the
Simple / Advanced option (`options.modes`: off, a protocol's sidebar has no switch and shows every
page), its groups and pages, and its **exports** (`ExportTemplate`): Word files with
`[[placeholders]]`, and HTML or Markdown texts with the same placeholders (an HTML one offered as a
page, a PDF or both, `outputs`; laid out on A4 sheets or not, `paginate`). **Nothing is the app's
own** (decided 2026-12-21): the default template's exports are its repository's, as any
template's (its report, paginated, offered as a page and a PDF; its Word file, `exports/word.docx`;
its Markdown). An app document of before (`builtin`: the report, the Word or Markdown document) is
read as the default template's export of its format (`readExports`). The default template's Word
files ship with the app (`default-template/exports/`, copied by `content:fetch`) and are installed
in this browser's store of Word files when missing (`default-template-files.ts`, from
`wordFileStore.list`), so every screen reads them where it reads the others.

**Export tags** (`export-tags.ts`, unit tested) come on two levels: the app's items have theirs,
named once and for all (a block's: `authors` and `authors_list`, `inclusion_criteria`…; a tied
field's: `context`, `primary_endpoint`…); a field of the template's own takes the tag chosen in its
settings (`TemplateField.tag`, suggested from its label when it is added, checked against the app's
tags and the other fields'), and is in no export without one. `fields.<id>` still works for files of
before. *Add an export* asks, in a dialog (`ExportDialogs.tsx`), its name and description (in the
page's language) and its format: **HTML, PDF, Word, Markdown**, or a Word file of one's own.

- **Titles in the page's language.** An export writes no word of the app's in its text: each
  section's title is `[[report.<id>.title]]` (`report.page.<id>.title` for a page of the
  template's), the report's own words `[[report.label.*]]` (`eyebrow`, `toc`, `generated_with`,
  `study_type`, `version`, `status`), filled in the language the app is in (`exportLabelTags`,
  `render-html.ts`; `wordTitleTags` for Word's sections): one export serves a protocol in French
  and in English. Replaced by a text, the title is the text.
- **Pages added later**: `[[report.other_pages]]` (Word: `[[@report.other_pages]]`) writes each
  page of the template's own that the export does not place itself (no `report.page.<id>` of its
  in it), its heading and its body, as the report wrote them. The starters end with it (before the
  appendix in HTML), so a page added to a template after its exports is in its documents.
- **Paginated** (`paginate`, the editor's *Paginate on A4 sheets*): the page is laid out by the
  report's own script (`PAGINATE_SCRIPT`), added by `renderHtmlExport` with the timeline's tooltips
  (`paginatedBody`); the export's own scripts are dropped as always. It reads `#source` (its
  `.rpt-header` on each sheet, its `main`, its `.rpt-footer` as each sheet's foot), writes `#book`
  and sets `body[data-ready]`, which printing waits for. `withTableOfContents` gives each heading
  its number (`data-n`, which the starter's stylesheet writes) and its id as its `data-toc`, and
  each contents line its page (`toc-pg`). A paginated export asks the report's options first
  (`ReportOptionsDialog`): sections on new pages (`body[data-section-break]`), landscape blocks
  (`reportFragments` with the layout), the date in the file name. The editor's preview runs the
  script in a sandboxed frame of another origin.
- **HTML and PDF start as the app's report** (`starterHtml`, `export-starters.ts`), paginated: its
  stylesheet (`REPORT_STYLE`), its header, its cover and contents, the study at a glance, then a
  section per part the template can hold, in the report's order with the template's own pages
  among them (`reportSlots`), its heading written in the export and its body the report's own:
  `[[report.<id>]]` (`report.page.<id>` for a page of the template's), wrapped in
  `[[#report.<id>]]…[[/report.<id>]]` so a section with nothing to write goes, heading and all.
  These values are the report's HTML (`reportFragments`, `render-html.ts`, the same `reportModel`
  the report renders), written as they are; `[[report.toc]]` is the export's own contents, made
  after filling from its sections' headings marked `data-toc` (`withTableOfContents`). The text
  around, the order, the headings and the CSS are the export's to change.
- **Word starts as the app's Word document** (`buildWordStarter`, `export-word.ts`): its title page,
  its contents, then a heading per section (`wordSlots`) above `[[@report.<key>]]`, alone in its
  paragraph. Filling it (`exportFromTemplate`), the app's document is cut into its sections
  (`wordContent`, the protocol in the export's language, `protocolView`) and each section's OOXML written there
  (`wordFragments`, docxtemplater's raw XML); each is packed by the same frame, so its lists
  (numbering 1) and styles are the starter's. A missing value writes nothing (`nullGetter`).
  Once filled, the file is settled so that Word opens it without asking to update its fields
  (`settleWordFields`, `word-fields.ts`): no `<w:updateFields/>`, no dirty field, and the
  contents written from the filled headings (each linked to a bookmark on its heading). The page
  numbers are Word's layout, so they come when the reader updates the table.
- **Markdown starts as the app's Markdown** (`starterMarkdown`): its title, description and facts
  (`[[report.description]]`, `[[report.badges]]`), a contents list (`[[report.toc]]`, the `##`
  headings written after it), then a heading per section (`reportSlots`, the appendix aside) above
  `[[report.<id>]]`. In a Markdown export these values are the app's Markdown cut into its parts
  (`markdownFragments`, `export-markdown.ts`, in the export's language, marked as `writeMarkdown`
  writes them).

A protocol's *Backup & export* page offers its template's exports, one card each (an HTML one per
output, named with its format; cards of one height, the format's badge in its colour: Word blue, PDF
red, HTML orange, Markdown slate, Linkr cyan), then *Word from a template* (the Word files of the other
templates) and the exports for other software (Excel, Linkr).

**An export offered on an answer** (`ExportTemplate.when`, `{ field, values }`): set in the export's
dialog (*Offered*: always, or on a choice or multiple-choice field of the template's that has options,
`conditionFields`, then the answers that offer it). `exportOffered` keeps it offered while the field is
unanswered, when the field or every answer named is gone, and otherwise when an answer of the
protocol's is among the values. The page says how many documents it holds back and shows them on a
click. The Rennes template offers its single-centre protocol on its *centres* field, for instance.

The template's **Exports** tab lists the exports as cards (`CardGrid`), a card opened by a click:
an HTML, PDF or Markdown export in its editor, a Word one in a dialog with its file, *Download*,
*Download a preview* (the file filled with the example study), *Replace*, and the placeholders it
uses (the unknown ones in orange, `PlaceholderReport`). The "…" menu edits its name and description (the add dialog, the format
aside), edits the code, replaces or downloads the Word file, removes the export. *Available
placeholders*, beside *Add an export*, opens them in a dialog (`PlaceholderPanel`: page after page,
the tags of what it holds, then the app's tags no page holds, then the report's and the Word
document's sections; a click copies one). An HTML or Markdown export opens in
`ExportEditor`, over the page but the site's sidebar, as Linkr edits a plugin: its files (an HTML
export's `index.html` and `style.css`, a Markdown export's `document.md`) in the explorer the
Scripts page has (`ui/CodeExplorer.tsx`: resized from its edge, its width kept, hidden from its
header and shown again from the toolbar), the same tabs, the one open in Monaco (HTML, CSS and
Markdown highlighted, `load-monaco.ts`, the Scripts page's options), and at the right, resizable,
the preview filled with the example study (sandboxed; a link to a part of it scrolls there, under
`<base href="about:srcdoc">`, one elsewhere opens a tab), the placeholders (a click inserts one at
the cursor) and its settings (description, outputs as Linkr's checkboxes). As in Linkr's plugin
editor, one toolbar brings the explorer back, shows or hides the editor and the right panel (its
eyes) and downloads the preview as it is; one tab bar holds the files' tabs then the panel's. Kept
on *Save* or Cmd/Ctrl+S, leaving with changes asks.

Designing, a field of the template's own with no export tag is outlined in orange with a *No tag*
chip, its page's dot in the sidebar lights up and the header's check lists it (`no-tag`, a warning:
`untaggedField`, `template-edit.ts`). A block's preview is at most `min(36rem, 70vh)` high and
scrolls inside past it (the Scripts block keeps its fixed height). The sidebar's name and its *+*
stay in sight; the pages scroll under them.

A Word export's file is in IndexedDB, database `linkr-sd-templates`, store `templates`
(`template-store.ts`), under the export's id; a new file is a new id, so a protocol's copy never
changes. Deleting a template deletes the files no other template or stored protocol names. The Word templates of before (that store's records, from the Word library page this
replaced) were moved once, on the first visit, into *Default template (my exports)*, a copy of
the default one whose Word exports are those files (`moveWordTemplates`, flag
`linkr-sd-word-templates-moved`).

**The Templates page** (`/templates`; `components/study-designer/protocol-templates/`, its own
island) lists the templates as cards (`TemplateCard`: its version, the documents it gives, Word,
PDF, HTML page or Markdown, how many protocols follow it), the default first (*New*, *Import*, a
card's menu: edit, *Use by default*, duplicate, export as ZIP, delete), under the dashboard's
toolbar (`TemplateListToolbar`: search, filters on the documents and the author, sort by name or
date; `template-picking.ts`, unit tested). *Use by default* marks the entry new protocols start
with (`LibraryTemplate.preferred`, one at most, in the library itself, so in server mode it is
the instance's choice; none marked, the default template), badged *Default*. An open template (`/templates?t=<id>&p=<page>`) is laid out
as an open protocol: its sidebar (rendered into the site's sidebar) is the one its protocols
will have; the header's chip holds *Edit* and *Delete* (*Reset* for the default template), as
Linkr's entities: *Edit* opens `TemplateEditDialog`, General (name and description in the page's
language, the Simple / Advanced option) and Metadata (the version), the tabs every entity dialog
wears (`ui/entity-dialog-tabs.tsx`, after Linkr's; the protocol's dialog wears them too: General with
the acronym, title, a one-line description and, on create, the template; Metadata with the status,
badges and version). Duplicate and export are on the list's cards. The Summary has Linkr's entity
tabs (Overview, Exports, Readme, Licence); the Overview is a Linkr project's: the README, read, the
whole height at the left, the protocols that follow the template at the right, each a link.

A text or Markdown field may have a **default value** (`defaultValue`, in each language): a new
protocol, or one that changes template, starts with it in the fields still empty, its own or tied,
written in each language the default has (`texts.fr` and `texts.en`, under `fields.<id>` or the
target, `protocol-texts.ts`), so the protocol reads it in either; a default in one language only
shows as the other's in the other (`withFieldDefaults`, unit tested). A field already written in a
language is left alone. Changing a text field to another type drops its default value and, but
for Markdown, its hidden label. In the editor's settings, a field's are on two tabs, General
(type, texts, default value, choices) and Advanced (width, required, limits, id, place); the default
value opens large (*Enlarge*: a Markdown one beside its rendering). A page with something left to
complete has an amber dot in the sidebar; its tooltip lists what.

**The editor** is the open template in **design mode** (the header's Design / Preview switch).
Its operations are pure functions over the template (`template-edit.ts`, unit tested): what the
screen does, an MCP tool could do the same way. In the sidebar, *+* beside the template's name
adds a page (an empty one, or one of the default template's not used yet) or a group, each in its dialog
(`StructureDialogs`: a page's name, help, icon, group and mode; a group's name and colour); a
group's name, lit on hover as a page is, has its own *+* (a page in that group) and a handle that
drags it among the groups; a page is dragged within its group; a page's menu (a right click)
edits or deletes it, a group's edits, moves it up or down, or deletes it. A group goes with its
pages, the dialog naming them (`removeGroup`), except the last group and one holding *Backup &
export*. The export block stays wherever the template placed it: a page, a tab or a group that
holds it cannot be removed (`canRemovePage`, `canRemoveTab`, `canRemoveGroup`), nor the block
itself. The page open is
scrolled into sight, a page just added included. *New template* starts from another template or
empty (`emptyTemplateSource`: the identity's page and *Backup & export*, which every template
needs, no export). On the page, drawn as the protocol will show it (the fields filled for the preview only, each
block a card naming what it holds), what can be configured glows under the pointer: a click on the
title edits the page, on a field, a block or a tab selects it (a field also when the keyboard's
focus enters it); a handle moves it; *+ Tab* adds a
tab, and *+ Field* opens a large dialog (`AddFieldDialog`): every kind of field at the left (the
types, each with a line on what it is for, then the app's tied fields and blocks the template does
not hold yet; buttons, the one picked pressed, under a heading per kind), the one picked drawn as
the protocol will show it (to try; nothing is kept), and its settings at the right (`FieldForm`,
`FieldForm.tsx`, shared with the settings panel), set before it is added. The settings of the element selected are at the right (`TemplateSettingsPanel`, always
there while a page is designed, its width dragged and remembered): texts in the page's language,
a tab's name and icon, a field's type (fixed for a tied field), help, placeholder, required,
hidden label, width, limits, choices or columns, and its id (`[[fields.<id>]]`); a block's width,
and for a fact of the study its own name and help.
*Backup & export* stays, last. `checkTemplate` lists what to review (the header's check button):
the export block (*Backup & export*) or the identity block (the acronym and title) missing, a page
id that cannot be one, a choice field with no choice (blocking), a name not written in one
language, an empty group, a field of its own with no export tag.

**A protocol and its template.** A new protocol picks its template: the dialog shows the one marked
*Use by default* as its card, and a click on it opens the picker (`TemplatePickerDialog`: every
template as a card, with the Templates page's search, filters and sort; a click picks one and
closes). It keeps a copy of its current version (`protocol.template`; none for the
default). Its Summary names the template and its version; when the library has a newer version
of the same lineage, *vX.Y.Z available* opens *Change template* (also in edit mode), which says
the pages gained and lost and the values written in fields the new template lacks
(`templateChange`). Those values stay in `protocol.fields` and show apart on the Summary, *Not in
the template* (`orphanFieldIds`). Importing a protocol (the dashboard, the versioning page) whose
template the library lacks adds it, at its version (`adoptProtocolTemplates`). The other
cases of the plan's import table (an older or a different content) are not handled yet.

**Exports.** The protocol's *Backup & export* page shows the app's documents its template keeps,
the template's own HTML (as HTML or printed as PDF) and Markdown documents, and *Word from a
template*: the protocol template's Word documents first, then the other templates'
(`TemplateExportDialog`). The placeholders are the Word ones (`template-placeholders.ts`), plus
`fields.<id>` and `pages.<id>` for the template's own fields and pages (`export-data.ts`). HTML and
Markdown are filled by `export-render.ts` (unit tested): `[[tag]]`, `[[#tag]]…[[/tag]]` (a block
shown when written, or repeated over `authors_list`, `references_list`,
`secondary_objectives_list`), `[[^tag]]…[[/tag]]` (shown when empty). In HTML the values are
escaped and the long texts rendered from their Markdown. The template is stored as written; its
export is made safe when filled (`renderHtmlExport`): the filled body goes through an allow-list
sanitizer (`html-sanitize.ts`, DOMPurify: no script, frame, form, event attribute or style element,
links only to web, mail or in-page addresses, images only as `data:`), the stylesheet through a CSS
sanitizer (no `url()` but `data:image/`, no `@import` nor unknown at-rule, no `image-set()`), and
the page carries a Content-Security-Policy that runs only the app's own scripts (their hashes) and
fetches nothing. The PDF is printed from a sandboxed frame (see *Backup and exports*).

**Import and catalogs.** *Import* opens the import dialog (see *Catalog*): a ZIP, a git
repository, or a catalog's entries of type `protocol-template`; each adds the template as a picked
ZIP does (`use-template-import.tsx`: Replace or Keep both when its lineage is here). Linkr's
catalog lists no protocol template yet: the type is to be added to Linkr's `linkr-format` and
catalog entry types, and
publishing (a push) needs a git token, so it waits for server mode; client-only, *Export* gives the
folder to commit by hand.

**Files.** A template travels as a ZIP in Linkr's entity tree (`study-designer-template-<slug>.zip`):
`entity.json` (`type: "protocol-template"`, entity id, names, lineage, version, licence,
authorship, app version), `template.json` (the template), `README.md` and `README.fr.md`, and its Word
files in `exports/<id>.docx`, its README's files in `attachments/<fileName>`. Importing one whose
lineage is here asks: Replace or Keep both.

### People directory

*Personnes et organisations* / *People & organizations* (the *Authors* page, then *People*, until 2026-12-12; the code, the storage key and the
archive's `authors` kind keep their names). The people the user adds to protocols, typed once (`lib/study-designer/author-library.ts`,
`hooks/use-author-library.ts`). Kept in `localStorage` `linkr-sd-authors` as
`{ version: 1, authors }`: entries are a few hundred bytes of text, read synchronously like the
profile (`useSyncExternalStore`, a window event and the `storage` event keep every screen and tab
in step); IndexedDB is for the templates because they are binary. Each entry has `id`,
`lineageId` (as protocols and templates; a "Keep both" copy records `parentLineageId`), the
person's fields (`LIBRARY_AUTHOR_FIELDS`): title, first and last name, profession (one of
`PROFESSIONS`, `lib/study-designer/person.ts`; for *other*, `professionOther` typed by hand),
specialty, email, phone, website, and the international identifiers ORCID and Scopus Author ID;
`professionOther` and `specialty` are also written in each language (`translations`, as
variables' names); `affiliations`, one line each as an article lists them
(`PersonAffiliation`: `id`, `text` and its FR / EN `translations`); `notes`, the user's own, kept in the directory and never copied to a protocol;
`createdAt` / `updatedAt` and `createdBy` / `createdByDetails` (`stampAuthored()`). The **role is
not kept**: it is the person's role in one study, set protocol by protocol. A protocol author
carries the same fields (the ones added since are optional: an older author reads them as
empty). An author or entry saved before affiliations were lines had one `institution`: it becomes
the first line (`migratePerson` in `migrateProject`, `readPersonAffiliations` for the directory).
The fields are edited in tabs (`AuthorFields`: Identity, Affiliations, Contact, Identifiers, and
Notes in the directory's dialog); the texts written in each language follow the page's language
(see *Variables*). `person.ts` gives the exports and cards one profession label
(`professionLabel`: a listed one translated, *other* as typed in the language asked, an older
free-text value as it is) and the affiliations in a language (`personAffiliations`, one per line
on the cards and in the report; `personAffiliation`, joined by semicolons, in the tables).

A protocol author links to its entry by `Author.libraryLineageId` (optional, so no migration).
*Add from the directory* adds the entries picked (without a role, linked). *Save to the directory*
on an author card updates the linked entry, else the one with the same ORCID, email or full name
(`findLibraryEntry`), else creates one, and links the author; a card whose details match its
entry shows *In the directory* instead. Nothing syncs on its own: a change on either side is
carried over by that button.

The page (`/people`, `/en/people`; `components/study-designer/authors/`, label
`sd.nav.authors`; `/authors` and `/en/authors` redirect there, `redirects` in `astro.config.mjs`)
has two tabs (`?tab=people`, `?tab=organizations`), each with its count: the people as cards
(*New person*, edit, delete after asking, search), and the organisations the same way.
*Export all* writes `study-designer-people-<date>.json` (`format: "study-designer-authors"`,
`version: 1`, the entries without their local id, and `organizations` when there are some),
which *Import* reads back: an entry or organisation whose lineage is already here is a
conflict, asked about in `ImportConflictDialog` (**Replace** / **Keep both**); any other file is
refused. An older file has no organisations; an older Study Designer ignores them.

**Organisations** (`lib/study-designer/organization-library.ts`, `hooks/use-organization-library.ts`,
unit tested), Linkr's `Organization` fields so the two apps read each other's: `name` (FR / EN,
edited in the page's language), `type` (Linkr's: healthcare facility, university, research
institute, company, consortium, other with `customType` in words), `location` (city), `country`,
`website`, `email`, `referenceId` (ROR, FINESS, SIRET…), the user's `notes`, `lineageId` and
authoring. Kept in `localStorage` `linkr-sd-organizations` (`{ version: 1, organizations }`),
sorted by name. A card shows the type, the place, the website and how many people are linked.
**A person is linked to organisations** (`LibraryAuthor.organizations`, their lineages; in the
person dialog's Affiliations tab, below the affiliation lines: *Link an organization*, a chip
each), apart from the affiliations, which stay the free text an article prints (decided
2026-12-12). The link stays in the directory, not copied to a protocol author. Deleting an
organisation asks, says how many people it unlinks, and unlinks them; their affiliations do
not change. *Reset* clears them with the people (this Study Designer's own organisation, in
Settings, is reset apart). A budget's lines name the organisations they are for (their lineage
and name, *The Budget field*). Who made an organisation, a person or a cost table
(`createdByDetails`) is read from a file field by field (`readAuthorDetails`, `person.ts`).

### Versioning & export (the archive of everything)

The page (`/versioning`, `/en/versioning`; `components/study-designer/versioning/`;
Linkr's title *Versioning et export* / *Versioning & export*, sidebar entry after
Templates) follows Linkr's workspace versioning page (`AppVersioningPage`, `WsExportTab`),
client-only: no Git tab, since there is no server and no network call the user did not ask
for. A muted band says everything stays in this browser; two tabs, in `?tab=` (`useUrlTab`):

- **Export**: one row per kind (Protocols, People, Organizations, Protocol templates, Data models, Badge categories) with its icon, its
  count and a checkbox, a line saying what the kind holds, then a checkbox per element. Every
  non-empty kind is ticked; an empty one is greyed. *Download the archive* writes one ZIP.
  Vocabularies and data dictionaries are left out (hundreds of MB; reinstalled from their source),
  and the page says so.
- **Import**: pick or drop a file. The archive, and the files the other pages write: a protocol
  backup (one or several, or a bare list), the author directory file, the templates library ZIP,
  a plain ZIP of `.docx`, a single `.docx`, a Linkr schema preset ZIP, a data model JSON. What it holds
  is listed by kind with everything ticked, elements already here marked *already here*. Under the
  file's name, those that are ticked are listed again (`ImportConflictsPanel.tsx`), each with
  **Replace** / **Keep both** / **Don't import** (and *For all* when there are several); *Import
  the selection* stays disabled, with the number of choices left, until each has one. The import
  then runs at once (`resolveImport`: the new elements, and each conflict as chosen, against what
  is stored at that moment); elements that cannot be read are listed in an `ErrorDialog`; a summary
  ends it (what was imported, by kind; what was left as it was).

The page reads and writes every store itself (`lib/study-designer/archive-store.ts`): protocols
through `protocolStore` (the app's state), the directory in `linkr-sd-authors` and
`linkr-sd-organizations`, the data
models in `linkr-sd-data-models`, the badge categories in `linkr-sd-badge-categories`, templates
in IndexedDB. The default OMOP CDM v5.4 mapping is
not a data model of the archive: each protocol holds its own copy. A protocol app open in another
tab merges the protocols the import wrote into its own (see *Persistence*, two tabs), so its next
save keeps them.

**Format** (`lib/study-designer/archive.ts` writes it, `archive-read.ts` reads it; pure, unit
tested): a ZIP named `study-designer-archive-<date>.zip`. Version 4: READMEs in each language
(`{ fr, en }` in the JSON), which a version 3 reader would drop; versions 1 to 3 are still read, a
README of before standing for both languages.

```
manifest.json                { format: "study-designer-archive", version: 4, createdAt,
                               appVersion, contents: { protocols | authors | templates | schemas
                               | badgeCategories: [{ name, lineageId, path }] } }
protocols/<acronym>/         one protocol backup each, unzipped (protocol-backup.ts):
  protocol.json                the protocol, its README in README.md and README.fr.md, and its attached files in attachments/.
  attachments/<fileName>       Version 1 had protocols/<acronym>.json alone, still read
authors/<first-last>.json    one author directory file each, a single entry (exportAuthorLibrary)
organizations/<name>.json    one organisation each, in its stored format; absent from older
                               archives, left aside by an older Study Designer
cost-references/<slug>/      one cost table each, as its page exports it (entity.json,
                               cost-table.json, README.md, README.fr.md, attachments/); absent from older archives
templates/<slug>/            one protocol template each, as the Templates page exports it
  entity.json, template.json   (writeTemplateFolder), its Word files in exports/<id>.docx, its README's files in attachments/.
  exports/<id>.docx            Version 2 held the Word library (templates/manifest.json and the
                               .docx files), still read: into a template holding them
schemas/<entityId>/          one Linkr schema preset folder each (linkrPresetFiles):
                               entity.json, mapping.json, schema.ddl when there is one
settings/badge-categories.json the badge categories picked, in their stored format; their
                               manifest entries give the category's id as `lineageId`
```

Each element is in the format its own page reads, so the archive is read back with the same
parsers (`importProjectsJson` with its migrations, `parseAuthorLibraryFile`,
`readTemplateFolder`, `parseLinkrPresetFiles`), and a file taken out of it imports on its page.
Two elements with the same name get `-2`, `-3`. Reading checks the manifest
(`parseArchiveManifest`): another `format` is not an archive, a `version` above
`ARCHIVE_VERSION` is refused as written by a later Study Designer (`too-new`); a version that
changes what an older one would misread needs a bump. A file the manifest names but the ZIP lacks,
or one that cannot be parsed, is reported and the rest imported; Word files of before are checked
as the export reads them (`inspectDocx`). A protocol imported with a template the library lacks
adds that template. Conflicts (`archive-import.ts`) reuse each kind's
partition and Replace / Keep both: `partitionImport`, `partitionAuthorImport`,
`partitionTemplateImport`, `partitionPresetImport` (same lineage, else same `entityId`),
`partitionCategoryImport` (same id, else a name shared in either language; *Keep both* names
the copy `Phase (copy)`). An archive written before badge categories reads as having none:
the kind is additive. Version 2 put each protocol in a folder with its attachments: a version 1
reader would have imported the protocols without their files, unawares, so it refuses them.
The import writes the attachments' bytes (`ImportedFile.attachmentFiles`) of the protocols it
takes, and deletes those a replaced protocol no longer holds. A protocol's attachment whose id this
browser already keeps for something (a protocol, a template, a cost table: `localAttachmentIds`)
is read under a new id, so that the file's bytes never replace another's; the dashboard's import
does the same. A ZIP over the import bounds (`zip-guard.ts`, see *Backup and exports*) is refused
as a whole (`too-large`); a protocol backup of a later version in the archive is reported
(`too-new`) and the rest imported. A folder's `README.md` and `README.fr.md` fill a language its
JSON lacks (`readmeWithFiles`: a forge may hold only those), for protocols, templates and cost
tables.

### Attachments

Files attached to a protocol, on the model of Linkr's README attachments (`use-attachments.ts`,
`AttachmentsDialog`, read for their behaviour): a Markdown text names one
`attachments/<fileName>`, an image with `![…](…)`, any other file with a link, and the app shows
it from this browser's copy.

- **Where**: the protocol holds each file's details, `protocol.attachments` (`ProtocolAttachment`:
  `id`, `fileName`, `mimeType`, `size`, `description` and its FR / EN `translations`,
  `createdAt`; absent on an older protocol, no migration). The bytes are in IndexedDB, database
  `linkr-sd-attachments`, store `files`, one record per attachment id
  (`attachment-store.ts`, thin): localStorage cannot hold files. Pure logic in `attachments.ts`
  (unit tested).
- **Names**: a file's name is kept as typed but made safe for a Markdown link and a ZIP path
  (spaces become dashes, punctuation dropped, `-2` when taken; `attachmentFileName`). The Markdown
  parser percent-encodes accents; `attachmentNameFromUrl` decodes them. A protocol read from
  storage or a file has its list normalized (`normalizeAttachments`, `protocol-shape.ts`): an
  entry without an id or a name dropped, a repeated id dropped, a name made a name alone (never a
  path) and unique, a safe name keeping its own (the Markdown cites it), a missing type taken from
  the extension.
- **Shared bytes**: an id is kept by duplicates, backups and imports, so a duplicate shares its
  source's bytes, which never change. The app deletes the bytes of the ids no protocol holds any
  more after a change of the state (`releasedAttachmentIds`, in `StudyDesignerContext`): an
  attachment or a protocol deleted, a protocol replaced by an import. Only ids the state held
  before are considered, so bytes another tab has just written are never touched. *Reset* of the
  protocols deletes the database.
- **Screens**: `AttachmentsProvider` (`context/AttachmentsContext.tsx`) gives the open protocol's
  attachments, a `blob:` address per file (made when the protocol opens, revoked when it changes),
  and add / update / remove. The *Attachments* section (`AttachmentsSection.tsx`, group *Conduct*)
  lists them: a drop zone in edit mode, a thumbnail or an icon, the name (opens a PDF, an image or
  a text in a new tab, downloads the rest), size and date, the sections whose text uses it
  (`attachmentUsage`, each a link to the section; a text in either language counts, the one the
  page does not show included), the description in the page's language, copy
  the Markdown, download, delete (asks first, and says when the file is still cited). The Markdown
  editor's paperclip opens `AttachmentPickerDialog`: a file dropped or chosen there joins the
  protocol and goes in at the cursor, or one already attached is inserted. A file pasted or
  dropped on the text does the same. Its preview and read view resolve `attachments/…` images
  and links (`MarkdownImage`, `MarkdownLink`); one not found shows its text. An image by its web
  address is shown as a link to it, never fetched (also in a concept set's description,
  `ConceptSetDescription`); a link opens in a new tab.
- **Exports**: the backup and the archive carry the files (see *Backup and exports*). The HTML and
  PDF exports embed the attached images a text shows (`buildExportData(…, { images })`, `data:`
  addresses, through `markdownToHtml`'s `urlTransform`) and list every attachment in an
  *Attachments* section. The Markdown export lists them with links and, when there are any, is a
  ZIP with the text and its `attachments/` folder. The Word export, the Word template export and
  the Linkr project do not carry them yet.

## Sections

The pages the app knows are listed in `lib/study-designer/sections-config.ts`
(`BUILTIN_SECTIONS`: label, icon, *advanced*), the ids the built-in documents and the routes know.

Which pages a protocol has, in which groups and order, under which names, and what each page
holds, is its **template's** choice (`lib/study-designer/protocol-template.ts`, unit tested):
`protocol.template`, present when the protocol uses a template other than the default; absent, it
follows `DEFAULT_TEMPLATE`, the
structure below (five groups: Study, Population and data, Analysis, Conduct, Outputs, one hue
each from `GROUP_HUES`). The sidebar (`templateNav`), the header (`templateSection`), the routes
(a protocol opens on its Summary, `firstSection`, from the dashboard and from a URL naming no page or a page its template lacks) and the report's colours
(`sectionHex`) read it. A template in a backup is checked on load and import
(`parseProtocolTemplate`, in `migrateProject`): an unknown section or hue, a repeated group or
section is dropped; one left with no group or section leaves the protocol on the default. A page
written as an app page of before (`kind: "builtin"`) is read as the default template's page of
that id, with the name, help, group and mode it was given. A link from one page to another (Data
collection to the variables and to the export, an attachment to where it is used) goes to the
page of the protocol's template that holds what it points at (`pageHolding`: a block, a tied
field, or any of an app page's), and is left out when the template has none. What
comes next (calls for projects, catalogs):
[planning/protocol-templates-plan.md](planning/protocol-templates-plan.md).

**No custom sections** (removed 2026-12-12, decided with the user): a template adds or removes
pages, so the app's free sections (a title and a text, in Advanced mode) went. A template's page
that held only that block is dropped when the template is read (`RETIRED_BLOCKS`), the default
template's included; a protocol's custom sections are moved on load or import to the end of its
README, each written one under its title as a level-2 heading (`customSectionsMarkdown`,
`persistence.ts`), and its attachments cited there count as used by the Summary.

**Every page is a page of fields** (`kind: "fields"`, `FieldsTemplateSection`): an id (a slug,
which names it in the URL; the app's pages keep theirs, `criteria`…), a label and help in each
language, an icon from `TEMPLATE_PAGE_ICONS`, and what it holds, in tabs or not. It holds three
kinds of items (`template-builtins.ts`, unit tested):

- **the app's blocks** (`type: "block"`, `BLOCKS`): the parts with behaviour behind them, which a
  template places but does not redefine: the identity (acronym, title, description), the study's
  type, objective, status, version and period, the authors, the analyses, the sample size
  calculator, and the whole tools (data model, concept sets, criteria, variables, data collection,
  timeline, references, attachments, scripts, backup & export). A page holding
  one whole tool alone lets it lay the page out (`pageWholeBlock`), under the page's name
  (`PageHeaderContext`). `blocks/BlockView.tsx` draws each. A template cannot configure them;
  the template editor and *Add a field* preview each as a protocol shows it, drawn with the
  example study in memory (`StudyDesignerPreviewProvider`), inert, marked *App block · preview*.
- **fields tied to the protocol's data** (`target`, `FIELD_TARGETS`): the context, the objectives
  and endpoints, the data sources' design and description, the sample size, missing data,
  software and regulatory texts. Their value is kept where the app keeps it (`targetValue`,
  `targetUpdate`), so the exports, the SQL and older backups read it as before; their type is the
  target's; the template gives their label, help, limits, *required*.
- **fields of the template's own**, below.

A block or a target comes once in a template; `protocolFieldValues` gives every field's value
under its id. The default template is made of the app's pages written this way. A field
(`lib/study-designer/template-fields.ts`, unit tested) has an id unique in the template, a type
(short text, Markdown, number with unit and bounds, date, date range, single or multiple
choice (in a drop-down list by default, several in a menu of boxes, or as chips; a tied choice
keeps the app's values, renamed only), yes / no, list, table of typed columns, expected file: files that join the protocol's
attachments, the field holding which ones, people: typed or from the directory, each with a role
the template offers or typed), a label, help and placeholder in each
language, *required*, a width (a quarter, a third, a half or the whole line, on a 12-column grid, `field-width.ts`), and the limits a call for projects sets
(characters or words, shown as a counter). Values live in `protocol.fields[fieldId]`, kept as
written: a field the template no longer has keeps its value, and every reader goes through
`readFieldValue`, which keeps only a value of the field's type. The page is
`sections/FieldsSection.tsx` (its tab in the URL), each field `fields/TemplateFieldInput.tsx` (a
table, people and files in `TableField`, `PeopleField`, `FileField`: a row, a person or a file with
something written is removed after asking).
The report, Word and Markdown exports write the app's data themselves, as the protocol's template
holds it (`document-view.ts`, unit tested): a section the template leaves out is not written
(`documentProtocol` empties it, but never what another part points to: the references, the
attachments, the variables the analyses use, the concept sets the criteria or variables use), and a
page or a tied field the template renamed is titled with its new name (`documentLabels`); a
protocol on the default template is written exactly as before. They add a page's own written
fields (`fields-output.ts`) after the app section the page stands for (`pageOrigin`, its first
block or tied field), or the one before it (`fieldsPagesPlacement`, `ownFieldsPage`); Word, HTML and Markdown
templates reach every field with `[[fields.<id>]]` and every page with `[[pages.<id>]]`; the Excel
export has a sheet of the template's own fields, a row per written one; the Linkr project carries them in its README (the Markdown
export). Such a template is made in the Templates page's editor (*Protocol
templates* below).

**Completion** (calls for projects): `fieldProblems` and `fieldsCompletion` check a page's
fields (a required field empty, a text over its characters or words, a number out of bounds, a
table with too few or too many written rows). The page shows what is left above its fields, the
sidebar marks the page with a dot, and the Summary lists the pages, each a link (*To complete*).

| Id | Content |
|---|---|
| `summary` | *Résumé* / *Summary*, every protocol's, above its template's groups, where a protocol opens, laid out as a Linkr project's Summary (full width and height, `wide`): the protocol's name, status, version, badges, title and description on top, with its creation date, creator and template; then tabs, left-aligned on a line as Linkr's. Overview (the README and the to-do list side by side; a task is ticked in read mode too), README (Markdown with attachments, `protocol.readme`), Licence (CC BY 4.0, CC BY-SA 4.0, CC0 1.0, another licence named with its text, or none; `protocol.license`, Linkr's `EntityLicense` shape; a standard one holds its official text once chosen, and links it); both the shared panels below, Tasks (the to-do list, sortable, added and edited in edit mode, `protocol.tasks`; notes in Markdown, `protocol.notes`: working material, in the backup but never in the documents nor the Linkr project). `SummarySection.tsx`, `lib/study-designer/protocol-summary.ts`. The licence goes in the report's identity and the Markdown export |
| `general-info` | Acronym, title, study type and objective, dates, version, status, authors (sortable) |
| `context` | Background and rationale (Markdown) |
| `objectives` | Primary and secondary objectives (Markdown) |
| `data-sources` | Data sources description |
| `concept-sets` | Concept sets, OHDSI format, from an installed data dictionary (Vocabularies page) or hand-made; sets are not fetched from a URL here, dictionaries are installed on the Vocabularies page. See *Concept sets* below |
| `criteria` | Inclusion / exclusion tree |
| `sample-size` | Sample size justification, with a calculator (see *Sample size calculator*) |
| `variables` | Variables, temporal anchors, time windows, aggregates |
| `data-collection` | The data collection table: its own columns (edited, reordered), and a preview with example ids (see *Data collection*) |
| `missing-data` | Missing data strategy |
| `analysis` | Statistical analysis plan |
| `timeline` | Study phases and their visualization |
| `regulatory` | Regulatory information |
| `references` | Bibliography: DOI lookup, BibTeX / RIS / pasted citations, Vancouver / APA / Harvard |
| `attachments` | The protocol's attached files: added, described (FR / EN), opened, deleted; where each is used. See *Attachments* below |
| `schema` | *Data model*: which data model the protocol uses (the default OMOP CDM v5.4 or one from the data models page), a summary of its tables, the full mapping as Linkr shows it (advanced) |
| `scripts` | The protocol's SQL files in Monaco (advanced), laid out as Linkr's SQL editor: the explorer (new file, *Regenerate* after a confirmation, download all, hide the explorer), then a toolbar above the tabs to save the open file (also Cmd/Ctrl+S) or download it. The three generated ones follow the protocol until edited; files can be added, renamed, deleted, and *Regenerate* goes back to the generated three (`scripts.ts`, stored in `protocol.scripts` once changed). As in Linkr, the files are edited in either mode of the app: an edit is a draft (an orange dot, `isScriptDirty`) until saved, kept while the site stays open, and closing its tab asks to save it or not; a generated file edited since carries a pen. A file's menu (rename, download, delete) opens on a right click, where it was clicked (`ui/use-context-menu-at.ts`); renaming boxes the name in place, the row keeping its height, as Linkr's file tree. The Linkr export writes them as they are |
| `export` | Backup (ZIP), reports (PDF, HTML, Word, Word template, Markdown), Excel, Linkr |

### Concept sets

`sections/ConceptSetsSection.tsx`, its parts in `sections/concept-sets/`.

- **The list** is a `DataTable` (`ConceptSetsTable.tsx`), 25 rows a page, with the columns the
  installed dictionaries' list shows too (`vocabularies/concept-set-columns.tsx`, as Linkr's):
  category, subcategory, name, items, dictionary, version, status; then the retained unit and
  values, and the organization. Version, status and organization are hidden by default (column
  menu, kept in `linkr-sd-concept-set-columns`). Category, subcategory, dictionary and status are
  filtered from a dropdown of their values (several picked, a search inside, *All* / *None*,
  `filter: "select"`, `ui/multi-select-filter.tsx`), as Linkr's; the name, the version, the unit and
  the organization from a text field. A click on a row (or on the name, for the keyboard) opens
  the set; the bin deletes it after `useConfirmDelete`.
- **Where a set comes from**: the Dictionary column is a badge, the dictionary's name (cut, in
  full on hover), or *Manual* for a set written in the protocol. The picker stores the name in
  `ConceptSet.dictionary` when it adds a set (dictionaries are installed per browser, so the
  name travels with the protocol, not an id); a set added before that shows its
  `metadata.sourceRepo`'s last segment (`conceptSetDictionary`, `concept-sets.ts`).
- **Several sets at once**: *Select* (as Linkr's Edit) puts a checkbox before each row, the
  header's checking or unchecking every row the filters show (`DataTable`'s `selection`); a
  click on a row then picks it. *Deselect all* and *Delete the selection (n)*, after a
  confirmation, sit at the left of the toolbar; *Done* leaves.
- **A set's page** has three tabs: *Concepts* (the default), *Labels* (where a new set opens, the
  cursor in its name) and *Unit and values* (`ConceptSetSettings`, `part`). Its concepts' table has
  the same *Select* as the list (deleting several after a confirmation). The units offered are the
  UCUM vocabulary's concepts imported on the Vocabularies page (`vocabularyConcepts`, `vocab-db.ts`);
  nothing is bundled: without UCUM imported, the field says so and links to that page.
- **Creating a set by hand** (`createConceptSet`) opens its page at once, the cursor in its name;
  there is no name field before it. A set left with no name in any language and no concept is
  dropped on the way back to the list (`isBlankConceptSet`).
- **Labels are written per language**: name, category, subcategory and description live in the data
  dictionary format's `metadata.translations.<fr|en>` (`name`, `category`, `subcategory`,
  `shortDescription`). The set's page edits those of the page's language (`getConceptSetLabel` /
  `setConceptSetLabel`, `concept-sets.ts`, languages in `CONCEPT_SET_LANGUAGES`); a field not yet
  written in it shows the other language's text as its placeholder. The protocol shows the labels
  of its language; `name` is the fallback where a language has none: the English name, else the
  French one. A set made before labels had languages shows its `name` in both until one is written.
- **Names are unique per language**: a name another set of the protocol already has in that
  language (case and spaces ignored, `isConceptSetNameTaken`) is flagged under the field. It is a
  warning, not a block. No new field, so no migration; the Linkr export carries no concept set
  metadata.
- **A set's concepts** are a `DataTable` (`ConceptItemsTable.tsx`); each is edited in a dialog
  (`ConceptItemDialog.tsx`). Adding one offers three tabs:
  - *Imported vocabularies*: searches the OHDSI concepts imported on the Vocabularies page
    (`useConceptSearch`, the hook the Concepts tab uses, over `searchConcepts`). Picking a result
    copies its CONCEPT row as stored (id, name, domain, vocabulary, class, code, standard flag;
    `conceptItemFromVocabulary`), plus exclude / descendants / mapped. A concept already in the
    set is shown, not offered. With no vocabulary imported, it says so and links to the
    Vocabularies page (new tab).
  - *Manual entry*: every field of an OHDSI concept, typed.
  - *Local concept*: a concept the site defines, absent from the OHDSI vocabularies. Id, name,
    domain, local vocabulary and code only; no standard flag, class, exclusion, descendants or
    mapped concepts (it is in no hierarchy; `cleanCustomConceptItem`). The id must be a whole
    number in the OMOP local band, **2 000 000 000 to 2 147 483 647** inclusive (the 32-bit
    signed maximum, as Linkr's `OMOP_CUSTOM_MIN/MAX`), and not already in the set; digit-group
    spaces are accepted. The next free id (highest local id of the protocol + 1, else
    2 000 000 000) is proposed. Logic in `custom-concepts.ts`. A local concept reopens in that
    form, and carries a *Local* badge in the table.

### Variables

`sections/VariablesSection.tsx`; a variable is added or edited in `variables/VariableDialog.tsx`
(`DialogShell`), in two tabs: **Information** (name, identifier, description) and **Definition**
(data type, concept set or computed, anchor, time window, aggregation). The Variables tab lists
them one line each (`VariableTable.tsx`): name and unit, what is measured, anchor, window,
aggregation; the name's tooltip gives its name, identifier and description. The Data collection
page lists their columns one line each too, their four dimensions cut to the line and in full on
hover.

- **The identifier is required**: it heads the variable's column in the data collection table,
  so it follows the column rule (`variableIdError` over `validateColumnName`: a plain SQL
  identifier, unique among the variables, case aside). It follows the name (`toSqlId`) until it is
  typed. The dialog's *Save* stays disabled while it is wrong.
- **Name and description are written per language** (`translations: { fr, en }`, the shared
  `lib/study-designer/localized-labels.ts`: `localizedLabel` to show one, `labelInLanguage` /
  `withLabel` to edit one), in the page's language: the English site edits the English labels in
  the same fields, as in Linkr, and a field not yet written shows the other language's text as its
  placeholder. `name` and `description` stay the labels shown where a language has none: the English
  ones, else the French ones; a variable made before keeps its own until English is written. The
  pages, the data collection table, the report and the Word, Markdown and Excel exports show the
  page's language (`pageLang()` in `ExportSection`); SQL and identifiers do not depend on it. No
  migration: a variable without `translations` shows its `name` in both languages. The example
  protocol's variables are written in both.

**Anchors, analyses and phases** carry the same `translations` on their name and description,
edited in the page's language too. An analysis left
unnamed takes its type's name in the language being written. The exports show the page's
language; the report puts the whole protocol in its language first (`protocolInLanguage`), so
the anchor timeline and the Gantt chart read `name` as they did. SQL comments keep `name`, the
labels' fallback. The example protocol's anchors, analyses and phases are written in both.

**A protocol's free texts** are in each language too (`protocol-texts.ts`, unit tested): its title,
description and the study type's and objective's *other*, every text and list tied to its data
(context, objectives, data sources, sample size, missing data, regulatory), its criteria groups'
names and free-text criteria, its budget lines' notes, its data collection columns' labels
(`dataCollection.<id>.label`), its tasks (`tasks.<id>.text`), and its template's own text, Markdown and
list fields, the text cells of its tables (`fields.<id>.<row>.<column>`) and the affiliations of its
People fields (`fields.<id>.<person>.affiliation`). Not the codes, numbers, dates, SQL, concepts,
references, the acronym or a criterion's `customConceptName` (no page writes it). The protocol
keeps each where the app reads it, the English text when one is written, else the French one
(`keptValue`), and beside them `texts`
(`{ fr, en }`, by key: `context.content`, `criteria.<id>.label`, `fields.<id>`). The app's reducer
runs on the stored protocols (`reduceInLanguage`): the page shows each in its language
(`stateInLanguage`, `protocolView`: a text not written in it shows the other language's), a section
the page changes runs on that view and what it changed is written in the page's language
(`commitView`); a protocol made on a page has its texts in that language (`writtenIn`); an import,
a duplicate and a replacement by a file (`REPLACE_PROJECT` with `asStored`) are stored as they are.
A change of template keeps a field's texts in both languages while the field is kept.
A text of before, with no language, stands for both; once one is written, it is kept as the other
language's. A text written empty is empty, no longer the other language's. A page names, under its
title, its texts that show the other language (`fallbackTexts`, *Not written in English yet, shown in
French: …*). The exports, given the page's view, are in its language.

## Vocabularies

`/vocabularies` (`/en/vocabularies`) holds the reference terminologies a protocol draws on, on
Linkr's model (`features/warehouse/vocabularies`): a landing with two cards, then one section per
kind, `?section=ohdsi` or `?section=dictionaries`, each with a browse tab and a manage tab
(`?tab=manage`, through `useUrlTab`). The installed dictionaries are cards (`DictionariesPanel`: their source, sets and sync date):
a click lists the dictionary's sets (the browse tab, its Dictionary filter set), the "…" menu
updates or deletes it. The page is
`components/study-designer/vocabularies/VocabulariesApp.tsx`; its labels are the same `sd.*`
table (`getStudyDesignerLabels`). An error reads in the page's language: a label key as such,
any other (the browser's, IndexedDB's) as a generic message with its own text as the detail
(`describeError`, `VocabErrorLine`, `labels.tsx`); a server's refusal by its code. The logic is
ours: Linkr's app is AGPL, so only its Apache-2.0 format package (`dictionary-files.ts`) is copied.

**One store, two places** (`vocabularies/vocabulary-store.ts`): the pages and pickers read and
write the vocabularies and dictionaries through it. Client-only it is this browser's IndexedDB and
the import worker, below; in server mode, the instance's, on the server (*On the server*, at the
end of this section).

**Storage** (client-only): one IndexedDB database, `linkr-study-designer-vocabularies`
(`lib/study-designer/vocabularies/vocab-db.ts`), version 1:

| Store | Key | Indexes | Holds |
|---|---|---|---|
| `dictionaries` | `id` | | One row per data dictionary: name, repository and branch, synced commit and date, counts |
| `dictionaryConceptSets` | `id` (local) | `dictionaryId` | Its concept sets: the set as the app's `ConceptSet`, its file path, its `uniqueId` |
| `dictionaryUnits` | `dictionaryId` | | Its unit conversions and recommended units (kept; nothing reads them yet) |
| `vocabularies` | `vocabularyId` | | One row per OHDSI vocabulary: name, version, ATHENA release, concept count, domains, `incomplete` while an import writes it |
| `concepts` | `conceptId` | `vocabularyId`, `conceptCode`, `words` (multi-entry) | The CONCEPT rows, with the lowercase words of the name |

The database opened, a tab still holding an older version blocks an upgrade: the open fails with
a message (`VOCAB_DB_ERRORS.blocked`) instead of hanging; a connection the browser closes is
opened again on next use. A store that cannot be read is an error on the Concepts tab, not a
library with nothing imported.

**Data dictionaries** (`dictionary-content.ts`, `dictionary-source.ts`): a repository with
INDICATE's layout (`concept_sets/*.json`, one OHDSI concept set per file; `units/…`;
`config.json` for the title). Read from a public GitHub repository (the branch's head through the
GitHub API, then the files from raw.githubusercontent.com) or from a ZIP of it (the forge's top
folder is dropped). The address is a repository on github.com itself (https or ssh, owner and
name of GitHub's characters, never `.` or `..`: `githubRepoOf`), or a branch's (`…/tree/<branch>`,
whose branch is the one read); each file's path is encoded segment by segment in its raw URL. A
listing GitHub cut short (`truncated`) is refused, as one file that fails to load fails the read:
a missing file would read as removed, and the sync would delete its set. GitHub's hourly limit
(403, 429) is said as such. A sync is previewed (added, updated, removed, unchanged), then applied in one
transaction. Sets are matched on `metadata.uniqueId`, else their file; an updated set keeps its
local id. A set's id in the app is the file's `id`, so sets from the INDICATE repository keep the
ids the earlier built-in INDICATE catalog gave them. INDICATE is offered as a suggestion on the
manage tab; nothing is fetched until the user installs it.

The protocol's concept set picker (`variables/ConceptSetPicker.tsx`, `DictionarySelector.tsx`)
lists the installed dictionaries. Adding a set copies it into the protocol, with its resolved
concepts when the dictionary's GitHub repository publishes them
(`concept_sets_resolved/<n>.json` at the synced commit, fetched on that click), else its
expression's items; when that fetch fails, the set is added with its expression's items and a
notice says so. The picker (`ConceptSetPicker.tsx`, with `ConceptSetPickerCatalog.tsx` and
`ConceptSetPickerDetail.tsx`) is a `DialogShell`; its sets and a set's concepts are `DataTable`s,
and a set's long description is Markdown without raw HTML (`ConceptSetDescription.tsx`).

**OHDSI vocabularies** (`athena.ts`, `zip-reader.ts`, `athena-import.worker.ts`,
`athena-client.ts`): an ATHENA download, as its ZIP or its CONCEPT and VOCABULARY files (CSV or Parquet). A Web
Worker streams it: the ZIP's central directory is read from the end of the file and the entry
inflated by the browser's `DecompressionStream` (no library, nothing held whole in memory), the
lines parsed (tabs, ATHENA's format; quoted commas accepted) and written in batches of 5,000.
An entry gives exactly the bytes the directory announces (a deflated entry inflating to more fails
as damaged), and a directory pointing outside the file is refused. A concept id is digits only:
an empty or malformed one is skipped, never stored as concept 0.
The same tables in **Parquet** (`CONCEPT.parquet`, `VOCABULARY.parquet`, as Linkr, DuckDB or
pandas write them, picked or in the ZIP) are read by `parquet-table.ts` with hyparquet (MIT, pure
JS, in the worker only; every codec through `hyparquet-compressors`), a row group at a time, the
needed columns only, their cells given as the CSV's (`readTable`, one reader for both): a Parquet
file inside a ZIP is read whole first, since Parquet is read from its end, up to 1 GB
(`PARQUET_IN_ZIP_MAX`; past it, the import says to extract the file).
Inspecting the download counts the CONCEPT table's rows per vocabulary; VOCABULARY.csv gives the
preview (new, same version, other version) and the release (the `None` row). ATHENA's
VOCABULARY.csv lists every vocabulary, the download only those asked for: a vocabulary the CONCEPT
table does not hold shows as *not in this download*, cannot be ticked, and keeps what the library
has of it (`planImport`, `athena.ts`: only the ticked vocabularies the table holds are replaced).
Importing a vocabulary first marks its library row `incomplete`, then clears its previous
concepts; the mark goes when the import ends. Reading and importing can be stopped (`AbortSignal`
on `inspectAthena` / `importAthena`, which ends the worker): a vocabulary whose import stopped
halfway, or whose tab closed, shows as *Incomplete* in the library, to import again or remove. Only CONCEPT and VOCABULARY are
read. The Concepts tab is a table whose columns search, as Linkr's concept tables: the id, the name
and the code each from their column's field, run on Enter (a ↵ mark says so), the vocabulary, the
domain and the standard status from their column's dropdown (several values each,
`ConceptFilters`); nothing outside the table. The index reads one field (the id, else the code,
else the name) and the others narrow its result. It searches by id (key), code (index) and name: the longest query word is
looked up as a prefix in the `words` index, the other words checked on each candidate; 100
results at most. Measured in Chromium: ~35,000 concepts imported per second; searches answer in
tens of milliseconds on 300,000 concepts. The search (debounce, filters, late answers dropped) is
`hooks/use-concept-search.ts`, its table `ConceptSearchPanel.tsx`; the
protocol's concept dialog uses both to add an imported concept to a set (*Concept sets* above).

**On the server** (server mode; `server-vocabularies.ts` on the site's side, `app/vocabularies.py`
on the server's), as Linkr keeps its workspace vocabularies: one library for the instance,
imported once by the admin (`vocabulary:import`), read by every account. The import and remove
buttons, and the dictionaries' *Add*, *Update* and *Delete*, show only to the admin.

- **Concepts as Parquet, not in the database:** each vocabulary is one file,
  `vocabularies/concept/v-<hash of its id>.parquet` in the data folder, written by DuckDB with a
  normalised name column for the search; its summary (`LibraryVocabulary`) is a row of
  `vocabularies`. A file is written beside its place and moved in whole: a search never reads half
  of one.
- **The import is an upload, then two jobs:** the files picked are uploaded once, in chunks
  (`/vocabularies/uploads`, each chunk at the offset the last one ended), at the inspection; the
  import that follows reuses the upload, which goes once it is imported (or a day after it was
  left). *Inspect* takes CONCEPT and VOCABULARY out of a ZIP (only those two, each counted as it
  is written, within `SD_MAX_VOCABULARY_GB`), counts the concepts per vocabulary and reads the
  release; *import* reads CONCEPT once into a staging file ordered by vocabulary, then writes
  each ticked vocabulary from it. The page polls the job (`/vocabularies/jobs/<id>`); cancelling
  stops it between two vocabularies, the one being written left *Incomplete*. One import at a
  time per instance. The jobs live in the server's memory, so it runs as one process.
- **Reading as the browser reads:** a tab-separated CSV with no quoting (ATHENA's), a
  comma-separated one with quotes, or Parquet; a row with no whole-number id or no vocabulary is
  skipped; a name's words are its runs of letters and digits, lowercase, and a query matches when
  each of its words starts one of them. `GET /concepts?q&vocabulary&domain&standard&limit`
  answers `{concepts, more}`, ranked as the browser ranks (the id, the code, the exact name, then
  standard ones and shorter names); `GET /concepts/<id>`; `GET /vocabularies/<id>/concepts` (UCUM's
  units, for the unit picker).
- **Data dictionaries** (`routes/dictionaries.py`): the site still reads a dictionary's repository
  or ZIP itself and works out what changed (`planDictionarySync`); it then sends the dictionary
  whole (`syncedDictionary`, `syncedConceptSets`): its summary, every concept set it keeps, its
  units. Rows `dictionaries` and `dictionary_concept_sets`.

## Criteria

A tree of groups (`AND` / `OR`, each group or criterion can be excluded or disabled) rendered by
`criteria/CriteriaGroupNodeComponent.tsx`. Criterion types, one form each in
`criteria/criteria/`: age, sex, death, period, duration, care site, concept, free text. A concept
criterion picks one of the protocol's concept sets (`ui/select`); it keeps the set's id, which the
SQL reads at build time, and a copy of its ids and names, which the Linkr export and the summaries
read. How each type reaches the SQL: *SQL generation* below.

## Data collection

The table a study fills in while collecting its data, one row per patient, hospitalization or
unit stay. A protocol keeps its own columns in `dataCollection.columns`
(`DataCollectionColumn`, `types.ts`): an `id`, a `name` (an SQL-style identifier, the header in the
file), a `label`, and a `kind`: one of the three identifiers on OMOP's levels (`patient_id` for
`person`, `visit_id` for `visit_occurrence`, `visit_detail_id` for `visit_detail`), `date`,
`datetime` or `other`. New protocols start with eight columns (`createDefaultDataCollectionColumns`,
`defaults.ts`): the three ids, the birth date, and the admission and discharge date-times of the
hospitalization and the unit stay. Those carry a `builtIn` key and an empty `label`: their label is
translated (`sd.dataCollection.col.*`) until the user writes another, so a protocol reads in the
interface's language. Changing it back to the proposed label, or clearing it, returns to the
translation.

The page (`sections/DataCollectionSection.tsx`, `sections/data-collection/`) lists the columns:
drag to reorder, edit in a dialog (label, name, content; the name follows the label while it has
not been typed, and must be a plain identifier not used by another column or a variable,
`validateColumnName`), delete after confirming. Below, a `DataTable` previews the table: the
protocol's columns, then one per variable (its `sqlId`, else its name as an identifier),
`dataCollectionTableColumns`; a header's tooltip gives its label. The 15 rows are made up
(`buildExampleRows`): sequential ids, 4, 5 and 6 digits for patients, hospitalizations and unit
stays, where a patient has one to three hospitalizations and a hospitalization one to three
stays; one row per item of the finest identifier the table has; every other cell empty. The page
says they are example data. Column visibility in the preview lasts for the visit.

The Excel export writes the same `dataCollectionTableColumns` (see *Backup and exports*), so the
preview and the file agree. The reports, the Markdown and the Linkr project do not include the
table.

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
  normal-approximation formulas (Fleiss; Cohen), except two means, a two-sided t test: the
  normal formula iterated on Student's t with 2n − 2 degrees of freedom (64 per group for d = 0.5,
  α 0.05, power 80 %, as G*Power and `pwr.t.test`). Student's quantile is the normal one past
  1,000 degrees of freedom. One deliberate departure from `pmsampsize`: the MAPE criterion (B2)
  takes min(φ, 1 − φ), as van Smeden's formula was derived for φ ≤ 0.5 and the error is the
  same when the outcome's values are swapped; `pmsampsize` puts φ in as given.
- `lib/study-designer/sample-size-methods.ts`: the method list, the inputs of each, the R²_CS
  sources (Nagelkerke R² × max(R²_CS), an existing model's R²_CS, or its likelihood ratio χ²), and
  the inserted text.

An info icon beside the calculator's title cites the sources, with a link to the paper's DOI.

## Data models

A data model (Linkr's *schema preset*; *modèle de données* in French) says where a warehouse
keeps patients, visits, event tables and concept dictionaries (`SchemaMapping`, `types.ts`: one
block per table, a subset of Linkr's mapping format v1). The SQL builder reads it. Data models
are managed outside protocols, on their own page; each protocol picks one.

**Read-only here: made and edited in Linkr.** Study Designer installs, imports, shows, exports
and deletes data models, but does not create, edit or duplicate them, so that one mapping editor
is maintained, Linkr's. The list and a model's page say so (`LinkrEditingNote`), with a link to
Linkr's documentation on schemas (`linkrDataModelDocsUrl`, `data-model-view.ts`). Models created
or edited in an earlier Study Designer stay as they are and read like the others.

**No model ships with the app.** A new protocol starts on the OMOP CDM v5.4 mapping of
`createDefaultSchema()` (`defaults.ts`, `presetId` `omop-5.4`), so its SQL works at once; every
other model (OMOP CDM 5.3 and 5.4, MIMIC-III, MIMIC-IV…) comes from Linkr's catalog, an import or
a protocol's own mapping, so that each is maintained in one place, Linkr's. Study Designer shipped OMOP CDM
5.4 and 5.3, MIMIC-IV and MIMIC-III as read-only built-in models until then: a protocol saved on
one keeps its copy (`presetId` `omop-5.3`, `mimic-iv`, `mimic-iii`, still in `SchemaPresetId`, or
an edited `omop-5.4`) and reads as a model this browser does not hold (below). The tests keep
the MIMIC-IV mapping as a fixture (`lib/study-designer/testing/legacy-mappings.ts`).

**Storage** (`lib/study-designer/data-model-library.ts`, `hooks/use-data-model-library.ts`):
`localStorage` `linkr-sd-data-models`, `{ version: 1, models }` (`SchemaPresetSaved[]`), read as
the author directory is (`useSyncExternalStore`, a window event and the `storage` event), so the
data models page and the protocol app read one store and follow each other's changes, across
tabs too.

**The page** (`/data-models`, `/en/data-models`; `components/study-designer/data-models/`,
sidebar entry after Templates, `Database` in sky, Linkr's colour for schema
presets):

- **Data models**: the user's models (imported, installed from a catalog, saved from a
  protocol): a search, then their cards. With none, an empty state points to the import
  dialog, on its catalog tab (*Browse the Linkr catalog*) or its file tab (*Import*). A card (click, Enter or Space) opens the model's
  page. Its menu: open, export for Linkr, delete (asks first; protocols keep their copy).
  *Import* (the import dialog, see *Catalog*) takes a Linkr preset ZIP, or the JSON file an older
  Study Designer exported, a git repository holding a preset, or a catalog's `schema-preset`.
- **A model's page** (`DataModelPage.tsx`) is the same island at `?model=<short id>`
  (`lib/study-designer/data-model-routes.ts`: the first 8 characters of the id, longer only if
  two models share them, as protocols are named; a readable id such as an older model's stays
  whole). Opening it is a Back step (`navigate`, `use-location.ts`); the browser's Back and the
  header's back link (*Data models*) return to the list, with the keyboard on the model's card.
  The page moves focus to its title and puts the model's name in the window title. Its header: the
  back link, the name, *Export for Linkr* and *Delete* (asks first, then returns to the list);
  then the note on Linkr, a warning when the model holds parts Study Designer does not show, and
  its mapping (`schema/DataModelMappingView.tsx`), nothing else. An address naming a model this
  browser does not hold says so, with the back link. The DDL a model came with is not shown, but
  is kept and exported back. The mapping
  view is Linkr's read-only mapping, rebuilt here (Linkr's is AGPL): tabs *All* / *Patients* /
  *Stays* / *Concepts* / *Events* with a dot of the subject's colour, one block per relation with
  a tinted header, its table, and its mapped columns under Linkr's contract names (`patient_id`,
  `start_datetime`…, as `toLinkrMapping` writes them; `mappingRelations`), the gender values in
  the patient block, the first dictionary marked *default*. Not shown, as Study Designer does not
  hold them: Linkr's README, licence and versioning tabs, the DDL and mapping diagrams, a
  relation's SQL, unit stays, notes, drugs apart from events (they are event tables here), an
  event table's dictionary.

**In a protocol** (`sections/SchemaSection.tsx`, *Data model*, advanced): a select of the
user's models (`useApplySchema`; the current mapping first when it is not one of them), a link to
the page, and the full mapping its SQL reads, every column shown as Linkr shows it
(`schema/DataModelMappingView.tsx`, the view of a model's page). The protocol
keeps a copy of its model's mapping in `schema` (`presetId` names the model), which the SQL
builder, the exports and its backups read: a protocol stays complete on another computer, and
the data model of `StudyProtocol` is unchanged. `protocolDataModel` tells which model that is:

- `library`, one of the user's models, *outdated* when the model changed since (a newer version
  imported over it with *Replace*, or updated from the catalog: a notice, and *Update* takes the
  new mapping);
- `default`, the untouched OMOP CDM v5.4 mapping a new protocol starts on (`isDefaultMapping`),
  shown as *OMOP CDM v5.4 (default)* with a notice on where other models come from and a link
  to the Catalog page, on its data models (`/catalog?type=schema-preset`). It is the select's current item while the
  protocol is on it, never an option to go back to: OMOP CDM v5.4 comes from the catalog like
  any other model;
- `custom`, a mapping edited in the protocol before models had their page;
- `missing`, a model this browser does not hold (deleted, from a removed built-in, or the
  protocol came from elsewhere).

The last two offer *Save to my data models*, which stores the copy as a model and links it
(no editor involved: `newDataModel`), so it can be found again, reused, or exported to Linkr to
be edited there.

Exchange with Linkr (`lib/study-designer/linkr-*.ts`):

- `linkr-format.ts` holds `LINKR_TARGET_VERSION` (**2.4.7**), the one place that says which Linkr
  release the format follows, and what is copied from Linkr's format package
  (`packages/linkr-format`, Apache-2.0): version stamps (`appVersion`, `minAppVersion`), slugs,
  the canonical key order of a mapping.
- `linkr-schema.ts` converts a mapping: Study Designer → Linkr's format v2 (one relation per class,
  `from` + `fields`), Linkr v1 or v2 → Study Designer. A schema-qualified Linkr table becomes
  `schema.table` here. What Study Designer cannot show (notes, unit stays, joins, SQL expressions
  or filters, a separate death table, MIMIC-IV's birth year from anchor year and age) is listed
  as `unsupported`; the import notice says so.
- `linkr-preset-io.ts` reads and writes Linkr's preset folder (`entity.json`, `mapping.json`,
  `schema.ddl`; `<entityId>.zip`), also the older `preset.json` with the mapping inline, and the
  `{ label, mapping }` JSON Study Designer exported before. A model imported from Linkr keeps its
  files (`linkr`: manifest, mapping, DDL), so exporting it gives them back unchanged (author,
  organization, licence, DDL, the v1 or v2 mapping), with the current name, lineage and version
  stamp. A model edited in an earlier Study Designer has no Linkr mapping left (the edit dropped
  it): its export writes its own mapping (`toLinkrMapping`), with the manifest and DDL it kept.
- Importing (file or catalog) goes through `data-models/use-preset-import.tsx`: a model already saved
  (same `lineageId`, else same `entityId`, `schema-presets.ts`) asks **Replace** / **Keep both**
  in `ImportConflictDialog`, as protocols do. A tree of another Linkr kind, or one whose
  `minAppVersion` is above `LINKR_TARGET_VERSION`, is refused with a message.
- `linkr-catalog.ts` reads a catalog's `catalog.json` through the GitLab API v4 raw-file route
  (the one that allows cross-origin reads); an install reads the model's repository as a ZIP
  (`git-import.ts`, see *Catalog*).

### README and licence

Protocols, templates and cost tables, the entities that are shared, each have a **README** and a
**Licence** tab, as Linkr's. A README is in each language, as Linkr's (`{ en, fr }`, `readme.ts`,
unit tested): the JSON holds both, an entity's folder has each as its file (`README.md` the English
one, `README.fr.md` the French one, `writeReadmeFiles`); the panel shows the app's language, else the
other one with a line saying so, and *Edit* writes the app's language only (from the text shown,
named above the editor). A README of before, a bare string, stands for both languages (`readReadme`,
as Linkr backfills one); the export placeholder `readme` is the app's language. Reading a folder, a
language its JSON lacks is taken from that language's file (`readmeWithFiles`): a repository edited
on its forge may hold only the files. The JSON wins where both have one. A file of the previous
Study Designer gets the README part for what found no place in the importing page's language only. This Study Designer's
own README (its Summary page) is the same. A template's and a cost table's README hold files as a protocol's does
(`attachments` on the entity, the bytes in the attachments' IndexedDB, `AttachmentsStoreProvider`;
`entity-attachments.ts`, unit tested): their ZIP, the archive and a catalog install carry them in
`attachments/<fileName>`; a file goes from IndexedDB once no protocol, template or cost table holds it
(`releaseEntityAttachments`: a file removed, an entity deleted or replaced). The panels are as Linkr's (`ui/EntityReadmePanel.tsx`, `ui/EntityLicensePanel.tsx`). Each takes
the whole page, read by default, its buttons at the top right. The README: *Attachments* (when the
entity holds files: `AttachmentsManagerDialog`, drop or choose, copy a file's Markdown, delete after
asking) and *Edit*; editing, the text beside its rendering (`MarkdownEditor` `split`: the two panes
resized from the bar between them, by drag or arrow keys, a double click back to halves, the share kept
in `localStorage` `linkr-sd-markdown-split`), *Cancel* and *Save* (or Cmd/Ctrl+S), nothing kept until
saved. The text reads justified (`JUSTIFIED_TEXT`; tables and code left-aligned). Links read as Linkr's: in the primary colour,
underlined, greyed on hover, the same visited or not, a web link with a small arrow. The licence:
none yet, *Choose a licence*; chosen (the licences as cards, and one of one's own), its official text
opens in the editor beside its rendering (the three Creative Commons texts are bundled,
`license-texts/`, loaded on demand by `loadLicenseText`), kept on *Save*; set, its name, what it
allows, a link to its official text and its text, with *Change*, *Edit* (any licence, its text) and
*Remove* (after asking).

### Cost references

**The page** (`/cost-references`, `/en/cost-references`; `components/study-designer/cost-references/`,
sidebar entry after People & organizations, `Coins` in emerald), the budget plan's first step
(`docs/planning/budget-plan.md`): the tables a budget takes its costs from. A list (Import, New, a
card each: currency, version, the
organisation, the validity, how many rows; its menu edits, duplicates, exports, deletes after asking) and,
at `?table=` (`cost-reference-routes.ts`, a short id), a table's page with three tabs: **Costs** (its rows), a
Linkr table (`CostRowsEditor`: sorted and filtered in its header, the nature, the period and the
source from dropdowns, columns shown or hidden, *Select* to delete several), a row added and edited
in its dialog; **README** and **Licence** (the
shared panels, *README and licence* below). Every change is kept at once. What the table is is edited
as Linkr's entities are, from its chip in the header (`ui/HeaderEntityChip.tsx`: Edit, Export,
Delete; a click or a right click) or its card's menu, in `CostTableDialog`, the dialog that also
creates one: **General** (name and description in each language, edited in the page's; currency;
the employer or funder, an organisation of the directory whose name the table keeps), **Sources**
(each a document with its address and date, which a row can cite) and **Metadata** (its version,
set by hand, `VersionField`, no history as Linkr; its validity). The new template dialog wears the
same tabs (General, Metadata).

**The model** (`lib/study-designer/cost-references.ts`, unit tested). *New table* asks a name (the
rest optional). A table is a list of rows of **one shape** (decided 2026-12-15): what it is (each
language), its **nature** (`personnel`: a job's loaded cost, gross pay and the employer's
contributions together, as calls and hospitals give it, which a budget line counts in months and a
share of time; `other`: a platform, a licence, a trip, counted in quantity), its **amount** and
what it is **per** (`month` by default, `year`, `day`, `hour`, `unit` with the unit named, `once`
for the project), a source, a note; whether its amounts include VAT. No index, no contribution
rate: a loaded cost is typed. Percentages (management fees, overheads) are no rows: they are rules
of a budget (`docs/planning/budget-plan.md`). A new row follows the last one's nature and period.
A table of before (a salary grid, unit costs, rates) is read as rows: a grid's profiles at their
loaded monthly cost (from an index and the value of index 100 or a gross typed, and the employer's
rate, a row per status when there were several), unit costs as other costs per their unit (their
category in the note), rates left out.

Amounts are integers in **cents** (and a budget's rates in **basis points**), rounded once per computation, so a
budget's totals never drift; amounts are read as typed in either language ("1 234,56",
"1,234.56", "1.234" for 1 234) and refused rather than misread (`parseAmount`: thousands only in
real groups of three whose first is not "0", at most two decimals, never negative, at most ten
billion: "0,023" or "1,2,3" are no amounts). Rates (`parseRate`) and a line's quantity and
duration (`parseDecimal`, a lone mark there the decimal one: "0,125") follow the same rules. A
negative amount from a file reads as 0. Each row may cite a source and hold a note. A table carries its lineage as a template
does (`{ table }`; a list of versions written before is not kept; a fingerprint ignores dates,
authorship and key order). Kept in `localStorage` `linkr-sd-cost-references`
(`{ version: 1, tables }`). A table travels as Linkr's entity tree
(`study-designer-cost-reference-<slug>.zip`: `entity.json`, type `cost-reference`; `cost-table.json`,
the table; `README.md`); *Import* (the import dialog: a ZIP, a git repository, or a
catalog's `cost-reference` entries) asks Replace or Keep both when its lineage is here; the same
table twice in one file arrives as two, the second recording the first. The
archive holds them (`cost-references/<slug>/`); *Reset* has a line for them (the tables and their
READMEs' files; the default tables come back). **Study Designer ships
no figures**: tables come from the documents the user or a funder provides, each citing them.

### The Budget field

A template adds the protocol's budget as one of the app's blocks (`budget`, `BUDGET_BLOCK`), which
no template starts with: *+ Field* offers it among the app's items (`unusedAppItems`), with its
default settings (no section, no rule). It is on no page of the app (`BlockSpec.section` unset):
the documents write it on its template page, as a field of the template's own (`ownFieldsPage`
keeps it), as tables (`budget-output.ts`: a table per section holding lines, named by its path,
its total in bold; the totals; the split per organisation). A table's `strong` rows are written
in bold and its `numeric` columns at the right in the report, Word and Markdown.

**Its settings**, on the template's field (`TemplateField.budget`, `BudgetConfig`, read by
`readBudgetConfig`), set up from the block's settings in a dialog (`BudgetSettingsDialog`): the
currency; the **sections** a protocol starts with, as many as wanted, each with sub-sections
nested freely, named in the page's language, moved among their siblings, deleted with their
sub-sections, each with an optional **cap** (`BudgetCap`, set in a popover: an amount, a share of
the direct costs or of the total, or both); the **rules in percent** (management fees, overheads, file fees): a name, a rate, an
optional cap, whether a protocol sets its own rate, and what it applies to (`RuleBaseField`): the
direct costs (every line), the total so far (`onTotal`: the lines and the rules before it, a fee
on the whole), or the sections picked. A rule on sections that names none (none picked yet, or
every one it named deleted) applies to **nothing**, never to every line: it keeps
`onSections`, and the dialog, the totals and the documents say "no section". A rate above the
rule's cap is said to be held at it. Changing the currency says that the amounts protocols
already hold are not converted.

**The protocol's budget** (`protocol.budget`, `ProtocolBudget`, read by `readBudget` on load and
import): its lines, the rates it set, and, once it changed them, **its own sections** (`sections`:
added, renamed, moved by a handle among their siblings, deleted with their sub-sections and their
lines; the template's are only where it starts) and **its own percentages** (`rules`, after the
template's, no cap). `budgetLayout` gives the sections and rules the protocol shows. The block
(`budget/BudgetBlock.tsx`) draws a card per top section, its sub-sections nested inside, each with
its lines (a `DataTable` whose rows move by a handle while editing) and its total, its
sub-sections' included; then the totals (each top section, the direct costs, each rule with its
base and rate, a template's set here within the cap when it allows it, the protocol's own edited
or removed here, the whole) and the split per organisation. A line is added and edited in a
dialog with two tabs: General (its section, the one it was added from; what it is; the
organisations it is for, the directory's, several: equal shares or shares typed, which must make
100 %; a note) and Cost (a cost reference row to copy, its table then the row found by typing in a
`SearchSelect`: its label, nature, amount and period, with the table's lineage, version, currency
and VAT, `lineFromCostRow`; only tables in the budget's currency are offered, the others listed
disabled with the reason; or typed: its nature, amount, period, quantity, a share of time for
personnel, and duration); its cost shown under both. A new line's duration (a year of months) is a
default until one is typed: a row picked gives its own (one year for a cost a year); a duration
typed is kept, counted in the row's period where that is exact. A share that is not a percentage
stays shown, marked, and holds *Save*. The block warns when lines come from a table in another
currency than the budget's (their amounts read in it, not converted) and when VAT-included and
VAT-excluded costs mix. The dialog (`BudgetLineDialog.tsx`), the totals (`BudgetTotalsCard.tsx`)
and a rule's rate (`RateField.tsx`) are files of their own.

**Caps** (`budgetCapChecks`): each capped section of the template the protocol still has (by id:
one it renamed or moved keeps its cap, one it added has none; a protocol's sections never carry
caps of their own) shows its cap beside its name, amber once its total goes over, and the block
lists the caps exceeded at its top. A warning, never a block.

**Updates from the cost references** (`budgetUpdates`, `applyBudgetUpdates`): a line copied from
a cost row keeps the table's lineage, version and row, and the row's values as they were copied
(`source.copied`). When the row's values in the library no longer match them (the table edited,
its version the same or not; another version imported over it, an older one included, said
*older version*; a line changed by hand is no table change), when its currency or VAT is no longer
the one copied, or the table is at a newer version (`compareVersions`, `linkr-format.ts`, the one
comparison of versions), the block says so above the sections, in reading as in
editing (and the line shows a mark). While editing, *See the updates…* opens a dialog
(`BudgetUpdatesDialog`) listing each line side by side: its table and versions (*table edited*
at the same version), its amount and its cost before and after. The lines picked take the row's
current amount, period and nature (`updateLineFromRow`; their label, quantity and organisations
kept, the source's version and copied values moved on); their duration is counted in the new period
where that is exact (`convertDuration`: 12 months are 1 year), else set as a new line's and said
to check (a month in days). A line whose row is gone from a newer version, or whose table is in
another currency than the budget (`blocked`), is shown, not updated. Nothing changes until the user applies it. A line
copied before the copied values were kept compares the row with its own values.

A line's cost cell shows, on hover, how it is counted (`lineFormula`): its amount per its period,
× its share of time or quantity, × its periods, then the cost.

**The computation** (`lib/study-designer/budget.ts`, unit tested, pure): a line costs its amount ×
its quantity × its periods (`lineTotal`; no periods for a unit or a flat amount); a section's total
holds its sub-sections'; a line in no section the protocol has is listed apart; a rule's amount is
its rate on the lines of the sections it names (every line on the direct costs), or on the total so
far for a rule on the total, rounded once on that whole base, then shared among the organisations
in proportion to their part of it (`splitAmount`, as each line is split in cents, the cents left
going to the largest remainders), so that the organisations' totals add up to the whole, cent for
cent. A budget read from a file gets unique line ids.

### Catalog

**The page** (`/catalog`, `/en/catalog`; `components/study-designer/catalog/`,
sidebar entry before *Versioning & export*, Linkr's `Store` icon), laid out as Linkr's Catalog page
(`CatalogBrowser` with `header`): the title and description, the catalog picked among this
browser's at their right with the gear (*Manage catalogs*); under them *Want to share your work?
Open a merge request on linkr-catalog*, *Updated <date and time>* and *Refresh*; then the list
page's toolbar (`ListPageToolbar`: filters by type, tag, author and organisation, a sort by name or
date, the search; `?type=` ticks one type) and the entries of the types Study Designer installs
(`protocol-template`, `schema-preset`, `cost-reference`; others are dropped), each a card as
Linkr's: its type, icon, name, version and menu (open in the app when here, open its repository),
a line of description, its badges (the app too old, its status, its tags), then its author, its
licence and *Install*, *Update* (here at an older version, by lineage) or *Installed* (installs
again, asking Replace or Keep both). A click on a card opens the entry in the app when it is here,
else its repository. Nothing is fetched until *Load the catalog*. An install reads the entry's
repository and adds it as an import does, asking when it is already here. An entry may name a
repository on any https site: when it is not the catalog's own site, *Install* first names that
site and asks (`sd.catalog.otherHost`); the entries of a catalog on one site and their repositories
on another stay installable.

**Entries are normalized** (`normalizeCatalogEntry`, `linkr-catalog.ts`, unit tested) on a fetch
and when this browser's copy is read: an id, a type, an https repository (its branch and folder
texts), and every other field a text, a localized text or a list of texts, or left out (an author's
name that is a number, a badge that is not a text), so the card always renders, offline too.

**Catalogs** (`lib/study-designer/catalog-sources.ts`, unit tested; the settings dialog
`CatalogSourcesDialog.tsx`), Linkr's catalog settings: Linkr's community catalog
(`framagit.org/interhop/linkr/linkr-catalog`, branch `main`) by default, and any public GitLab
repository holding a `catalog.json` the user adds (name, address, branch; an address already
listed or not https is refused). Edited or removed (after asking) in place; the community one
can be removed and put back. A catalog added, or pointed elsewhere, becomes the one shown and is
loaded at once, as in Linkr. Kept in `localStorage` `linkr-sd-catalogs`
(`{ version: 1, sources, activeId }`); each catalog's last load in
`linkr-sd-catalog-cache:<id>` (`{ version: 1, url, branch, fetchedAt, entries }`), forgotten when
the catalog points elsewhere, ignored when unreadable (the page offers to load it again). A
refresh that fails keeps the catalog shown and says so. Private repositories wait for server
mode: Linkr reads them with a token kept on the server.

**The import dialog** (`ImportDialog.tsx`), Linkr's: *ZIP file* (picked or dropped), *From Git*
and, for a kind a catalog lists, *From the catalog* (the same browser, on that type). Protocols
(*Import* on the dashboard: no catalog type for them in Linkr), templates and data models use it.
*From Git* takes a repository's address (page, clone or `/-/tree/…` URL), a branch, tag or commit,
and the folder holding the entity. Unlike Linkr's client-only mode, which needs its server to
clone, it works with no server: GitLab's API lists a repository's files (`repository/tree`,
recursive, page after page) and serves each (`repository/files/…/raw`), both with
`access-control-allow-origin: *`; `git-import.ts` (unit tested) reads the files under the folder
named, a few at a time, and puts them in a ZIP, imported as a picked file is: the list is read for
as many pages as 500 files take (and one more), a file announcing more than the bytes left is
refused before it is read, and one that does not announce it stops being read past them. (Its archive,
`repository/archive.zip`, answers 406 to a page's cross-origin read, on framagit and gitlab.com.)
The ZIP holds
 a protocol's `protocol.json` and `attachments/`, a template's `template.json`, a preset's
`entity.json` and `mapping.json`. Public repositories only, up to 500 files and 50 MB; a missing one, a
private one, a branch or a folder not found say so in the dialog. A catalog install reads its
entry's repository the same way, at its branch and `subdir`.

Event table labels: the default mapping (and the MIMIC models older protocols keep) say
*Measurements*, *Labevents*…, Linkr's published
schemas *Measurement*, *Lab events*… (`SD_TO_LINKR_EVENT_LABEL`). Exports to Linkr (a schema, a
project's cohort) write Linkr's. When a protocol switches schema (`schema/use-apply-schema.ts`),
each concept criterion is renamed to the label the new schema gives the same table
(`remap-event-labels.ts`), so the cohort does not silently fall back to another table.

## SQL generation

`lib/study-designer/sql-builder.ts` turns a protocol and its schema mapping into three scripts:
`buildCohortSql` (the `cohort` view from the criteria tree, per statistical unit),
`buildFilteredViewsSql` (one view per concept set) and `buildWideSql` (`sql-wide.ts`, one column
per variable); what they share (the mapping read under OMOP's conventions, concepts routed to
their tables, the plan of the views) is `sql-context.ts`. The SQL is PostgreSQL, shown to the user
and never executed by the app. The unit tests parse it with PostgreSQL's own parser
(`libpg-query`, a dev dependency).

**Escaping** (`sql-text.ts`, the contract at the top of `sql-builder.ts`): a mapping's table and
column names are bare when PostgreSQL reads them so, else quoted (the data model import also
refuses names that are not plain identifiers or `schema.table`, `linkr-schema.ts`); the builder's
own names (CTEs, views) are plain identifiers made unique, at most 63 characters, never a reserved
word nor a table the script reads; a variable's name is a quoted column name; free text (names,
descriptions, the study's title) goes into line comments only; ids are written only when they are
whole numbers, other numbers when finite, dates only as days that exist (`DATE 'yyyy-mm-dd'`),
care site names and a text value as string literals. What cannot be written is said in a
`-- TODO(sql):` line, never dropped in silence.

**What the SQL computes** (OMOP CDM v5.4):

- *The cohort* has one row per statistical unit: the patient (patients left-joined to their
  visits), the hospitalization (`visit_id`), or the unit stay (`visit_detail_id`, from
  `visit_detail`; the *event* unit is written per unit stay). Criteria: age at admission or today
  (the birth date, else the birth year, `birth_datetime` being optional in OMOP), sex (the mapped
  gender values), period (admission and discharge days), concepts (below), death (the patient
  table's death column, else OMOP's `death` table, during the hospitalization or a unit stay), stay
  length (in days, or in hours from the datetimes), care sites (by `care_site_name`). A free-text
  criterion, or one the data model cannot express (death, unit stays or care sites outside OMOP),
  is left out of the `WHERE`, as if absent, with its `TODO` line: an exclusion is not turned into
  excluding everyone.
- *Concepts* are read in their domain's table (`DOMAIN_TABLES`: Condition → `condition_occurrence`,
  Drug → `drug_exposure`, Procedure, Measurement, Observation, Device, Visit, Specimen), found in
  the mapping by its table, else its label; a concept criterion's own event table, when it names
  one, takes all its concepts. A set's items follow the OHDSI concept set expression: descendants
  through `concept_ancestor`, mapped concepts through `concept_relationship` ('Maps to'), excluded
  items (with theirs) taken out. A concept criterion reads its set as the protocol holds it at
  build time (`conceptSetId`); one saved with ids only reads those ids. It can filter on the value
  (`valueOperator`, `valueMin`, `valueMax`, `valueString`) and count occurrences (`minOccurrences`),
  and is tied to the hospitalization when the unit is finer than the patient.
- *A filtered view* per set that has a concept the data model reads: its events from every
  table its concepts route to (`UNION ALL`, in common columns: `patient_id`, `visit_id`,
  `concept_id`, `event_datetime`, `value_as_number`, `value_as_string`), of the cohort's rows,
  within its retained values, and in its retained unit (`unit_concept_id` of the UCUM code, on
  the tables that have one; elsewhere a comment says units may be mixed). Sets whose names write
  alike get views of their own (`filtered_pao2_fio2`, `filtered_pao2_fio2_2`).
- *The wide table* has one row per cohort row; each variable is a CTE grouped by the cohort's
  keys (patient, plus hospitalization and unit stay at those units), joined on them. Events are
  those of the row's scope (the patient, or its hospitalization at a visit level or finer). An
  anchor is resolved within it: at a visit level a hospitalization anchor is the row's own; at
  the patient level *first*, *last* or *each* choose among the patient's hospitalizations; unit
  stay anchors among the scope's unit stays; an event anchor reads its set's view. The visit
  concept and care site names of an anchor filter the visits it is chosen from. A window runs
  from *start* before the anchor to *end* after it (a negative value goes the other way): in
  hours, times are compared (an OMOP date column's datetime twin, else the day); in days, weeks,
  months or years, calendar days. Aggregates: first, last (non-empty values), min, max, mean,
  median, sum, count and presence (0 when nothing is found), duration (days between the first and
  last events). Computed variables: age at the anchor, sex, the stay's length in days, the unit
  stay's length. A variable whose set is missing or reads nothing, or a computed one with no kind,
  is a `NULL` column with a comment.

**What it does not do yet**: events are not read across the patient's other hospitalizations
at a visit level (no look-back beyond the row's stay); events are not tied to a unit stay (OMOP's
`visit_detail_id` on events is not mapped), only to its hospitalization; values in other units
are left out, not converted; windows are not bounded by `observation_period` (on conformant OMOP
data events lie within one, and whether an absence means *no event* or *not observed* is the
analyst's choice); a free-text criterion or anchor is to be written by hand; the dialect is
PostgreSQL only.

## Backup and exports

The page is split in two, and the UI keeps the words apart:

- **Backup** (*sauvegarde*): the whole protocol and its attachments as one ZIP,
  `study-designer-<acronym>.zip` (`protocol-backup.ts`; names in `backup.ts`), the same with or
  without attachments:

  ```
  protocol.json              { version, projects: [protocol] } (exportSingleProjectJson)
  README.md, README.fr.md    its README in English and in French
  attachments/<fileName>     each attached file, as the protocol's Markdown names it
  ```

  The backup is of the protocol as stored (the context's `storedProject`), each text in each
  language, as the archive writes it; not of the page's view of it.

  It is the only protocol file Study Designer imports back, so it is also how a protocol moves
  to another browser or to a colleague. The dashboard's *Import* also reads a JSON backup (written
  before backups were ZIPs, or of several protocols) and the files of the previous version (see
  *Persistence*). An attachment whose bytes are no longer in this browser is left out of the
  backup, from the protocol too, and the user is told which. The dashboard card menu offers it
  too, and the archive of everything (*Versioning & export*, below) holds one per protocol.

  **Every ZIP the app imports** (a backup, the archive, a template, a cost table, a Linkr preset,
  a data dictionary, the Word library) is opened through `loadZip` (`zip-guard.ts`, unit tested),
  which checks the ZIP's directory before any entry is decompressed: at most 10,000 entries,
  200 MB once decompressed (the sizes the entries declare; JSZip refuses one whose content does not
  match), 10 MB for each text entry (`.json`, `.md`, `.txt`, `.csv`, `.sql`, `.ddl`), each read as a
  string. Over a bound, a `ZipLimitError` (`sd.zip.tooLarge`); the page says the file cannot be
  read. A `.docx` opened by the Word export (PizZip) is not a ZIP import and is not held to them.
- **Exports**: documents for people and other software, never read back.

The protocol report is the default template's paginated HTML export (`lib/study-designer/report/`
for its parts): one self-contained HTML file, inline CSS and script, Linkr's logo and the icons
inlined, no network request. `report-template.ts` holds the
stylesheet and the pagination script of the A4 report template the Rennes CDC reports use (the
design Linkr's cohort report follows), kept close to verbatim; its header comment lists Study
Designer's changes. The script paginates the document into A4 sheets with a header, page numbers
and a table of contents with page numbers, then sets `body[data-ready]`. `render-html.ts` builds
the report's parts from the protocol (`reportFragments`, pure, unit tested; its blocks in
`report-blocks.ts`; rich text through `markdown-html.ts`, which escapes raw HTML; criteria as
sentences through `describe-criteria.ts`, whose `criteriaLines` the Word and Markdown exports
share). The **PDF** is the same HTML printed: `print.ts` loads it in an off-screen A4 frame,
sandboxed (`allow-scripts allow-modals`, not the app's origin), and talks to it by messages
(`PRINT_SCRIPT`): the frame says it is ready once paginated (or after 8 s), the app sends the
title and the frame opens the print dialog, where the user picks "Save as PDF" (Linkr's approach);
the frame is removed on `afterprint`, or after two minutes when a browser never sends it. For the
time of the dialog, the frame's and the page's titles are the file name, which browsers suggest
for the PDF.

**Export options.** The cards of a paginated HTML or PDF export open a dialog first (`export/ReportOptionsDialog.tsx`):
start each section on a new page; put wide elements on landscape pages (a folding list of the
protocol's eligible elements, *check all / uncheck all*); and the file name with no date, the
date (`ases-2026-11-03`) or the date and local time (`ases-2026-11-03_23-32-12`). Logic in
`report/report-options.ts` (unit tested): the eligible elements (`LANDSCAPE_ELEMENTS`, by key:
concept sets table, variables table, anchor timeline figures, data collection table, Gantt chart,
Appendix A; `landscapeCandidates` lists those this protocol has), the defaults (sections flowing,
all portrait, no date), the file names, and storage (the options of protocols deleted since are dropped on save): `localStorage` `linkr-sd-report-options`,
`{ version: 1, last, projects: { [protocolId]: options } }`. A protocol with no stored options
starts from `last`, the options of the latest export on any protocol. Landscape picks are keys; a
key the protocol no longer has is kept and ignored, so the pick comes back with the element.
`buildExportData` takes them as `layout`: every section gets `class="new"`, and a picked
element's blocks are marked `data-landscape="<key>"`.

**Landscape pages.** The pagination script places a group holding a `data-landscape` block on
`.sheet.landscape` sheets (297 × 210 mm on screen), starting a new sheet for each key and again
when it returns to portrait; a table split across pages stays on landscape sheets. Printed, those
sheets use the CSS named page `landscape` (`.sheet.landscape { page: landscape }`, `@page landscape
{ size: A4 landscape }`): Chromium's print and "Save as PDF" give them landscape pages, the others
stay portrait (checked by `e2e/report.spec.ts` with `page.pdf({ preferCSSPageSize: true })`). The
anchor timeline is drawn wider on a landscape page (1000 SVG units instead of 686), so its rows
keep their height and longer names fit.

What the report holds, in the sidebar's order and colours (the template's groups; each section's
heading has its app icon in its group's hue, `report-icons.ts`):

- a cover (title, description, badges, authors, table of contents), then *the study at a glance*:
  type, objective, period, status, version, design, statistical unit, data model;
- the authors as cards (role, profession and institution, e-mail, ORCID);
- every rich-text field rendered as Markdown (context, objectives, data sources, sample size,
  missing data, software, phase descriptions, regulatory);
- the criteria, one sentence per criterion under a sentence per group (inclusion and exclusion
  tinted);
- the concept sets as a summary table (concepts, vocabularies, retained unit and range, which
  variables, criteria and anchors use them); every concept goes to **Appendix A**, a compact
  table on its own pages, a heading row per set;
- the variables (role, SQL id, concept set, anchor, window as −before → +after), each
  description on a full-width row under its variable (`tr.detail`, so the columns stay narrow;
  the concept sets' summary does the same with a set's description), then the **time anchors**
  drawn as the app's overview does (`anchor-timeline.ts`: static SVG, one dashed line per anchor,
  a bar per variable, the exact window at the end of the row; a name cut short ends with a small
  number and is given in full under its figure, in the same block), and each anchor with its type
  and description. In the HTML, hovering a variable's row or an anchor shows the app's tooltip
  (name, SQL id, concept set, data type, anchor, window, aggregation, description; anchor type and
  description), from the figure's `data-tip` attributes, by `TOOLTIP_SCRIPT` (`report-template.ts`;
  plain script, dark box, hidden in print);
- the data collection columns, the analyses as cards (every variable role), the timeline as a
  Gantt chart with month ticks and a card per phase, the references.

Pagination rules (in `report-template.ts`): a block is placed whole on a page or moved to the
next; lists split by item and tables by row, with the header repeated; a heading, a table note
or a `.keep-next` block stays with what follows; a rich-text field (`.md`) is unfolded into its
paragraphs; a table or list does not start with fewer than three rows at the foot of a page (a
row with its description row counts as one, and the two are never parted); a
set's heading row in the appendix moves with its first concept; the anchor timeline is cut into
figures of 24 rows; landscape blocks as above. `e2e/report.spec.ts` checks these on protocols of
every size, in each layout (flowing, sections on new pages, every element in landscape).

The export page has two groups. **Protocol report**, the protocol laid out for people: PDF, HTML,
Word (`docx`), Word from a template and Markdown. **Other exports**, its content for other
software: Excel (summary, authors, variables, timeline, and the data collection
sheet: the headers set on the Data collection page, each with its label as a note, the first row
frozen) and a Linkr project ZIP. The Excel card exports at once: its columns are set on the
Data collection page. The code is in `lib/study-designer/export-*.ts`.

Word from a template (`export-template.ts`, loaded on demand) fills one of the user's stored
templates; the dialog only chooses among them, the last used one first, and links to the templates
page, where templates are added and checked. The placeholder list is in `template-placeholders.ts`,
so screens do not load docxtemplater; the templates page lists it (`PlaceholderGuide`, a click
copies a placeholder).

The **Linkr project** (`export-linkr.ts`) follows Linkr 2.4.7's layout (`LINKR_TARGET_VERSION`,
named on the export card as "Format Linkr 2.4.7"): `entity.json` (`entityId` from the acronym,
`type: "project"`, bilingual name and description, status, `readmeLang` for a French README,
provenance with the protocol's `lineageId`, `appVersion` 2.4.7, `minAppVersion` 2.4.6),
`README.md` (the Markdown export), `cohorts/<slug>.json` (the criteria as a Linkr cohort,
`schemaVersion` 5: concept criteria get `eventTableLabels` under Linkr's labels and numeric ids,
an id that is not a number is left out), `scripts/*.sql` with `scripts/_tree.json`, and Linkr's
`.gitignore`. The unit tests run Linkr's import checks on it (`testing/linkr-validator.ts`,
condensed from the format package's validator). A project carries no schema: in Linkr the
mapping belongs to the database.

## i18n

`src/lib/i18n.ts` holds one flat table per locale; every app key starts with `sd.` (a leftover of
the linkr-website monorepo). French is the default locale, served at `/`; English at `/en/`.

A page carries the labels of its language once: `BaseLayout.astro` writes them into the HTML as
JSON (`<script type="application/json" id="sd-labels">`, `pageLabelsJson`, `<` escaped), and no
script ships the table. `getStudyDesignerLabels(locale)` reads the table on the server (and in the
unit tests) and the page's JSON in the browser: `import.meta.env.SSR` is a constant of each build,
so the client's drops the table with the branch that reads it. The shell and its pages take only
`locale` and read their labels themselves; each language is its own document (the language switch
loads the other), so the server render and the hydration read
the same; `uiLabel` (the primitives) reads them too. The browser holds the other language's
labels only for `BOTH_LANGUAGES_KEYS`, names written into data in both languages at once (the
Word templates moved into a protocol template, a template's copy) and the section title that tells
an English file of the previous version from a French one; any other key asked in the other
language reads in the page's. A new client-side need for the other language's label adds its key
there.

## Server mode

The same site, built with `PUBLIC_API_URL`, talks to an API instead of keeping everything in the
browser: one instance, accounts with roles, protocols shared between co-authors, the libraries
and vocabularies kept once for everyone. The plan and its reasoning are in
[planning/dual-mode-plan.md](planning/dual-mode-plan.md). Linkr's server is the model, but its code
is AGPL, so none of it is copied: the patterns are followed and the code written anew.

### The switch

- **At build time, not at run time.** `isServerMode()` (`lib/deployment.ts`) is
  `!!import.meta.env.PUBLIC_API_URL`. Client-only, nothing below loads: each server
  implementation is imported dynamically, and the shell's `AuthGate` renders nothing but in
  server mode. The footer shows *Server* or *Client*.
- **`PUBLIC_API_URL=/`** means the API is on the site's own origin, under its base: the images
  build it so, and no address is baked into the bundle. `apiRoot()` (`lib/api/client.ts`) gives
  `<base>/api/v1`.
- **Base path** (`BASE_PATH` at build time, Astro's `base`): an SPE serves the site under
  `/docker-<id>/`. `SITE_BASE`, `withBase` and `withoutBase` (`lib/base-path.ts`) build every
  link, `localeBase` and `getLocalizedPath` include it, the 404 page's handoff and the redirects
  add it. The API serves under the same base when it serves the site (`SD_BASE_PATH`).

### The API (`api/`)

Python 3.12 managed with uv: FastAPI, SQLAlchemy 2, Alembic (the migrations run when the server
starts), SQLite in the data folder by default or PostgreSQL (`SD_DATABASE_URL`, the `postgres`
extra), PyJWT, bcrypt, DuckDB. `app/main.py` builds the app (`create_app(settings)`); the routes
are in `app/routes/`, under `/api/v1`.

- **Settings** (`app/config.py`): environment variables with the `SD_` prefix, or `api/.env`.
  `SD_DATA_DIR` holds the database, `secret.key` (made on first start, mode 0600, unless
  `SD_SECRET_KEY` is set), the files (`_files/`), the uploads in progress (`_uploads/`) and the
  vocabularies (`vocabularies/`). The server refuses to start with the example secret, a secret
  under 32 characters or CORS `*`. Bounds: the body (`SD_MAX_BODY_MB`), the sign-in and setup
  bodies, a file, a chunk of a vocabulary upload, a vocabulary import (`SD_MAX_VOCABULARY_GB`),
  checked before the body is read (`app/body_limit.py`, 413 `body_too_large`).
- **Every refusal** is `{"detail": {"code", "message", …}}`. The site shows it by its code
  (`sd.server.error.<code>`, `lib/api/errors.ts`), else its message.
- **Accounts** (`routes/setup.py`, `auth.py`, `users.py`): the first-run wizard creates the admin
  (with `SD_SETUP_TOKEN` when set); sign-in gives a Bearer JWT pair, the access token short
  (`SD_ACCESS_TOKEN_MINUTES`), the refresh token long, both stamped with the password's date so a
  password change signs out everywhere; an unknown account is checked against a decoy hash, so
  timing tells nothing. A password needs `SD_PASSWORD_MIN_LENGTH` characters, is not the username
  nor a common one. The admin creates, edits and deactivates accounts and keeps one active admin: the last one's
  role and *active* box are locked in its dialog, and the server refuses to change them (`last_admin`).
  `sdk_…` API keys sign a script in, stored as their SHA-256. A trusted header
  (`SD_TRUSTED_HEADER`, only from `SD_TRUSTED_PROXIES` and with `SD_TRUSTED_PROXY_SECRET`) signs
  in an account a proxy authenticated. The activity log (`app/activity.py`) keeps
  `SD_ACTIVITY_RETENTION_DAYS`.
- **Roles**, as Linkr's: the catalogue of permissions is code (`app/permissions.py`), the roles
  are rows of `roles` (migration 0006), each the permissions it holds and its name and description
  in French and English. The instance starts with five **system** roles, which stay (their
  permissions can change): `admin` holds every permission whatever is stored (so that no change of
  roles locks everyone out) and is not edited, neither its permissions nor its name (`admin_role`); `editor` creates protocols, edits the libraries and sends files;
  `investigator` (a new account's role) creates protocols and sends files, the libraries read only;
  `reviewer` reads every protocol, the activity and the statistics, and edits none; `viewer` reads
  what is shared with them. `protocol:write` is what lets a membership of editor or owner write: a
  role without it reads only, whatever the membership says. Whoever holds `user:manage` adds a role
  (from another's permissions), renames it, ticks its permissions in the *Roles* tab's matrix and
  saves (`POST`, `PATCH`, `DELETE /roles`), and removes a role no account holds. The account
  carries its permissions (`user.permissions`), which `useCan(permission)` reads; the site reads
  the roles with `useRoles` (`lib/api/roles.ts`).
- **Protocols** (`routes/protocols.py`): each is one document, the JSON the browser stores, with
  its envelope (owner, revision, `format_version`, who changed it and when). A write carries the
  revision it was based on; a stale one gets 409 `revision_conflict` with the current document.
  The server does not read the format: the migrations stay in TypeScript, and a protocol a later
  Study Designer wrote is never written over by an older one. Its members (`owner`, `editor`,
  `viewer`) and its visibility (`members`, or `instance`: every account reads it) are set in the
  *Members* tab of its edit dialog; `protocol:edit-any` (the admin) counts as owner everywhere,
  `protocol:read-any` (the reviewer) as a viewer of every protocol it is not a member of. A
  member also holds functions (see *Member functions*), which the owner sets there too.
  `GET /protocols/revisions?open=<id>` gives every revision at once and records who has a protocol
  open (`Presence`). A write also carries the protocol's **facets** (what the statistics count,
  see *Statistics*), which `GET /protocols/facets` serves to `stats:read`.
- **Libraries** (`routes/libraries.py`): one document per kind, the text the browser stores
  client-only for it, with a revision: `people`, `organizations`, `data-models`, `cost-tables`,
  `protocol-templates`, `badge-categories` (`library:edit`), and the instance's settings
  `instance-info`, `instance-organization`, `catalogs`, `protocol-statuses`, `member-functions`,
  `dashboards` (`instance:edit`). A kind never written
  answers `body: null`, which the site reads as a first visit does: its default content.
- **Files** (`routes/files.py`): attachments and the Word files of templates, kept by their
  SHA-256 under `_files/`, written to a temporary file then moved. Any account reads a file it
  knows the id of (the documents that name it hold the rights), served as
  `application/octet-stream` with `Content-Security-Policy: sandbox` and its type in
  `X-SD-Content-Type`. A file no document names a day after its upload is an orphan, removed by
  `POST /files/gc` (the admin's; no screen calls it yet).
- **Vocabularies and data dictionaries** (`app/vocabularies.py`, `routes/vocabularies.py`,
  `routes/dictionaries.py`): see [Vocabularies](#vocabularies) below.
- **Reset** (`instance:reset`, the admin): each kind's `DELETE`, from the *Reset* tab, after the
  instance's name is typed.
- **Git** (`routes/git.py`, `app/git_service.py`, `app/git_remote.py`, `app/crypto.py`; the
  plan in `docs/planning/git-sync-plan.md`): an element linked to a repository and pushed there,
  one repository each: the instance (the admin), a protocol, a protocol template, a cost reference
  (data models are read-only, so they have none). Linking and pushing need `git:sync` (editor and
  investigator, migration 0007) and the right to edit the element (`protocol:write` and an editor's
  membership, `library:edit` for a library's); reading the link and the changes, whoever reads it.
  The page builds the element's tree (the files its export writes) and sends it as a ZIP; the
  server lays it over the remote branch in a working copy (`data/git/<scope>/<id>`, removed when
  the element is unlinked or deleted), and answers what a push would change (`status`), a file's
  before and after (`diff`), or commits the files picked and pushes (`push`, the committer *Study
  Designer*, the pusher named in the message). Two cursors per link: `synced_oid` (the last push)
  and `reviewed_oid` (the remote head the user last decided on); a push while the remote has moved
  past it is refused (409 `pull_required`) unless `overwrite`, which the page asks for after a red
  confirmation. No pull yet (a second phase). Tokens are per user and host, sealed with AES-256-GCM
  (`encryption.key` in the data folder, or `SD_ENCRYPTION_KEY`; `SD_ENCRYPTION_OLD_KEYS` to change
  it), never sent back. The guard: https and ssh remotes only, no local path, `file://` nor `ext::`,
  no host on the server's own network unless `SD_GIT_ALLOWED_HOSTS` names it (which also allows
  plain http to it); git runs with a temporary HOME, no system or global config, no credential
  helper, no redirect, no hooks, a timeout (`SD_GIT_TIMEOUT_SECONDS`), and the tree is bounded
  (`SD_GIT_MAX_TREE_MB`, no path out of the working copy nor into `.git`). `SD_GIT_ENABLED=false`
  turns it off (404 `git_disabled`); `/health` says whether git is on and installed.
- **The built site** (`SD_STATIC_DIR`): the API serves it too, as nginx would (a folder's
  `index.html`, the 404 page), for a single process in development and in the journeys.

### The site's side

- **Session** (`lib/api/client.ts`): the pair in `localStorage` `linkr-sd-session`. `apiFetch`
  waits for the session read at load (`sessionReady`), adds the Bearer header, renews once on a
  401, and turns a network failure into `ApiError` `unreachable`. `useSession` and `useCan`
  (`hooks/use-session.ts`) give the account and what its role allows; client-only, everything is
  allowed.
- **`AuthGate`** (`components/server/AuthGate.tsx`, rendered in the browser only) covers the page
  until there is a session; a session kept from an earlier page opens the next one at once, and
  `/auth/me` is read behind it (a page change used to blink while the gate waited for the server).
  A link some roles may not open (`data-sd-needs`, the sidebar's *Statistics*) stays in the HTML:
  a style written before the first paint from the kept session hides it (`permissionsCss`), so it
  neither appears late nor shows a moment. The gate shows the first-run wizard, the sign-in (Linkr's card), or *Server unreachable* with a retry. The
  wizard (`SetupWizard.tsx`) has Linkr's three steps: the database the server runs on, read only
  (`GET /setup/db-info`: anyone's before the first account, the admin's after); the admin's
  username and password (the setup token when `SD_SETUP_TOKEN` is set), the rules said under each
  field before the request (`lib/password-policy.ts`, `NewPasswordFields`); then the example
  protocols, installed or not. The session the account opens is kept until the last step, so the
  pages beneath read the instance once its protocols are in. The profile (names, e-mail) is filled
  in later, on the profile page.
- **The stores' API implementations** (step 1's interfaces): `apiValue` (`storage/api-value.ts`)
  for each `StoredValue` kind, by its `kind` (`/libraries/<kind>`, the profile at `/auth/me`): a
  write shows at once and is sent after 400 ms, the writes made meanwhile as one; on 409 a list of
  items with ids is merged item by item (`storage/merge.ts`). `apiProtocolStore`
  (`storage/api-protocol-store.ts`) sends only the protocols changed since the server's copy, one
  by one; on 409 it merges by section and sends again; a merge always reaches the page
  (`watch`), or its next save would send its own copy back. `api-files.ts` backs the attachments
  and the Word files. The role of each protocol, its last author, who else has it open and the
  merge notes are in `storage/server-protocols.ts`, read through `useServerProtocols`.
- **Concurrent edits** (`mergeProtocolSections`, `tab-sync.ts`): each top-level key of a protocol
  is a section; `texts` is merged per language and per text, `fields` per field; a section changed
  on one side takes that side, one changed on both takes the later `updatedAt`, and the page names
  the section and the co-author (`merge-labels.ts`). The open protocol is polled every 10 s and on
  focus; the header shows who else has it open, and *Read only* for a viewer.
- **Notices** are worded for a server (`sd.storage.server.*`): an unreadable protocol stays
  intact on the server, a refused save stays in the page and is tried again.
- **Plain HTTP**: an instance reached over HTTP at an address other than localhost is not a
  secure context, and browsers then withhold `crypto.randomUUID`, `crypto.subtle` and
  `navigator.clipboard`. Ids go through `lib/random-uuid.ts`, the export's script hashes through
  `lib/sha256.ts` (computed in code without Web Crypto), copies through `lib/clipboard.ts` (the
  older copy of a selected field). Do not call those three browser APIs directly.
- **Development**: `npm run dev:all` (`scripts/dev-all.mjs`) runs the site in server mode, the
  API with reload and the MCP server over HTTP in one terminal, each line prefixed; Ctrl+C stops
  them all. The MCP server is optional: its exit is reported and the rest keeps running. `WEB_PORT`
  (4321), `API_PORT` (8000) and `MCP_PORT` (3950, offset like the API's) set the ports, `SD_DATA_DIR` the API's data folder (`api/data/` by default);
  `npm run dev:api` runs the API alone.

### Packaging (`docker/`)

`Dockerfile.web` builds the site with `PUBLIC_API_URL=/` and `BASE_PATH` (the default content is
fetched then, so the image needs no internet once built) and serves it with nginx, which passes
`<base>/api/` to the API container and sets the security headers. `Dockerfile.api` runs uvicorn as
an unprivileged user, the data folder a volume, with a health check. One process: the vocabulary
jobs live in its memory. `docker-compose.yml` builds both; `docker-compose.hub.yml` runs published
images (`SD_WEB_IMAGE`, `SD_API_IMAGE`); `.env.example` lists the settings. CI publishes both images
to the project's registry on a tag (`images` in `.gitlab-ci.yml`), and the MCP server's (below).

### The MCP server, for agents

`mcp/` holds `study-designer`, an MCP server that lets an agent in the user's own client (Claude
Code, LibreChat…) drive an instance as that user: plan in
[planning/mcp-plan.md](planning/mcp-plan.md), reference in [`mcp/README.md`](../mcp/README.md).
Linkr's `linkr` server is the model, its code not copied.

- **Through the API, as the user**: an API key (`sdk_…`) per user (stdio: `mcp/.env`; HTTP: each
  client sends its own as a bearer token), so the server's checks are the agent's limits. Its
  requests carry `X-SD-Client: mcp`. No tool deletes anything, shares a protocol, manages
  accounts, pushes to git or writes the libraries.
- **The site's own logic**, imported from `src/lib/` (`@/`): a protocol read by
  `readStoredProjectList`, a section replaced in one language through `protocolView` /
  `commitView` with `withStatusHistory`, then read back by the same reader, a value it would drop
  or change refused with its paths (`mcp/src/protocol-edit.ts`); written whole with its revision
  and facets, applied again on a conflict (`protocol-io.ts`). The open page picks the change up at
  its next poll and merges it section by section, as a co-author's.
- **20 tools**, all listed (Linkr's gateway is for hundreds): context and reading (overview,
  Markdown, a section, the document's TypeScript types, the template's fields, the SQL), writing
  (create from a template, replace a section, set template fields), vocabularies and dictionaries,
  libraries read. Reads carry `readOnlyHint`. `GET /protocols/open` (the caller's presence of the
  last 30 s) names the protocols the user has open, for "this protocol".
- **Entries**: `npm run mcp` (stdio; the repository's `.mcp.json` registers it for Claude Code),
  `npm run mcp:http` (`/mcp`, port 3950), `docker/Dockerfile.mcp` (one esbuild bundle,
  `mcp/build.mjs`) as the compose service `mcp` under the profile `mcp`, reached through the web
  container's nginx at `<base>/mcp` (502 while the profile is off).

## Network calls

None at load. Only on a user's action:

- data dictionaries: `api.github.com` (the branch's head and file list) and
  `raw.githubusercontent.com` (the files), when the user reads, installs or updates a dictionary
  (`vocabularies/dictionary-source.ts`);
- a set's resolved concepts: `raw.githubusercontent.com/<owner>/<repo>/<commit>/concept_sets_resolved/`,
  when the user adds or opens a set in the protocol's picker (`concept-sets.ts`);
- DOI metadata: `api.crossref.org` (`fetchDoi`, `reference-utils.ts`), when the user looks a DOI
  up; `doi.org` is only written in the citations, as a link the user may follow;
- a catalog's `catalog.json`: `<host>/api/v4/projects/…/repository/files/catalog.json/raw`
  (`linkr-catalog.ts`), the community catalog on `framagit.org` or one the user added, on *Load
  the catalog* and *Refresh* (the Catalog page, the import dialogs), and once when a catalog is
  added or pointed elsewhere. Its last load is kept in the browser, so a later visit shows it
  without a call until *Refresh*.
- a repository's files: `<host>/api/v4/projects/…/repository/tree`, then each file's
  `…/repository/files/…/raw` (`git-import.ts`), on
  *Install* (a catalog entry's repository, on whatever site the entry names: one that is not the
  catalog's is named and confirmed first) and *Import from Git* (the address the user typed).

An image a text names by its web address is never fetched: the editor, a concept set's description
and the exports show it as a link (an HTML export's policy fetches nothing either).

**In server mode**, the page also calls its own server, at the site's origin (`apiRoot()`): the
session, the protocols, the libraries, the files, the vocabularies; and every 10 s, while a page is
open, the protocols' revisions (who else has one open comes with them). The calls above stay the
browser's, made on the same actions. The server itself calls nothing outside on its own: no telemetry, no
update check, nothing at start. Its one outside call is git, to the remote an element is linked
to, when a user links it, opens its changes or pushes it (see *Git* under *The API*).

**The MCP server** (`mcp/`), run by a user for their agent, calls the instance's API
(`SD_API_URL`) and nothing else.

**At build time**, not in the browser: `npm run build` first runs
`scripts/fetch-default-content.mjs` (`npm run content:fetch`), as Linkr's `data:fetch` bakes its
demo workspace. It clones the published Study Designer named in `default-content.config.json`
(`linkr-public-content/study-designers/demo-study-designer`, at a tag), reads its
`git-links.json` (the repositories it holds, each at a tag: protocol templates, cost reference
tables, protocols) and clones each, checking its `entity.json`. The default template (lineage
`study-designer-default`) lands in `src/lib/study-designer/default-template/` (`template.json`,
its Word files in `exports/<id>.docx`, `source.json`); the rest in `default-content/`
(`content.json`, their JSON by kind; the templates' Word files; `source.json`: every URL, tag and
commit). The copy is committed, so that development and the tests need no network; clones are
cached in `.cache/default-content/`. Without network, the build keeps the copy in place if it is
that tag's, and fails loudly otherwise; `--offline` never calls; `SD_CONTENT_MIRROR` reads
repositories from a local folder (a tag not yet published). A link of `git-links.json` must be an
https address, and `git clone` gets `--` before its address and folder. A change of content is a new tag of
its repository, then that tag in `demo-study-designer`'s `git-links.json`, a new tag of it, and
that tag here.

**Installed, not built in** (`default-content.ts`): a library this browser never stored (or
reset) is the content's: the call for projects in the templates' library
(`templateLibraryOf`), the demo cost grid in the cost references (`costLibraryOf`), IMPACT and
READMIT as the first protocols (`defaultProtocols`, each under a new local id); their Word files
are installed in the store of Word files (`missingDefaultFiles`). Once stored, they change and go
as any other. IMPACT, the example the templates' previews and the tests read
(`createExampleProtocol`), is its repository's protocol, not code.

The SQL editor is not one of them: Monaco is part of the site's bundle (`sql/load-monaco.ts`),
where `@monaco-editor/react` would otherwise fetch it from `cdn.jsdelivr.net`.

## Deployment

GitLab Pages from Framagit (`.gitlab-ci.yml`, the site's jobs on `node:22-alpine`, the Node
version `engines` requires): the `test` stage runs typecheck and unit tests, and `test-api` the
server's lint and tests when `api/` changed; branches build `dist/`; the default branch builds and
publishes it as `public/`, the client-only site. On a tag, `images` builds the two images of server
mode (kaniko) and pushes them to the project's registry (*Packaging*, under
[Server mode](#server-mode)). The site URL is
`site` in `astro.config.mjs`. `public/` in the repo holds Astro's static assets (favicon); CI
replaces it with the build.
