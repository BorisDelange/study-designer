# AGENTS.md

Study Designer is a free, open-source web tool to design clinical research protocols aligned
with OMOP-CDM. Astro 5 + React 19, a static site in French (`/`) and English (`/en/`). Today it
runs client-only (projects in `localStorage`); a server mode is planned. Maintained by
InterHop.org, licensed CeCILL v2.1.

- **Map of the docs** → `docs/README.md`
- **Code conventions (read before writing code)** → `docs/conventions.md`
- **UI: shared components and Linkr's rules (read before writing a screen)** → `docs/ui-patterns.md`
- **How the app works** (state, persistence, sections, SQL, exports, i18n) → `docs/architecture.md`
- **Tests** (unit, end-to-end, pre-push, CI) → `docs/testing.md`
- **Open work and plans** → start at `docs/planning/README.md`

## Commands

```bash
npm install          # also installs the pre-push hook
npm run dev          # http://localhost:4321
npm run build        # static site in dist/ (first installs the default template from its repository)
npm run content:fetch   # the default content (templates, cost tables, protocols), from the tag in default-content.config.json
npm run typecheck
npm test             # unit tests (Vitest)
npm run test:e2e     # user journeys in Chromium (Playwright), on the production build
```

Node 22+.

## Rules (apply to every task)

**Labels in both languages**: every user-facing string of the app goes through `t("sd.…")`. Add each
key to both the `fr` and `en` blocks of `src/lib/i18n.ts`; a unit test fails when they differ.

**Tests follow the code**: a change to pure logic in `src/lib/` (SQL builder, persistence and
migrations, exports, parsers) comes with its unit test in the same change; a change to a user
journey updates `e2e/`. Update a snapshot (`npx vitest run -u`) only when the change is intended,
and read its diff. Details → `docs/testing.md`.

**Typecheck and unit tests pass before a push**: the pre-push hook runs both, and CI runs them again.

**No backend, no telemetry**: the only network calls are the ones a user triggers (concept-set
catalogs, DOI lookup; list in `docs/architecture.md`). Do not add analytics or remote calls.

**Never change the version number unless asked**: `package.json` `version` is shown in the footer.
If a change seems to warrant a bump, say so.

**Dependencies**: prefer MIT / Apache-2.0 / BSD / ISC. GPL/LGPL are compatible with CeCILL v2.1;
AGPL is not. Mind the bundle size (Monaco and `docx` already weigh ~700 KB gzipped).

**Commits**: in English, plain and descriptive, no emojis, no AI attribution.

**Parallel work**: a task run beside another gets its own git worktree in `.worktrees/<name>`
(`git worktree add .worktrees/<name> -b <branch>`), ignored by git; remove it and its branch once
merged. Keep agent-specific folders (`.claude/`, `.opencode/`…) for each tool's own settings.

**Medical accuracy**: content touches clinical research. Follow OMOP CDM, SNOMED, LOINC and UCUM
conventions, and do not invent clinical facts.

## Related repos

- **`../linkr`**: Linkr, the data analysis platform Study Designer exports to (`export-linkr.ts`).
  The model for the planned dual mode, the docs layout and the test tiers.
- **`../linkr-website`**: the public site and **user documentation**
  ([linkr.interhop.org](https://linkr.interhop.org)); the navbar's *Documentation* link points to
  its Study Designer tutorials. A change to a documented workflow likely needs a doc update there.
