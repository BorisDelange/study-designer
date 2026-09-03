# CLAUDE.md - Study Designer

This file provides guidance for Claude Code when working with the Study Designer codebase.

## Project Overview

Study Designer is a free, open-source web tool to design clinical research protocols. It runs entirely in the browser — projects are stored in `localStorage`, no server, no tracking.

It was extracted from the [Linkr website](https://linkr.interhop.org) (its source repo `linkr-website` lives in the same parent directory) to live as an independent project deployed on its own GitLab Pages instance.

**Maintainer**: InterHop.org (French non-profit association)
**License**: CeCILL v2.1 (French copyleft license, GPL-compatible)
**Languages**: French (default) and English

## Tech Stack

- **Framework**: Astro 5.17 (static site generation, only 2 pages: FR root + EN)
- **UI**: React 19 (the entire app is rendered via `client:load`)
- **Styling**: Tailwind CSS v4 via `@tailwindcss/vite`
- **Components**: shadcn/ui pattern (Radix UI + class-variance-authority)
- **i18n**: Custom flat-key system in `src/lib/i18n.ts`
- **Font**: Inter (via `@fontsource/inter`)
- **Code editor**: @monaco-editor/react (SQL preview)
- **Drag & drop**: @dnd-kit (core, sortable, modifiers, utilities)
- **Markdown**: react-markdown + remark-gfm + rehype-raw
- **Document export**: docx (Word), ExcelJS (Excel), JSZip (ZIP bundles)
- **Deployment**: GitLab Pages, Node 20

## Project Structure

```
src/
├── components/
│   ├── ui/
│   │   └── tabs.tsx                  # Shared shadcn Tabs (Radix-based)
│   └── study-designer/               # The whole application
│       ├── StudyDesignerApp.tsx      # Entry point with provider setup
│       ├── AppContent.tsx            # Main router logic
│       ├── ProjectDashboard.tsx      # Project listing/management
│       ├── ProjectSelector.tsx       # Project selection UI
│       ├── SectionRouter.tsx         # Dynamic section rendering
│       ├── StudyDesignerHeader.tsx   # Top bar
│       ├── StudyDesignerSidebar.tsx  # Desktop sidebar (collapsible)
│       ├── StudyDesignerMobileSidebar.tsx
│       ├── icons.ts                  # Lucide icon mappings
│       ├── context/                  # StudyDesignerContext (Redux-like reducer)
│       ├── sections/                 # 17 section components
│       ├── criteria/                 # Criteria tree (8 criterion forms)
│       ├── variables/                # Variable management
│       ├── analysis/                 # AnalysisDialog
│       ├── schema/                   # Schema mapping editor + presets
│       ├── sql/                      # SQL preview (Monaco)
│       ├── timeline/                 # Timeline visualization
│       └── ui/                       # ConfirmDialog, FormField, MarkdownEditor, UcumUnitPicker
├── lib/
│   ├── utils.ts                      # cn() helper
│   ├── i18n.ts                       # Flat-key labels (sd.* only) + helpers
│   └── study-designer/               # Core logic (13 .ts files)
│       ├── types.ts                  # Complete data model (~485 lines)
│       ├── defaults.ts               # Initial state and default protocol factory
│       ├── persistence.ts            # LocalStorage with version migration
│       ├── sections-config.ts        # 17 section definitions with icons
│       ├── sql-builder.ts            # Dynamic SQL generation from criteria
│       ├── concept-sets.ts           # Concept set utilities (OHDSI format)
│       ├── reference-utils.ts        # Citation / bibliography helpers
│       ├── example-study.ts          # Sample protocol for onboarding
│       ├── export-word.ts
│       ├── export-excel.ts
│       ├── export-markdown.ts
│       ├── export-template.ts        # Word template placeholder system
│       └── export-linkr.ts           # Linkr-v2 compatible ZIP export
├── layouts/
│   └── BaseLayout.astro              # HTML shell with theme bootstrap
├── pages/
│   ├── index.astro                   # FR entry point
│   └── en/
│       └── index.astro               # EN entry point
├── styles/
│   └── global.css                    # Tailwind imports, OKLCH variables, dark mode
└── env.d.ts
```

## Application Architecture

### State management

A single Redux-like context (`context/StudyDesignerContext.tsx`) using `useReducer`. The reducer dispatches typed actions to mutate the active `StudyProtocol`. All sections are controlled components that read state and dispatch actions.

### Persistence

`lib/study-designer/persistence.ts` writes the entire project array to `localStorage` under the key `linkr-study-designer`. A version migration system handles schema changes between releases. Multi-project: users can create, switch, import, and export several protocols.

### Routing

Hash-based (`#section-name`) via `SectionRouter.tsx` — no Astro routing involved beyond the two static entry pages. The whole UX is a single-page app.

### 17 Sections

Defined in `lib/study-designer/sections-config.ts`:

1. `general-info` — Title, acronym, authors (drag-and-drop reordering), study type
2. `context` — Background and rationale (Markdown editor)
3. `objectives` — Primary/secondary objectives (Markdown editor)
4. `schema` — Database schema mapping with OMOP / MIMIC presets
5. `concept-sets` — Reusable concept set definitions (OHDSI format)
6. `criteria` — Inclusion/exclusion criteria with tree logic (AND/OR/NOT)
7. `variables` — Variable management with temporal anchors and time windows
8. `analysis` — Statistical analysis plan
9. `timeline` — Study timeline visualization
10. `data-sources` — Data source configuration
11. `sql` — Auto-generated SQL from criteria + schema mapping (Monaco editor)
12. `regulatory` — Regulatory information
13. `sample-size` — Sample size calculations
14. `missing-data` — Missing data handling strategy
15. `references` — Bibliography management
16. `custom-sections` — User-defined additional sections
17. `export` — Multi-format export (JSON, ZIP, Word, Excel, Markdown)

### Criteria system

Tree structure with AND/OR/NOT groups (`criteria/CriteriaGroupNodeComponent.tsx`). 8 criterion types with dedicated forms in `criteria/criteria/`:

- `AgeCriteriaForm`, `SexCriteriaForm`, `DeathCriteriaForm`, `PeriodCriteriaForm`,
  `DurationCriteriaForm`, `CareSiteCriteriaForm`, `ConceptCriteriaForm`, `TextCriteriaForm`

### Variable management

Temporal anchors (index date, admission, custom) + time windows (hours/days/weeks/months) + 10 aggregate functions + concept set picker for OMOP-mapped variables.

### Export pipeline

`lib/study-designer/export-*.ts`:
- JSON — re-importable project file
- ZIP — bundle with all formats (also `export-linkr.ts` for Linkr-v2)
- Word — structured `.docx` document (with optional template placeholders)
- Excel — multi-sheet spreadsheet
- Markdown — plain text export

## i18n

Flat-key system. All keys are prefixed with `sd.` (a leftover convention from the linkr-website monorepo where keys lived in a shared bilingual table). Two locales:

- French is the default — served at `/`
- English is served at `/en/`

`getStudyDesignerLabels(locale)` returns the full flat label dictionary, which is passed as a prop to `<StudyDesignerApp>` and exposed through `StudyDesignerContext`. Components access labels via the `t(key)` helper.

When adding a new label, **always add it in both `fr` and `en` blocks of `src/lib/i18n.ts`**. There is currently a slight key drift between FR and EN (preexisting from before extraction) — when working in this area, prefer adding missing keys rather than introducing more drift.

## Development Workflow

### Local development

```bash
npm install
npm run dev       # Start dev server (http://localhost:4321)
npm run build     # Static build to dist/
npm run preview   # Preview the production build
```

Node 20+ is required.

### Design System

- **Color system**: OKLCH CSS variables in `src/styles/global.css`, dark mode via `.dark` class on `<html>`
- **Theme bootstrap**: An inline script in `BaseLayout.astro` reads `localStorage.theme` (or `prefers-color-scheme`) before paint to avoid the dark-mode flash
- **Radius**: `--radius: 0.625rem` base, with derived `--radius-sm/md/lg/xl/...`
- **Section accent**: violet (matches the Linkr brand color for the Study Designer)

### Component Patterns

- **Astro components** for the page shell only (`BaseLayout.astro`, page entries)
- **React components** for everything else — the whole app runs `client:load`
- **shadcn/ui pattern**: Radix primitives + `cva` for variants + `cn()` for class merging

## Deployment

- **Hosting**: GitLab Pages
- **CI/CD**: `.gitlab-ci.yml` — `npm ci && npm run build`, then `mv dist public` on the default branch
- **Site URL**: declared in `astro.config.mjs` as the `site` field — **must be updated** with the real GitLab Pages URL once the project is deployed

## Git Commit Guidelines

- **Language**: All commit messages in English
- **Format**: Simple, descriptive, professional
- **No emojis or special characters**
- **No AI attribution or signatures**

## License

Distributed under the [CeCILL v2.1](https://cecill.info/licences/Licence_CeCILL_V2.1-en.txt) free software license — a French copyleft license that:

- allows commercial and non-commercial use, modification, and redistribution
- requires preservation of authorship attribution
- propagates copyleft: derivative works must be redistributed under CeCILL v2.1 (or a later version), with their source code made available
- is explicitly compatible with the GNU GPL: CeCILL-licensed code can be combined into a GPL project, and the result distributed under the GPL

When adding new dependencies, permissive licenses (**MIT / Apache-2.0 / BSD / ISC**) remain the safest default since they can be combined with anything. GPL/LGPL dependencies are compatible with the project's copyleft, but AGPL is not — its network clause imposes obligations CeCILL does not carry.

## Special Considerations

### Healthcare Context

- Content relates to healthcare data science and medical research
- Maintain high standards for technical and medical accuracy
- Follow medical terminology standards (OMOP CDM, SNOMED, LOINC)

### No backend, no telemetry

The app is intentionally a static site. Anything user-related (project list, current project, theme preference) lives in `localStorage`. There is no analytics, no remote API call other than optional concept-set fetches the user explicitly triggers.

### Bundle size

The production bundle for `StudyDesignerApp` is large (~2.4 MB minified, ~700 KB gzipped) — Monaco editor and `docx` are the main contributors. This is acceptable for an interactive design tool but keep an eye on it when adding new dependencies.

---

**Project Status**: Active development
**Primary Maintainer**: InterHop.org team
