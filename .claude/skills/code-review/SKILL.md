---
name: code-review
description: Run a structured quality + security review of recent Study Designer changes (security of imported content and generated SQL, correctness, global coherence, comments, tests, docs). Logs each review with its date and the commit range covered in REVIEW-LOG.md. Use when the user asks to review the code, audit recent work, or check quality before merging into main.
argument-hint: [since-commit-or-range | all (optional)]
---

# Study Designer Code Review

You are performing a disciplined review of recent changes to Study Designer. The user is **not** a
developer and cannot review every line themselves: your review is the main quality gate. Be
thorough, concrete and honest. Do not rubber-stamp.

Read `AGENTS.md`, `docs/conventions.md` and `docs/testing.md` first; read `docs/ui-patterns.md`
before reviewing any UI change. They are the rules this review checks against.

## Step 0: Determine the review range

1. Read `.claude/skills/code-review/REVIEW-LOG.md`. The newest entry records the **last reviewed
   commit** (`Last reviewed commit:`).
2. Decide the range:
   - If the user passed an argument, use it (`abc123..HEAD`, a single commit, or `all` for the
     whole codebase at `HEAD`).
   - Else, review from the last reviewed commit to `HEAD`: `git log --oneline <last>..HEAD`.
   - If the log has no entry yet, review the whole codebase at `HEAD` (it was never reviewed) and
     say so.
3. Get the diff: `git diff --stat <last>..HEAD`, then the diff itself, and `git status` for
   uncommitted work (review that too). Leave out generated or fetched files from the line-by-line
   read: `src/lib/study-designer/default-content/**`, `default-template/template.json`,
   `__snapshots__/**` (read a snapshot's diff only to check it is intended), `package-lock.json`
   (but check what it adds).
4. Tell the user the range and the list of commits before diving in.

**Large ranges** (more than ~40 files of code): split by area and run one reviewer agent per area
in parallel, each given this checklist, the files it owns and the commits that touched them.
Typical areas: SQL builder, criteria and concept sets; persistence, migrations, import/export and
the archive; reports and document exports (HTML, PDF, Word, Markdown, Excel); protocol templates
and their fields; budget and cost references; vocabularies, data models, catalog and git import;
shell, pages, routes, i18n, `src/components/ui/`. Re-read every 🔴 and 🟠 yourself before
reporting it.

## Step 1: Review across six dimensions

Go file by file. For **each** finding record: file:line, severity (🔴 critical / 🟠 important /
🟡 minor), the problem, and a concrete fix. Group findings by dimension.

### 1. Security

The app is static and client-only: the trust boundary is **content that comes from outside**
(a file the user imports, a catalog, a git repository, a DOI or data-dictionary response, a
README) and the **SQL and documents the app writes** for someone else to run or open.

- **Generated SQL** (`sql-builder.ts`, criteria, concept sets): string literals escaped,
  identifiers only from what the schema mapping declares, numeric ids checked as integers, no
  user text able to close a comment (`*/`, `--` at a line end) or a literal. The user runs this SQL
  on a clinical database (`docs/conventions.md` § Generated SQL).
- **HTML injection**: every string written into HTML (the report, HTML exports, template exports,
  previews) is escaped; Markdown rendered with `rehype-raw` or any `dangerouslySetInnerHTML` /
  `innerHTML` on content from outside is a 🔴 unless it is sanitized. KaTeX with `trust` enabled,
  `javascript:` links and `<a target=_blank>` without `rel=noopener` count too.
- **Imported files** (JSON backups, archive ZIPs, Linkr ZIPs, `.docx`, CSV, Parquet, ATHENA):
  shape validated before storage (a malformed file is refused or repaired, never stored as is),
  `__proto__` / `constructor` keys unable to pollute objects that are merged, ZIP sizes and entry
  counts bounded (zip bombs), paths in a ZIP never trusted as folders, file names in downloads
  sanitized.
- **Network**: the only calls are the ones listed in `docs/architecture.md` § Network calls, each
  started by a user's action. A new remote call, an asset from a CDN, analytics or telemetry is a
  🔴 (AGENTS.md: no backend, no telemetry). URLs built from user input are checked (https, host).
- **Storage**: `localStorage` / IndexedDB writes survive a full quota or a refusing browser
  (degrade, keep what is in memory, tell the user); nothing secret is stored.
- **Dependencies**: a newly added package is real, intended, maintained, under an accepted licence
  (MIT / Apache-2.0 / BSD / ISC; GPL/LGPL compatible; **AGPL refused**), and its bundle cost is
  justified (heavy ones loaded with `import()`). Run `npm audit --omit=dev` and report the
  advisories that reach shipped code.

### 2. Correctness and state-of-the-art code

- Off-by-one, null/undefined, async races (a dialog closed before its fetch resolves, two imports
  at once), missing `await`, unhandled rejections, stale closures (hook dependency arrays).
- **State**: every protocol change goes through the reducer (`UPDATE_SECTION` for section data);
  no state mutated in place.
- **Persistence**: a change to the shape of `StudyProtocol` (or another stored library) that an
  older saved project or file would misread has its migration in `persistence.ts`
  (`migrateProject`), a bump of `CURRENT_VERSION` and a test; an added field is filled on load
  (`fillMissingFields`, `defaults.ts`). Imports of older files keep working.
- **Texts in each language**: a protocol's free texts are kept per language (`texts`, `{ fr, en }`)
  beside the value software reads. A new free-text field of a protocol, template or library entry
  that is stored as a bare string is a finding; so is an export that writes the wrong language.
- No new `any`, no `console.log`, proper TypeScript types; no `@ts-ignore` without a reason.
- React: keys on lists, no heavy work in render that belongs in `useMemo`, effects cleaned up,
  no setState after unmount.
- **Medical accuracy**: OMOP CDM, SNOMED, LOINC and UCUM conventions followed; no invented
  clinical fact, concept id or unit (AGENTS.md).

### 3. Global coherence

- Follows the patterns of its neighbours (reducer actions, library modules in `lib/`, component
  structure, props interfaces ending in `Props`, hooks then effects then handlers then JSX).
- Logic that can be tested alone lives in `src/lib/study-designer/`, not in a component.
- Reuse: logic duplicated from an existing `lib/` helper; a second implementation of what a
  shared module does (escaping, ids, short ids, file download, ZIP reading, lineage conflicts).
- **Labels**: every user-facing string through `t("sd.…")`, key in **both** `fr` and `en` of
  `src/lib/i18n.ts`, wording following `docs/ui-patterns.md` § Words (no *JSON* or *localStorage*
  in the UI; in French a Word template is a *template*, a schema a *modèle de données*, never
  *modèle* alone). Dead keys left behind by the change.
- **UI** (`docs/ui-patterns.md`): rebuilt instead of reused (a hand-made overlay instead of
  `DialogShell`, a delete without `ConfirmDialog`, a table that should be `DataTable`), sizes off
  the type scale, raw palette colours instead of theme tokens, a primitive of `src/components/ui/`
  edited so it no longer diffs against Linkr's. A bespoke component may be right when the code
  says why.
- **Accessibility** in new code: labels tied to controls, clickable cards as buttons or links,
  icon-only buttons with an `aria-label`.
- **File size**: flag files pushed past ~600 lines (`docs/conventions.md`); suggest an extraction.

### 4. Comments and readability

- Flag **narrating** comments that restate the line below. Do not flag a comment for describing
  *what*: `docs/conventions.md` § Comments lists what earns a comment (non-obvious why, invariant,
  domain fact, opaque code, contract on an exported function). Test each with "would deleting it
  lose anything?".
- Flag comments the change made false (a function renamed, a rule moved).
- Deferred work as prose (`// for now we skip…`) must be `// TODO(scope): …`.
- Dead code, commented-out code, leftover debug, unused exports.

### 5. Tests

- New or changed pure logic in `src/lib/` (SQL builder, persistence and migrations, exports,
  parsers, budget arithmetic, imports) has its unit test in the same change, with the input that
  breaks it (an adversarial case: a quote, `*/`, an empty list, an older file).
- A changed user journey updates `e2e/`; a changed label updates the journeys that select by it
  (grep the old text in `e2e/`).
- A snapshot change is intended and its diff read; a snapshot holds nothing that changes between
  runs.
- Tests that test nothing (assert on a mock, always green) or are skipped without a reason.
- The `update-tests` skill writes missing tests: offer it rather than doing it inside the review.

### 6. Docs

- `docs/architecture.md`, `docs/testing.md` (its list of journeys) and `docs/ui-patterns.md`
  still describe the code after the change; a new network call is in § Network calls; a new
  storage key in § Persistence.
- A changed user workflow likely needs the Study Designer tutorials on `../linkr-website`
  (`src/pages/resources/sd-*.mdx`, `design-study.mdx`, FR and EN): name the page.
- `package.json` `version` unchanged unless the user asked; if the change seems to warrant a bump,
  say so.

## Step 2: Verify, don't assume

- Before reporting a security or correctness finding as 🔴, re-read the surrounding code to
  confirm it is real (not guarded elsewhere). False alarms erode trust. Mark each 🔴/🟠
  CONFIRMED (traced or reproduced) or PLAUSIBLE.
- Run `npm run typecheck` (blocking, zero errors) and `npm test`; include the results.
- Run `npm run test:e2e` when the range touches pages, components, hydration, persistence,
  routes or layout. Never start the user's dev server; the journeys serve their own build
  (port 4327). Say for each failure whether the range caused it.
- `git diff <last>..HEAD -- package.json` must not move `version` unless asked.

## Step 3: Write the verdict and log it

1. Present a summary to the user: counts by severity, the top things to fix, and an overall
   verdict (Ship it / Fix-then-ship / Needs work). Fix nothing before the user has read the
   findings, unless they asked for fixes.
2. Prepend a new entry (newest on top, under the template) to
   `.claude/skills/code-review/REVIEW-LOG.md`. Set `Last reviewed commit:` to `git rev-parse HEAD`.
3. Do **not** invent the date: take it from the environment context or `git log -1 --format=%cd`.

## Security findings in published code

The repository is public and `main` is the deployed site. A 🔴/🟠 security finding in code
already on `main` is written in `REVIEW-LOG.md` in neutral terms (the invariant broken and the
file, never how to exploit it) until its fix is on `main`; the details go in the reply to the
user. Commit messages and test names of the fix state the invariant, not the attack.

## Tone

Be direct. Surface real problems plainly without softening. If something is genuinely good, say
so briefly. The user relies on this review catching what they cannot.
