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
| Version source once a server exists: keep `package.json`, or a root `VERSION` file both sides read, as Linkr does? | S |
| Server mode: the open questions of [dual-mode-plan.md](dual-mode-plan.md) §4 | M |

## Build

### Phase 2: UI, client-only

| Item | Effort |
|---|---|
| The General information treatment (tiles with an icon and a hue per field, chips for categories, the period as a timeline, author cards) for the other sections | L |
| Dates through Linkr's `DatePickerField` (its own calendar) instead of the browser's `<input type="date">` | S |
| Move the remaining screens onto the Linkr primitives (`docs/ui-patterns.md`): hand-made overlays (`AnalysisDialog`, `VariableDialog`, `ConceptSetPicker`, `SchemaPresetsManager`, `MarkdownEditor`'s link dialog), raw `<input>`/`<button>` with `focus:ring-violet-*`, native `title=` tooltips, `text-xl` section titles | L |
| Bring the card multi-selection of Linkr's list pages (`useCardSelection`, `BulkDeleteAction`) and its sort/filter toolbar (`ListPageToolbar`, status filter) to the dashboard | M |
| Word and Markdown exports still describe a criterion by its type only; reuse `report/describe-criteria.ts` | S |
| Generated SQL: a free-text criterion breaks the cohort query (`AND /* … */` with no condition); death, duration and care-site criteria produce nothing; period dates and text descriptions go in unescaped; an event anchor (`variable_event`) leaves its concept list empty (`IN (/* concept_set: … */)`) instead of reading the concept set's filtered view, and a care-unit anchor reads `vd.` without joining `visit_detail`. Pinned as is in `__snapshots__/sql-builder.test.ts.snap` | M |
| Accessibility: `FormField`, `FormTextarea` and `FormSelect` now tie their label to the control; `MarkdownEditor` and the list fields (`FormList`) do not yet | S |
| `astro check` in `typecheck` (`.astro` files are not checked today); ESLint | S |
| Unit tests for the Linkr ZIP and Excel exports; a journey for editing criteria | M |
| Word templates: a single downloaded `.docx` carries no lineage, so importing it back makes a new template; write the lineage into the document's custom properties to recognize it, as the library file does | S |
| Word templates: drop files onto the templates page to import them; the built-in report as a read-only "Default" entry | S |

### Phase 3: server mode

| Item | Effort |
|---|---|
| Storage behind an interface (`ProjectStorage`), localStorage as its first implementation: the step that does not need a server ([dual-mode-plan.md](dual-mode-plan.md) §3, step 1) | M |
| The rest of [dual-mode-plan.md](dual-mode-plan.md), once §4 is decided | L |

## Later

| Item | Effort |
|---|---|
| Bundle size (~700 KB gzipped): split the app per section | M |
| Translate the About pages and the navbar through the label table rather than inline ternaries | S |
| Share code with Linkr instead of copying it: the UI primitives (`src/components/ui/`) and the report template (`report-template.ts`) are copies today. A shared package needs both repos to agree on its home and release | M |
| Linkr's footer to link its version to its commit, as Study Designer's does | S |
| A "Not found" page in the app for a protocol URL this browser does not hold (Linkr's `EntityNotFound`), instead of opening the dashboard | S |
