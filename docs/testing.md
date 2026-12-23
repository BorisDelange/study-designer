# Testing

| Tier | Proves | Run | When |
|---|---|---|---|
| Typecheck | the code is type-correct (`.ts`, `.tsx`; not `.astro` yet). It runs `astro sync` first: Astro's generated types (`.astro/`, git-ignored) declare `import.meta.env` and the `?url` / `?worker` imports, and a fresh checkout (CI) has none | `npm run typecheck` | every push (hook), CI |
| Unit | pure logic of `src/lib/`: SQL builder, persistence and migrations, exports, parsers, label parity | `npm test` | every push (hook), CI |
| Server | the API (`api/`): accounts, documents, files, vocabularies, git, the migrations against the models | `cd api && uv run pytest` | every push touching `api/` (hook), CI (`test-api`) |
| End-to-end | a user's journeys in Chromium, on the production build | `npm run test:e2e` | on demand, before merging into `main`, layout changes |
| End-to-end, server mode | the journeys of server mode, on the API and the site built for it under a base path | `npm run test:e2e:server` | on demand, before merging into `main`, a change to server mode |

## Unit (Vitest)

`vitest.config.ts`: Node environment, files `src/**/*.test.ts` (and the MCP server's, `mcp/**/*.test.ts`, against a fake API in memory) next to the code they test, the `@/`
alias and the build-time constants (`__APP_VERSION__`, `__APP_COMMIT__ = "test"`).

What deserves a unit test: anything in `src/lib/` a user's data goes through. Builders, parsers,
migrations, exports. React components are not unit-tested; their behaviour is covered by journeys.

- **Generated SQL** (`sql-builder.test.ts`, `sql-text.test.ts`) is parsed by PostgreSQL's own
  parser (`libpg-query`, WASM, a dev dependency; `await loadModule()` once, then `parseSync`),
  counting the statements, so a text that ended a comment or a literal shows as a failure. The
  cases cover quotes, `*/`, newlines and non-integer ids in every text, each statistical unit,
  each anchor and occurrence, each window unit, every aggregate and computed kind, missing and
  empty sets, domain routing, descendants and exclusions.
- **Snapshots** pin long generated outputs: the example study's three SQL scripts
  (`sql-builder.test.ts`) and the default template's Markdown export of it (`export-markdown.test.ts`), under
  `src/lib/study-designer/__snapshots__/`. A change that moves them shows as a failure; when it is
  intended, run `npx vitest run -u` and read the snapshot diff before committing it. A snapshot
  must not hold anything that changes between runs: freeze the clock (`vi.setSystemTime`) for the
  SQL header date, and keep random ids out.
- **Browser globals**: tests run in Node. Stub what the code reads (`vi.stubGlobal("localStorage",
  …)`, see `persistence.test.ts`) rather than switching the whole suite to a DOM environment. A
  file that needs a real DOM (the HTML sanitizer: `html-sanitize.test.ts`, `export-render.test.ts`,
  `report/render-html.test.ts`) opts in with `// @vitest-environment jsdom` on its first line.
- **Storage**: `storage/stored-value.test.ts` and `storage/protocol-store.test.ts` pin the contract
  of the stores every kind goes through (a first visit's value, a write seen at once, a refused
  write, another tab followed, `pagehide` saves landing); the API's implementations keep that
  contract, tested in their own files (below).
- **Server mode's side of the site**: the API implementations are tested on a server faked in the
  test (`lib/api/testing/fake-server.ts`, or a `fetch` stub answering by method and path):
  `storage/api-value.test.ts` (a write coalesced, a 409 merged), `storage/api-protocol-store.test.ts`
  (only the changed protocols sent, a co-author's save merged by section, the merge handed to the
  page, the poll), `vocabularies/server-vocabularies.test.ts` (the search's address, the upload in
  chunks reused by the import, the jobs polled and cancelled, a dictionary sent whole);
  `tab-sync.test.ts` holds `mergeProtocolSections`.
- **Labels**: `src/lib/i18n.test.ts` fails when a key exists in one locale only or a label is empty.
- **Old files**: `persistence.test.ts` imports full backups written at version 1 (`ethics`) and 2,
  so a migration change cannot break them. It also holds the checks every protocol goes through
  (`protocol-shape.ts`: what is no protocol, ids missing or repeated, a later version, a criteria
  tree that is no tree, sections of the wrong kind, attachments' names) and the load that never
  loses stored protocols (one unreadable protocol, a value that is no state, a copy the browser
  refuses, a refused save). `tab-sync.test.ts`: the merge of two tabs' protocols;
  `app-reducer.test.ts`: the reducer (a duplicate keeping its texts, a change of template keeping
  them, a merge); `zip-guard.test.ts`: the bounds of a ZIP import. `legacy-import.test.ts` reads a file of the previous
  Study Designer, `testing/legacy-study-file.json`: synthetic, invented content covering every
  criterion type, `between`, string criteria, anchor indexes (one pointing nowhere), each
  aggregate, time windows in mixed units, empty concepts and missing keys. Keep real protocols out
  of fixtures; write a new synthetic case instead.

`npm run test:watch` reruns on save.

## Server (pytest)

`api/tests/`, run from `api/` with `uv run pytest` (uv installs Python 3.12 and the dependencies
from `uv.lock`). Each test gets a server of its own on a data folder of its own, SQLite in it
(`conftest.py`: `client`, `admin` from the first-run wizard, `make_user(name, role)` signed in). They
call the routes as the site does, through FastAPI's test client: the accounts and their bounds
(`test_accounts.py`), the protocols, libraries and files with their revisions and rights
(`test_documents.py`), the vocabularies (`test_vocabularies.py`: an ATHENA ZIP built in the test,
uploaded in chunks, inspected, imported, searched; CSV with commas or CRLF, Parquet; the bounds of
a ZIP; the dictionaries), the health route, the settings refused and the site served under a base
path (`test_health.py`), git (`test_git.py`: a bare repository made in the test, reached as a local
remote with `git_allow_local_remotes`; the sealed tokens, every remote the guard refuses, link,
status, diff, push of all or some files, `pull_required` and its overwrite, the tree's paths, who
may). `test_migrations.py` fails when the models and the Alembic migrations
differ: a model change comes with its migration (`uv run alembic revision --autogenerate`, on a
database brought to head). `uv run ruff check .` is the lint, as CI runs it.

## End-to-end (Playwright)

`playwright.config.ts`, journeys in `e2e/`. The run builds the site and serves it with
`astro preview` on port 4327 (`E2E_PORT` to change it; `E2E_SKIP_BUILD=1` serves the existing
`dist/`; `E2E_BASE_URL` targets a site already running, such as the deployed one). Chromium only.
The first run on a machine needs `npx playwright install chromium`.

Covered today (`e2e/app.spec.ts`): the dashboard and its example study, the footer's version and
source link, the editor filling the window with the sidebar down to the footer (Linkr's 32 px rows under *Menu*, or the protocol's acronym inside one, with the Simple / Advanced switch halfway), the open protocol's header chip menu (edit, duplicate, delete back to the dashboard; the backup from its *Backup & export* page), a tab's focus ring from the keyboard and none after a click, a new protocol named in its dialog (acronym required and unique, cancel creates nothing)
kept across a reload, the English site, a file of the previous Study Designer imported from the
dashboard (the synthetic fixture above). `e2e/catalog.spec.ts`: the Catalog page (before *Versioning* in the sidebar, nothing
fetched until asked, a Linkr project left out, the type filter and `?type=`, a template installed
from its mocked repository, `gitRepo` in `e2e/fixtures.ts`), a catalog kept after a reload with no new fetch, its date,
*Refresh*, a failed refresh keeping it shown, an unreadable stored one offering to load it again,
another catalog added (refused when unnamed, listed or not https; loaded at once), picked,
removed after asking with the community one, which is put back; a protocol imported from a
mocked git repository. `e2e/authors.spec.ts`, among the People page's journeys: the
organisations' tab, one created in its dialog, a person linked to it (the affiliation line kept
as typed), both in *Export all*, the organisation deleted after saying it unlinks the person.
`e2e/budget.spec.ts`: a template's Budget field set up (a sub-section, a rule of 10 % on
personnel capped at 12 %, set by the protocol), two organisations, a protocol's lines (a half-time
job, a trip shared 60 / 40, shares that do not make 100 % refused), the totals per section, rule,
whole and organisation, a rate held within its cap, kept after a reload; a line copied from a
cost table (a table in another currency listed but not offered, a row a year giving its duration
of one year, a share that is not a percentage refused). `e2e/reset.spec.ts`: Settings → Reset one
kind at a time (protocols, profile, this Study Designer, cost references), what each clears and
keeps in `localStorage`, and the attachments' files it deletes or leaves (protocols and cost
tables share the database). In `e2e/app.spec.ts`, the Summary page also keeps its name in each
language (the English page editing its own) and follows a protocol renamed in another tab; the
Settings organisation card opens from the keyboard.
`e2e/cost-references.spec.ts`: a table of rows made in place (a job a month, another cost per a
unit named, in the row dialog; a row edited, an amount refused, the nature filtered from its
dropdown, a source cited), versioned, kept after a reload, exported as an entity tree and imported
back as a copy, deleted; rows deleted one by one and several at once, after asking (every figure
made up). `e2e/data-models.spec.ts`: the Data models page (empty at first, pointing
to the catalog and to Linkr for editing, no way to create one; a Linkr preset ZIP built in the
test imported, opened on its own page (`?model=`, no dialog, the mapping only, nothing
editable; focus on its title; the browser's Back, Forward, the back link, Enter on the card, a
reload of its address), exported back with the parts Study Designer does not show, imported
again as a copy, installed from a mocked catalog in the import dialog, deleted after asking from a card's menu and
from its page, kept after a reload), a model edited in an older Study Designer still opening
and exporting, an address naming a model this browser does not hold, a new protocol on the default OMOP CDM v5.4 (every column on
demand), then picking a model (the summary, the downloaded SQL reading its tables) and taking a
later version of it imported with *Replace* (*Update*), a protocol saved
on a removed built-in model (OMOP CDM v5.3) keeping its mapping and saving it to the user's
models, the English page. `e2e/templates.spec.ts`: protocol templates: the
default one installed, edited and reset; a new one designed in place (a page, a group, fields set
up in *Add a field*, the check), exported as a ZIP and imported back; a protocol taking a template
(its page, a field's default value, its HTML and Word exports, its newer version offered); the Word
templates of before moved into a template; a template imported from its repository or the
catalog; one started empty, its groups dragged and deleted with their pages; a page designed
(fields reordered by drag, a tab removed, a field's id renamed, one taken refused, its width and
*required* read in a protocol's banner). `e2e/template-fields.spec.ts`: a template's own page in a
protocol (a field of each type in tabs, a written table row removed only after asking, read back
after a reload, the file among the attachments), and its text, Markdown and list fields written in
each language (the other's shown and named until written). `e2e/texts.spec.ts`: a protocol's texts
in each language, and a template's default written in both read in each by a protocol made in
French. `e2e/vocabularies.spec.ts`: the Vocabularies page's
sections and tabs in the URL, a data dictionary from a ZIP (preview, add, browse, picked in a
protocol, delete) and an ATHENA download (import in the worker, search, remove), all from files
built in the test, with no network; a vocabulary VOCABULARY.csv lists but the download lacks, shown as not in it and left unticked. `e2e/data-collection.spec.ts`: the Data collection page (add
a column, a taken name refused, drag to reorder, example ids in the preview, the column menu,
delete after confirming, read mode), the Excel export's data collection header read back with
ExcelJS, and the columns kept after a reload. `e2e/report.spec.ts`: the protocol report's pagination on the fixtures of `testing/report-fixtures.ts` (empty, short, the example study, a long protocol), each in three layouts (sections flowing, each section on a new page, every wide element in landscape): rendered and paginated in Chromium, nothing cut or lost, no heading alone at the foot of a page, no table starting with fewer than three rows, no description row parted from its variable, the appendix on its own page, page numbers in order, sheets at A4 in their orientation with landscape blocks only on landscape sheets; the PDF (`page.pdf`) with a landscape page for each landscape sheet; the anchor timeline's tooltip on hover, hidden in print. `e2e/report-export.spec.ts`: the export options dialog (PDF and HTML cards), its choices in the downloaded report and its dated file name (clock frozen), kept after a reload, and taken by a new protocol. `e2e/versioning.spec.ts`: the Versioning & export page, reached from the sidebar: an archive exported with one kind unticked (its ZIP's manifest and folders checked), imported in a fresh browser context and its elements found on their pages; an archive imported back where it came from (conflicts across kinds, one kept as a copy, one cancelled, the summary), a file it does not read, a protocol backup recognized; the English page. `e2e/texts.spec.ts`: a protocol's texts in each language, written in the page's
language, the other language's text shown and named until written. `e2e/storage.spec.ts`: this
browser's storage: a stored value that is no state kept aside, never saved over, offered as a copy
to download, and saved over only once a protocol is made; a stored protocol that cannot be read
leaving the others shown, with a notice; two tabs each showing the protocols the other makes; a
save the browser refuses said, and tried again on the next change. `e2e/catalog.spec.ts` also: an
entry with malformed fields still shown, one whose repository is on another site asking first.

Unit tests of the report (`report/render-html.test.ts`): its parts filled in the default template,
labels and escaping (a stylesheet that cannot be closed, a quote in an attribute), no event
attribute and only the app's scripts in the page, rich text rendered as Markdown (bold included), the authors' cards, the concept sets'
summary with every concept in the appendix, the criteria unfolded by group, the anchor timeline
cut into figures (names cut short given in full under their figure, the tooltip data), the window
notation, the data collection columns, the description rows, the section page breaks and the
landscape markers. `html-sanitize.test.ts`: an imported template's HTML and CSS run no script and
fetch nothing, the report's own markup and stylesheet kept. `export-render.test.ts`: the filled
page (values built by placeholders sanitized, loops between table rows, the CSP, embedded images,
the contents). `markdown-blocks.test.ts`, `export-word.test.ts`: Markdown read into Word and plain
text. `report/report-options.test.ts`: the export options' defaults, storage per
protocol and inheritance by a new one, the options of deleted protocols dropped, repair of what cannot be read, and the dated file names.

Unit tests of the data models (`data-model-library.test.ts`): storage and the move out of an
older app state (also in `persistence.test.ts`, including a browser that refuses to store),
saving a protocol's mapping as a model, search, comparing mappings, and which model a protocol uses (the untouched default, saved, changed since, its own,
missing, including the built-in models Study Designer no longer ships). Those older mappings
come from `testing/legacy-mappings.ts` (MIMIC-IV, as protocols saved it). The mapping view's
logic (`data-model-view.test.ts`): a mapping as Linkr's relations under the names an export
writes, the documentation link. A model page's address (`data-model-routes.test.ts`): read from
`?model=`, the shortest unique prefix, resolved back. The catalogs
(`catalog-sources.test.ts`): the community one by default, added, edited, removed and put back, a
duplicate or a bad address refused, their round trip; each one's last load, forgotten once it
points elsewhere, what is ignored, a browser that refuses, the date in each language. The organisations
(`organization-library.test.ts`): Linkr's fields cleaned, names per language, search, edits, storage,
import conflicts by lineage, people linked (kept through an edit, in storage and in the directory
file, unlinked on delete). The cost references
(`cost-references.test.ts`, `cost-reference-routes.test.ts`): amounts, rates, quantities and
durations read and written in each language, and refused rather than misread ("0,023", "1,2,3",
negative, past the cap), a negative amount from a file read as 0, who made a table read field by
field, the same table twice in one file, the gross from an index, the loaded cost in whole cents, versions published, search,
duplicates, storage, the entity tree's round trip, import conflicts by lineage; their addresses.
The budget (`budget.test.ts`, `budget-output.test.ts`): lines, shares (typed over 100 %, all
under, an amount of 0), totals per section, rule and organisation (a rule rounded once on its
whole base), a rule whose last section is removed applying to nothing, the duration of a line
whose period changes (12 months to 1 year; a month in days set and pointed out), the currency and
VAT kept with a line's source (an update from another currency blocked), a table at an older
version, unique line ids, caps, updates. The reset (`reset.test.ts`): the keys and databases of
each kind, and which attachments' files a reset deletes (`attachmentsToReset`). This Study
Designer's information (`instance-info.test.ts`): its texts in each language, a bare string of
before read as both. A
repository read from GitLab (`git-import.test.ts`): the archive's route, its top folder and the
folder named stripped, a missing or private repository, too large, offline, not a ZIP.

Unit tests of the archive (`archive.test.ts`, `archive-import.test.ts`): the round trip of every
kind, each element readable by its own page's parser, the manifest checks (other format, malformed
or later version), an archive of version 3 (READMEs as strings), a protocol backup of a later
version reported, an attachment id this browser keeps read under a new one, a ZIP over the
bounds, what is reported and what is kept from a damaged archive, selection filtering,
the older files (protocol backups, migrated; the author directory; the templates library, a plain
ZIP, a `.docx`; a Linkr preset ZIP, a schema JSON), conflict planning and resolution across kinds,
and the import's tally.

Writing a journey:

- import `test`, `expect` and `openApp` from `e2e/fixtures.ts`. The fixture fails any journey on an
  uncaught page exception;
- open a page with `openApp(page, path)`: it waits until the protocols' page is in place
  (`waitForIsland(page, "SettingsApp")` for another page's: the page's component name, which the
  shell marks with `data-sd-ready` once the page is shown; `"AppShell"` for the frame alone). The
  frame (the sidebar, the header) is server-rendered and shows before React handles its clicks: a
  click before is silently lost. The site is one application: a page opened from a link of the site
  does not load a document, so a journey waits for the page's mark, not for a load;
- select by role, label and visible text, never by CSS class; assert what a user would check;
- each journey starts from an empty `localStorage` (a fresh browser context), so it sees the
  content installed by default (`default-content.ts`): IMPACT and READMIT among the protocols,
  the call for projects among the templates, the demo cost grid among the cost references. A
  journey about the libraries themselves starts them empty with `withEmptyLibraries(page)`.

**Two projects** (`playwright.config.ts`): `client`, every journey above, on the client-only
build; `server`, the journeys of `e2e/server/`, only when `E2E_SERVER` is set (`npm run
test:e2e:server` sets it to `only`: the server's alone, no client build). The server's stack is
`scripts/e2e-server.mjs`: the site built with `PUBLIC_API_URL=/` and `BASE_PATH=/sd` into
`dist-server/` (git-ignored; `E2E_SKIP_BUILD=1` reuses it), then the API on a new temporary data
folder, serving that site too (`SD_STATIC_DIR`, `SD_BASE_PATH`), on port 4328
(`E2E_SERVER_PORT`). It needs uv. The journeys run in order on that one instance, the first one
setting it up: the first-run wizard with the example protocols, an account added in *Users*, a
wrong password; a protocol shared through *Members*, two co-authors editing two sections at once
and each seeing the other's change and presence (the poll: up to 10 s), a protocol's address
reloaded under the base path through the 404 page; a viewer reading without editing; the admin
importing an ATHENA download, an editor searching it without the import buttons. Their paths have
no leading slash (`./`, `settings?tab=users`), so they resolve under the base.

A failure keeps a trace in `test-results/` (`npx playwright show-trace <file>`) and an HTML report
in `playwright-report/`.

## Pre-push hook and CI

`npm install` points git at `scripts/git-hooks/` (`scripts/install-git-hooks.mjs`, from
`prepare`). `pre-push` runs typecheck and unit tests, blocking, and the server's tests when a
pushed commit touches `api/` (or for a new branch); it fails when they should run and uv is not
installed. `SD_PREPUSH_E2E=1 git push` adds the journeys. `git push --no-verify` bypasses it,
which is what the CI `test` and `test-api` jobs (`.gitlab-ci.yml`) are there to catch.

## Flaky tests

No retries (`retries: 0`): a flake shows as a failure. After touching hydration, persistence or
layout, run the journeys several times: `npx playwright test --repeat-each 5`. A failure seen once
is investigated, not rerun until it passes.
