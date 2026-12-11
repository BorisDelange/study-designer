# Study Designer

[![Try it online](https://img.shields.io/badge/Try%20it%20online-Study%20Designer-2ea44f?style=for-the-badge)](https://study-designer-832415.frama.io/)

A free, open-source web tool to design clinical research protocols on health data warehouses.

## Why?

Designing research protocols on health data warehouses (HDWs) is still largely a manual, free-form exercise: protocols written in prose, variables tracked in spreadsheets, medical codes picked without shared governance. This heterogeneity limits reproducibility, hinders multicentric studies, and makes it harder to share code between teams.

Study Designer offers a graphical interface to author **formalized, machine-readable protocols aligned with OMOP-CDM** — to strengthen access to clinical data warehouses and standardize secondary research.

To dig deeper into HDWs and study design, see the [Understanding health data warehouses](https://linkr.interhop.org/resources/#theme/basics) resource series.

## Features

- General information, context, and objectives (Markdown editor)
- Population definition with composable inclusion / exclusion criteria (AND / OR / NOT)
- Concept sets management (OHDSI-compatible)
- Variable definitions with temporal anchors and time windows
- Statistical analysis plan (Table 1, regressions, survival, etc.)
- Sample size, missing data, regulatory information
- Data models: OMOP CDM v5.4 by default, others (OMOP CDM v5.3, MIMIC-III / IV…) installed from the Linkr catalog or imported from Linkr, where they are made and edited; shown read-only, as in Linkr
- Auto-generated SQL preview from criteria + schema mapping
- Multi-format export: JSON, ZIP, Word, Excel, Markdown
- Bilingual: French (default) and English

The application runs entirely in the browser — projects are stored in `localStorage`, with no server, no account, no tracking.

## Tech stack

- [Astro 5](https://astro.build/) (static site generation)
- [React 19](https://react.dev/) for the interactive app (`client:load`)
- [Tailwind CSS v4](https://tailwindcss.com/) via `@tailwindcss/vite`
- TypeScript, Radix UI, Monaco editor, dnd-kit
- Vitest and Playwright for tests
- Deployed on GitLab Pages

## Local development

```bash
npm install      # also installs the pre-push hook (typecheck + unit tests)
npm run dev      # http://localhost:4321
npm run build    # build static site to dist/
npm run preview  # preview the production build
npm test         # unit tests (Vitest)
npm run test:e2e # end-to-end journeys (Playwright; first run: npx playwright install chromium)
```

Node 20+ is required. Developer documentation (architecture, conventions, tests, roadmap) is in
[`docs/`](docs/README.md); `AGENTS.md` is the entry point for coding agents.

## Deployment

The site is deployed as a static bundle on GitLab Pages via `.gitlab-ci.yml`, which first runs the typecheck and unit tests.

## Author

Created by [Boris Delange](https://linkr.interhop.org/people/boris-delange/), Hospital-University Assistant Physician in medical informatics at Rennes University Hospital and the University of Rennes.

## License

This software is distributed under the [CeCILL](https://cecill.info/licences/Licence_CeCILL_V2.1-en.txt) v2.1 free software license — a French copyleft license, compatible with the GNU GPL.
The full license text is available in the [`LICENSE`](./LICENSE) file.

Contributions, feedback and bug reports are welcome.
