# Planning: session planner

Read this at the start of a session and pick. One line per open item; what is done is not listed
here (the as-built is in [`../architecture.md`](../architecture.md)). The phases and their order
are in [roadmap.md](roadmap.md).

Three lists: **Decide** (needs a person's call), **Build**, **Later** (no plan to start yet).

**Effort**: S (< ½ day) · M (½–2 days) · L (several days)

*Last checked against the code: 2026-12-11.*

## Decide

| Question | Effort |
|---|---|
| Run the end-to-end journeys in CI (Playwright image, ~1 min), or keep them local and on demand? | S |
| Published versions of a protocol (snapshots, history, diff): the proposal below (*Versions*). The archive of everything is built | L |
| Protocol templates: [protocol-templates-plan.md](protocol-templates-plan.md), its open questions (the rules for a protocol's template on import; an export of another template; which calls first, with their official forms) | S |
| Budgets: [budget-plan.md](budget-plan.md): currencies, indexation by year, partners | S |
| Research portfolio: [research-portfolio-plan.md](research-portfolio-plan.md), its §9: e-mail notifications (the rest decided as proposed, 2026-12-22) | S |

## Build

### Phase 2: UI, client-only

| Item | Effort |
|---|---|
| Protocol templates, steps 2 to 8 of [protocol-templates-plan.md](protocol-templates-plan.md): fields and blocks, the Templates page (protocol templates, with their exports and versioning), the graphical editor, choosing and changing a protocol's template, HTML / PDF / Markdown export templates, calls for projects, Linkr's catalogs | L |
| People, [people-directory-plan.md](people-directory-plan.md): the page renamed *Personnes* / *People*, affiliations, People blocks with roles set by the template | M |
| A protocol's Summary page: Versioning; a task's owner, due date and page (the rest is built), [protocol-summary-plan.md](protocol-summary-plan.md) | S |
| Budgets, [budget-plan.md](budget-plan.md): cost references (salary grids, unit costs, rates) as shared entities, the Budget block, its exports (Excel workbook template) | L |
| The General information treatment (tiles with an icon and a hue per field, chips for categories, the period as a timeline, author cards) for the other sections | L |
| Dates through Linkr's `DatePickerField` (its own calendar) instead of the browser's `<input type="date">` | S |
| Move the remaining screens onto the Linkr primitives (`docs/ui-patterns.md`): hand-made overlays (`VariableDialog`, `MarkdownEditor`'s link dialog), raw `<input>`/`<button>` with `focus:ring-violet-*`, native `title=` tooltips, `text-xl` section titles | L |
| Bring the card multi-selection of Linkr's list pages (`useCardSelection`, `BulkDeleteAction`) and its sort/filter toolbar (`ListPageToolbar`, status filter) to the dashboard | M |
| Word and Markdown exports still describe a criterion by its type only; reuse `report/describe-criteria.ts` | S |
| Generated SQL: no look-back across the patient's other hospitalizations at a visit level, events not tied to a unit stay (OMOP's `visit_detail_id` on events is not in the mapping), no unit conversion, no `observation_period` bound, free-text criteria and anchors left to write by hand, PostgreSQL only (see *SQL generation* in architecture.md) | M |
| Accessibility: `FormField`, `FormTextarea` and `FormSelect` now tie their label to the control; `MarkdownEditor` and the list fields (`FormList`) do not yet | S |
| `astro check` in `typecheck` (`.astro` files are not checked today); ESLint | S |
| Unit tests for the Excel export's other sheets (the data collection sheet has its own); a journey for editing criteria | M |
| Data collection: the table is not in the reports, the Markdown or the Linkr project; a column's kind could type the Excel column (date formats, data validation) | S |
| Linkr exchange: a protocol's own schema is not in its Linkr project (Linkr keeps the mapping on the database); concept criteria with non-numeric ids (MIMIC drug names) are dropped from the Linkr cohort; a Linkr data model's notes, unit stays, joins and SQL expressions are kept for export but not shown here | M |
| Data models: a protocol takes a changed model only on request (*Update* in its Data model section; the Scripts section does not say it is behind); a model's page has no diagram (Linkr's ERD) and does not show a model's README or licence, which the import does not keep; no *Export all* on the page (the archive holds them) | S |
| Word templates: a single downloaded `.docx` carries no lineage, so importing it back makes a new template; write the lineage into the document's custom properties to recognize it, as the library file does | S |
| Word templates: drop files onto the templates page to import them; the built-in report as a read-only "Default" entry | S |
| Attachments: the Word export and the Word template export do not show attached images (the docx would need an `ImageRun` with the image's size), nor the Linkr project (Linkr keeps README attachments of its own); no rename of an attachment (its name is in the texts that cite it) | M |
| Vocabularies: a concept set's units (`dictionaryUnits` is stored, unused) as the protocol's recommended unit; resolve a set's descendants against the imported CONCEPT_ANCESTOR when the dictionary publishes no resolved list | M |
| Vocabularies: a dictionary's ZIP import ignores `concept_sets_resolved/`, so its sets join a protocol with their expression's items only; GitLab/Framagit repositories need their ZIP (their API refuses a page from another site) | S |
| Vocabularies: add an imported OHDSI concept to a concept set from the Vocabularies page's Concepts tab (the protocol's concept dialog already searches them); CONCEPT_RELATIONSHIP / CONCEPT_ANCESTOR / CONCEPT_SYNONYM are not imported (size: a full ATHENA release is several GB once indexed) | M |
| Vocabularies: ask for persistent storage (`navigator.storage.persist()`) before a large ATHENA import, so the browser does not evict it under disk pressure; test the import on Firefox and Safari with a full SNOMED | S |
| Versioning & export: the protocol app keeps its state in memory and saves it whole, so an import made on the versioning page while the app is open in another tab is overwritten by that tab's next save. Have the app follow the `storage` event, as the author directory does | S |
| Versioning & export: *Publish version* of a protocol (a frozen snapshot with its version number and a note, in IndexedDB), a History dialog (open read-only, restore as a copy or in place), then a section diff; versions as an option in the archive (`protocols/<slug>/versions/`). See *Versions* below | L |
| Versioning & export: a reminder when no archive was downloaded for a while (the date of the last one in `localStorage`), as the band says to download one regularly | S |

### Phase 3: server mode

| Item | Effort |
|---|---|
| Steps 1 to 10 of [dual-mode-plan.md](dual-mode-plan.md) built 2026-12-21 on `dev` (what differs from the plan: its §0). Left: build and run the Docker images (not built yet), name them (question 11), the tutorials on `linkr-website` (installing, accounts, sharing a protocol) once server mode is released | M |
| Server mode: a screen for the orphan files (`POST /files/gc`), and the vocabularies' relationships, ancestors and synonyms on the server (§3.9) | M |
| Versioning & export: a **Git repository** tab, Linkr's first (`GitRepositoryTab`), one repository per Study Designer, protocol, template and cost reference: link a repository, push the tree the page builds; pull in a second phase. Server mode only. [git-sync-plan.md](git-sync-plan.md) (decided 2026-12-22) | L |
| Protocol versions as git commits instead of IndexedDB snapshots, history and diff from the repository, as in Linkr | L |
| MCP server for agents, [mcp-plan.md](mcp-plan.md): built 2026-12-23 on `dev` (20 tools, stdio and HTTP, Docker profile). Left: library writes, activity entries marked as the MCP's, prompts, a tutorial on `linkr-website` | M |
| Research portfolio, [research-portfolio-plan.md](research-portfolio-plan.md): roles, statuses, functions and assignees, facets and the Statistics page built 2026-12-22 on `dev` (its §0). Left: teams, comments, notifications, the intake template (§6); the tutorials on `linkr-website` | M |
| The `study-designer-portal` repository, prepared 2026-12-22 (§7), to push. Left: a Study Designer release tag for its `SD_REF`, a `SITE_URL` for `astro.config.mjs` | S |

## Later

| Item | Effort |
|---|---|
| Bundle size (~700 KB gzipped): split the app per section | M |
| Astro 5 → 7 (`npm audit`'s remaining critical and high advisories: Astro's `define:vars`, its bundled zod, sharp, svgo, esbuild). Not exploitable on this static site: `define:vars` only ever receives constants, the rest runs at build time. A major upgrade: integrations, content collections and the build to check | M |
| Replace ExcelJS (unmaintained; its advisories, through `archiver`, `unzipper`, `uuid`, are in its Node-side file reading and writing, which the browser export does not use) by a maintained writer of `.xlsx` that the Excel export and its data collection header can use | M |
| Translate the About text and the navbar through the label table rather than inline ternaries | S |
| Share code with Linkr instead of copying it: the UI primitives (`src/components/ui/`) and the report template (`report-template.ts`) are copies today. A shared package needs both repos to agree on its home and release | M |
| Linkr's footer to link its version to its commit, as Study Designer's does | S |
| A "Not found" page in the app for a protocol URL this browser does not hold (Linkr's `EntityNotFound`), instead of opening the dashboard | S |

## Versions (proposal)

Linkr 2.4.7, read for this: it has no instance-wide archive; its largest unit is the workspace ZIP
(`lib/entity-io.ts`), a folder per entity, each with an `entity.json` manifest (`lineageId`,
`parentLineageId`, `version`, `createdBy`, `appVersion`, `minAppVersion`; the local id is never
exported), read back with Linkr's lineage conflicts (Replace / Keep both). Its `version` is a
hand-set semver label (`version-field.tsx`, bump buttons). History, diff and restore are git on
the server only; front-only Linkr keeps no history.

- **Built: the archive and its page** (steps 1 and 2 below). *Versioning & export*, Linkr's
  versioning page with Export and Import tabs, writes and reads `study-designer-archive-<date>.zip`;
  see [architecture.md](../architecture.md) (*Versioning & export*). It differs from this
  proposal on three points: each element is stored in the file its own page already reads (a
  protocol backup, an author directory file, the template library, a Linkr preset folder), not a
  new `entity.json`, so no new parser and a file taken out imports on its page; the version check
  is the archive's own `version` (refused above `ARCHIVE_VERSION`), not a `minAppVersion`; the
  "back up everything" action is the page only (the user menu's backup of every protocol was
  removed). Vocabularies stay out. The semver field with bump buttons was built
  before (`VersionField`).
- **Skip**: 3-way pull, merge requests, server-side assembly, `organization.json`,
  `git-links.json`. Git itself comes with server mode (see *Phase 3*).
- **Versions, client-only** (Linkr has no equivalent): *Publish version* freezes a full snapshot of
  the protocol with its version number and a one-line note, in IndexedDB (store
  `protocol-versions`, keyed by lineage and version). No autosave history. The example protocol is
  ~40 KB of JSON (~8 KB gzipped), so 50 versions take ~2 MB, or ~400 KB compressed
  (`CompressionStream`): too much for `localStorage` (~5 MB shared), fine for IndexedDB. A History
  dialog lists them, opens one read-only, restores it as a copy or in place (asks first). A diff
  comes later: which sections changed, then a text diff of a section.
- **Order**: (1) manifest and entity files, pure and unit tested (done); (2) import of the
  archive with selection and the conflict queue (done); (3) *Publish version* with the History
  dialog, on the versioning page and the protocol menu; (4) the section diff; (5) versions as an
  option in the archive (`protocols/<slug>/versions/<version>.json`); (6) in server mode, git
  commits replace the IndexedDB snapshots, as in Linkr.

