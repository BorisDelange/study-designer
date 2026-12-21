---
name: update-tests
description: Audit and bring Study Designer's tests up to date with the code — find what changed since the last audit, add the missing tests (unit tests of src/lib, end-to-end journeys in e2e/), update the ones the change made stale, retire the dead ones. Logs each audit in AUDIT-LOG.md so the next one starts where this one stopped. Use when asked to update, audit or complete the tests, after a feature lands without tests, after a code review flags missing tests, or before merging into main.
argument-hint: "[<git range> | <area>]"
---

# Keep Study Designer's tests up to date

What deserves a test and how the tiers work is in `docs/testing.md`; the rule that tests
follow the code is in `AGENTS.md`. This skill is the audit loop around them.

## 1. Range

Read the newest entry of `AUDIT-LOG.md` (next to this file): its `Last audited commit` is where
this audit starts, up to `HEAD`. An argument overrides it (a git range, or an area such as
`budget`, `sql`, `exports`). No entry yet: audit the last 30 commits on the current branch.

```bash
git log --oneline <from>..HEAD
git diff --stat <from>..HEAD -- . ':!src/lib/study-designer/default-content/**' ':!src/lib/i18n.ts' ':!package-lock.json'
```

Also read the newest entry of `.claude/skills/code-review/REVIEW-LOG.md`: its *Tests* findings
are tests already known to be missing.

## 2. Inventory: what each change asks of the tests

Go through the changed files and fill one list per tier. A file can land in several.

| Change | Test it needs | Where |
|---|---|---|
| Pure logic in `src/lib/` a user's data goes through (SQL builder, persistence and migrations, imports and exports, parsers, budget arithmetic, amounts, routes, texts in each language) | unit test, with an adversarial case | `src/lib/**/<name>.test.ts`, next to the code |
| The SQL builder's output | the unit test and, if the output moves, the snapshot (read its diff) | `sql-builder.test.ts`, `__snapshots__/` |
| A change to the shape of a stored protocol or library | a test reading a file of before (an older version, a missing field) | `persistence.test.ts`, `archive*.test.ts`, the library's test |
| An importer of outside content (backup, archive, ZIP, catalog, git repository, dictionary, .docx) | a malformed file, a file too large, a non-object, a duplicated id | the importer's test |
| HTML written for a report, an export or a preview | a `<script>`, `</style>`, a quote in an attribute, a remote image | the renderer's test |
| A new screen, or a change to a journey a user relies on | an end-to-end journey, or an update of the one it changed | `e2e/<area>.spec.ts` |
| A changed label in `src/lib/i18n.ts` | the journeys that select by it | grep the old text in `e2e/` |
| A removed or renamed function, page or key | delete or rename its tests | grep the old name in `src/` and `e2e/` |

React components are not unit-tested (`docs/testing.md`): their behaviour goes in a journey, and
logic worth a unit test moves down into `src/lib/` first. A UI change gets a journey only when it
changes what a user does, not how it looks.

## 3. Stale and dead tests

- `npx vitest list` fails on a test importing something gone. Every `skip`, `todo`, `test.fixme`
  in the range: is its reason still true?
- A snapshot that pins wrong output (invalid SQL, a missing value) is a bug report, not a
  reference: fix the code, then the snapshot.
- **Churning tests**: a test edited in most commits of the range is testing something volatile;
  push the logic into a pure function and test that, or delete the test.
- `docs/testing.md` lists every journey file and what the unit suites cover: a new or removed
  spec updates that list.

## 4. Write them

Follow `docs/testing.md`. Two rules that keep being relearned: test the input that breaks it, and
**watch each new test fail** (revert the fix or break the code, see it red, restore).

- Unit: Node environment; stub browser globals (`vi.stubGlobal`) rather than switching the suite
  to a DOM; a file that needs a DOM declares it on its first line (`// @vitest-environment …`).
  Freeze the clock for anything dated. Fixtures are synthetic: never a real protocol.
- Journeys: import `test`, `expect`, `openApp` from `e2e/fixtures.ts`; open pages with
  `openApp(page, path)`; select by role, label or visible text, never by CSS class; assert what a
  user would check. Each journey starts from an empty browser with the default content;
  `withEmptyLibraries(page)` when the journey is about the libraries themselves. No network:
  mock it (`page.route`), as `catalog.spec.ts` does.

## 5. Run what you touched

`npm run typecheck`, `npm test`, and for journeys `npx playwright test e2e/<spec>.ts` (the run
builds the site; `E2E_SKIP_BUILD=1` reuses a fresh `dist/`). After touching hydration,
persistence or layout: `--repeat-each 5`. A new test that exposes a bug is a finding: report it,
do not loosen the test.

## 6. Log the audit

Prepend an entry under the template of `AUDIT-LOG.md`:

```
## YYYY-MM-DD: <short title>

- Range: <from>..<head>  (<N> commits)
- Last audited commit: <head sha>
- Added: <tests, one line each, with file>
- Updated: <…>
- Removed: <…>
- Left for later: <what needs a test but was not written, and why>
```

Report the same in the reply, findings first (a bug a new test exposed). Commit on `dev` with the
tests (English, plain, no AI attribution).
