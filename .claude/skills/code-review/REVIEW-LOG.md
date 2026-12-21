# Code Review Log

Chronological log of code reviews run via the `code-review` skill. Newest entry on top, under the
template. Each review covers the commit range from the previous review's `Last reviewed commit` up
to the `HEAD` at review time.

> The skill reads the topmost `Last reviewed commit:` to know where to start the next review.

---

## Template (copy for each new review)

```
## YYYY-MM-DD: <short title>

- Reviewed by: <Claude model / person>
- Range: <prev-sha>..<head-sha>  (<N> commits)
- Last reviewed commit: <head-sha>
- Verdict: Ship it | Fix-then-ship | Needs work
- Tests: typecheck <0 errors> · unit <N passed> · e2e <N passed / not run, why>

Findings:
- 🔴 <critical> — file:line — problem → fix
- 🟠 <important> — file:line — problem → fix
- 🟡 <minor> — file:line — problem → fix

Notes / follow-ups:
- ...
```

---

## 2026-12-21: Fixes of the first review

- Fixed by: six parallel fixers (Claude Opus 5.5), one worktree and branch each (`fix/sql`, `fix/persistence`, `fix/exports`, `fix/templates`, `fix/budget`, `fix/shell`), disjoint file ownership; the lead merged them into `dev`, resolved the conflicts (the reducer moved to `app-reducer.ts`, the lockfile rebuilt and `npm audit fix` applied again, two docs hunks), and fixed what the merges broke (labels read from the page in jsdom unit tests; two journeys). User decision (2026-12-21): fix every finding. 59 commits after 29f0816, 280 files, +12.2k / −7.2k (lockfile and snapshots aside). No version number changed.
- 🔴 all six fixed: template HTML through an allow-list sanitizer (DOMPurify 3.5.2), a CSP in exported pages, the print frame sandboxed (postMessage); concept set descriptions through `ConceptSetDescription` (no raw HTML), `rehype-raw` removed; generated SQL through `sql-text.ts` (identifiers, literals, comments, integers, dates) and imported names validated; the SQL rewritten (grouping per statistical unit, concepts routed by OMOP domain, descendants / mapped / excluded via `concept_ancestor` and `concept_relationship`, units, windows, anchors, value and count criteria), every output parsed by PostgreSQL's parser (`libpg-query`) in the tests; a load failure never saves the demo over the stored protocols (copy kept aside, notices, error boundary); imported protocols shape-checked (`protocol-shape.ts`).
- 🟠 and 🟡: fixed as listed by each branch's commits. Notable decisions: a budget rule left with no section applies to nothing; only tables in the budget's currency can be picked; this Study Designer has its own Reset scope; two tabs merge per protocol (a change wins, else the later `updatedAt`); installing from another host asks first; archive format 4; remote images render as links; an untranslatable criterion is left out of the WHERE with a `-- TODO(sql)` line (never `TRUE`, which inverts under NOT); no `observation_period` bound (documented); ATHENA never clears a vocabulary its CONCEPT file does not hold; labels carried once per page in its language (the 85 KB gz chunk on every page is gone); Monaco 0.58; Node 22 in CI and engines; 171 unused labels removed, with a test that fails on a label no code reads.
- Found while fixing: Ctrl+S in Scripts saved the last render's draft (keys typed just before were lost); a click within 50 ms of a drop is held by dnd-kit (a journey waits it out).
- Gates on the merged tree: typecheck 0 · unit **914 passed** (86 files) · e2e **108 passed** · `npm audit --omit=dev` 17 (1 critical, 6 high) from 36: what is left needs Astro 7 or replacing ExcelJS (both in `docs/planning/README.md` "Later"), none exploitable on the static site.
- Left: an e2e journey for cancelling an ATHENA import; `importProjectsJson` labels a file of the previous Study Designer imported without `t` in French on an English page (no caller does today); a few tables' row buttons still stop their click, leaving an open column filter open; the default value in the other language is not written on the *Change template* path; a version bump may be warranted by the change of the generated SQL (the user's call).

## 2026-12-21: First review, whole codebase

- Reviewed by: Claude Opus 5.5 — six parallel area reviewers (SQL and clinical logic; persistence, imports, archive, catalog; reports and document exports; protocol templates and section pages; budget, cost references, people, settings; vocabularies, shell, shared UI, i18n, build). The lead re-read or reproduced every 🔴 and the 🟠 marked CONFIRMED below.
- Range: ee85a08..b2bf974 (159 commits, the whole history: the codebase as it stands at HEAD, no earlier review). Clean working tree.
- Last reviewed commit: b2bf974b666da50a480e5a980d3d9581f825ad4f
- Verdict: **Needs work.** 6 🔴, ~40 🟠, ~110 🟡. Nothing fixed in this session (the user reads the findings first).
- Tests: typecheck 0 errors · unit **739 passed** (78 files) · e2e **96 passed** (1.1 min) · `npm audit --omit=dev` 36 advisories (2 critical, 17 high), none exploitable on the static site as used today; `npm audit fix` (non-breaking) clears xmldom (docxtemplater, parses imported .docx), vite (dev server), postcss and others. i18n parity fr/en 2,425 keys each. Version number untouched.

Findings (🔴 all CONFIRMED):
- 🔴 Security — HTML from imported templates — `export-render.ts:281` (`sanitizeHtml`, `sanitizeCss`), `report/print.ts:46`: the template export sanitizer does not hold its contract (deny-list regexes), and the print frame is not sandboxed, so imported template content can act in the app's origin. → allow-list sanitizer (DOMPurify or a DOMParser walk), a CSP meta in the exported page, a sandboxed print frame; adversarial tests.
- 🔴 Security — remote Markdown rendered as raw HTML — `variables/ConceptSetPicker.tsx:1030` (`rehype-raw`, data dictionary descriptions). → render through `vocabularies/ConceptSetDescription.tsx`, which already drops raw HTML.
- 🔴 Security/Correctness — generated SQL does not escape every user text — `sql-builder.ts:91,94,119,536,615,623` (period dates, free-text criteria, variable names as identifiers and in comments); `:79,111,284,369,379` concept ids and numbers unchecked; `linkr-schema.ts:236-361` imported table/column names not validated as identifiers. → `sqlIdent`, `sqlComment`, `sqlInt`, `sqlNum`, date pattern, `IDENT` on import; adversarial tests.
- 🔴 Correctness (clinical) — the extraction SQL computes the wrong data — `sql-builder.ts:600,617` `GROUP BY patient, date`: mean/min/max/first/last per event, not per patient, rows repeated in the wide table; `:269,393,542` every concept set and variable read from the first event table whatever its OMOP domain (a condition or drug set finds nothing); descendants, mapped and excluded concepts ignored (`concept_ancestor` never used). → group per patient (per visit for unit=visit), route by `domainId`, expand descendants minus excluded.
- 🔴 Data loss — `persistence.ts:146-169` + `StudyDesignerContext.tsx:229-244`: any exception while loading returns the default protocols, which the auto-save then writes over the stored ones. → migrate each project in its own try/catch, keep a copy of an unreadable state, never save the fallback over it.
- 🔴 Robustness — imported protocols are not shape-checked (`persistence.ts:21-87`, `protocol-backup.ts:100`): a malformed criteria tree or a non-object project is stored, then every load crashes (`protocol-texts.ts:77` criteriaEntries, WeakMap key); no error boundary. → one validator in `importProjectsJson`/`migrateProject`, an error boundary on the app island.

🟠 (CONFIRMED unless noted):
- SQL: fallback CTE uses alias `e.` for `fv` (invalid, in the snapshot) and has no concept filter (`sql-builder.ts:230-236,614`); views/CTEs referenced but not created for empty sets (`:254,541,629`); `years` windows written as days (`:310-326`); a window with no anchor writes invalid SQL, `unit_*` anchors read `vd.` with no join, `variable_event` writes an empty `IN ()` (`:586-588,613,488`); age and visit_duration CTEs repeat a patient per visit (`:428-476`); concept criteria ignore value and occurrence filters and are not tied to the visit (`:99-115`); units (`retainedUnit`) ignored, hour windows on dates, no observation_period bound. Tests: 9 tests, no adversarial input, the snapshot pins invalid SQL.
- Concept criteria show French names on /en/ (`ConceptCriteriaForm.tsx:31` `locale = "fr"`).
- Persistence: quota errors only `console.warn` (`persistence.ts:177`); two tabs overwrite each other's protocols (no `storage` listener; `reset.ts:83` comment false); dashboard import accepts non-objects, missing and repeated ids, any version (`persistence.ts:232`); protocol attachments not validated (file name written back as a ZIP path, missing mimeType, id collision) (`protocol-backup.ts:74`); no bound on ZIP entries or size in any importer; catalog entries not normalized, a malformed entry crashes the Catalog page, offline too (`linkr-catalog.ts:107`, `CatalogBrowser.tsx`); `attachmentUsage` ignores the other language's texts, so deleting a cited file is not warned (`attachments.ts:137`).
- Texts in each language: changing template drops the other language of orphaned fields' values (`protocol-texts.ts:202-224`, reproduced); a bilingual default value only written in the creating language (`protocol-template.ts:260`); data collection column labels, `customConceptName`, tasks, instance name/description still bare strings.
- Exports: attached images not embedded in the HTML/PDF report parts (`export-render.ts:104` without `attachmentUrls`); Word and Markdown exports ignore the locale for protocol texts (`export-word.ts:370`, `export-markdown.ts:68`); Linkr README written with French texts from the English page (`export-linkr.ts:208`); eligibility criteria lose their content in Word and Markdown and show raw OMOP ids (`export-word.ts:752`, `export-data.ts:43`); Markdown images load any remote URL (`MarkdownEditor.tsx:207`, also `ConceptSetDescription.tsx`; not in § Network calls).
- Budget: removing a rule's only section turns it into a rule on every line (`budget.ts:465,494`, reproduced); updating a row whose period changed keeps the duration (12 months → 12 years) (`budget.ts:589`); a new line keeps `duration: 12` whatever the row's period (`BudgetBlock.tsx:113,650`); rows copied across currencies / VAT bases with no warning; `parseAmount("0,023")` = 23,00 € and bad groupings accepted (`cost-references.ts:103`, reproduced); Reset of protocols deletes every attachment, including templates', cost tables' and the instance's READMEs' (`reset.ts:38`); Reset descriptions say less than what is cleared (people → organisations, profile → instance info).
- Vocabularies: a ticked vocabulary absent from CONCEPT is cleared from the library (`athena-import.worker.ts:145,167`; PLAUSIBLE: depends on ATHENA's VOCABULARY.csv listing every vocabulary); the worker's import plan has no unit test.
- Bundle: the whole label table of both locales ships in `dialog-shell.*.js` (~85 KB gzipped, every page) and again as each island's props (`index.html` 54 KB gzipped) (`ui-labels.ts:1`).
- Dependencies: `npm audit fix` (non-breaking); plan monaco 0.58 (dompurify), an Astro upgrade (5 → 7), exceljs replacement (unmaintained).
- Tests: export sanitizer, persistence imports, protocol texts (template change, duplicate, emptied English), budget (above), cost amounts — adversarial cases missing.

🟡 (grouped): routes `decodeURIComponent` / backslash in `?p=` leave the app blank (`routes.ts:35,62`); unguarded `localStorage` reads (`use-profile`, `HeaderActions`, `BaseLayout`, `use-column-visibility`); GitHub dictionary URL check not anchored, paths not encoded, truncated tree not checked (`dictionary-content.ts:355`, `dictionary-source.ts`); empty concept_id stored as 0 (`athena.ts:122`); `git clone` without `--` in the build script; git import pagination unbounded, size checked after download; `keptValue` vs `withLabel` disagree on an emptied English text; README.md files written but never read; archive version not bumped for bilingual READMEs (PLAUSIBLE); two-means sample size uses z (63 vs 64 per group for d=0.5); `parseDay("2026-02-31")` accepted; view names collide (`PaO2/FiO2`, `PaO2-FiO2`); ~170 unused i18n keys; 8 unused `@radix-ui/*` dependencies; hardcoded strings and French punctuation (` :`) in budget, concept criteria, ConceptSetPicker, markdown-format placeholders, `use-template-import`; native `title=` on controls; hand-made overlays without focus trap (ConceptSetPicker, ConceptSetDetail, AnalysisDialog); deletes without confirmation in table/file/people fields; raw `text-amber-700`; tabs without a keyboard focus ring; a11y gaps in FormField, AddFieldDialog, TemplatePageView; files over 600 lines (ConceptSetPicker 1041, BudgetBlock 851, render-html 788, TemplateSettingsPanel 775, export-word 768, legacy-import 672, archive 651, FormField 617, TemplateFieldInput 609); dead code (SqlPreview, TimelineVisualization, FormDynamicListSortable/FormNumber/FormDate, fetchTemplateFiles, export-starters `esc`/`HTML_LOOPS`); three HTML escapers and two `compareVersions`; stale or misplaced comments (template-edit.ts:69, protocol-template-library.ts:90, FormField.tsx:39, reset.ts:25, BudgetUpdatesDialog.tsx:14, CostTablePage.tsx:35, use-location.ts:5, StatusBar.tsx:23, export-render.ts:25, ExportEditor.tsx:363); saves of profile/instance/organisation throw on quota with no message; old .docx not freed on export replace; CI on Node 20 (end of life).

Docs: architecture.md § SQL generation silent on what the SQL ignores; § Network calls lists `doi.org` (only crossref is called) and not remote Markdown images; § Persistence version check, two-tab overwrite; § Page shell, § Layout and the ProjectMenu "backup" item stale; `exportToWord` and `renderProtocolHtml` described as current; testing.md journey list misses `texts.spec.ts`, `template-fields.spec.ts`, describes templates.spec.ts as before; linkr-website has no tutorial for protocol templates, the budget and cost references, or texts in each language.

Notes / follow-ups:
- Good: sample-size formulas checked against Riley 2020 / pmsampsize, Fleiss, Cohen (correct, cited, pinned to worked examples); money in integer cents with largest-remainder splits; `render-html.ts` escapes consistently; docxtemplater without an expression parser; the per-language view/commit design; lineage conflicts consistent across kinds; ATHENA streaming reader; URL layer copied verbatim from Linkr.
- Suggested order: the 6 🔴 (security and data loss first, then the SQL semantics), then persistence and export 🟠, then tests with `update-tests`.
