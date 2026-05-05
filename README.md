# Study Designer

A free, open-source web tool to design clinical research protocols.
Built and maintained as part of the [Linkr](https://linkr.interhop.org) project by [InterHop](https://interhop.org).

## What it does

Study Designer guides clinical researchers through the structured design of an observational study protocol:

- General information, context, and objectives
- Population definition with composable inclusion / exclusion criteria (AND / OR / NOT)
- Concept sets management (OHDSI-compatible)
- Variable definitions with temporal anchors and time windows
- Statistical analysis plan (Table 1, regressions, survival, etc.)
- Sample size, missing data, regulatory information
- Schema mapping (OMOP CDM v5.3 / v5.4, MIMIC-III / IV presets)
- Auto-generated SQL preview from criteria + schema mapping
- Multi-format export (JSON, ZIP, Word, Excel, Markdown)

The application runs entirely in the browser — projects are stored in `localStorage`, no server, no tracking.

## Tech stack

- [Astro 5](https://astro.build/) (static site generation)
- [React 19](https://react.dev/) for the interactive app (`client:load`)
- [Tailwind CSS v4](https://tailwindcss.com/) via `@tailwindcss/vite`
- TypeScript, Radix UI, Recharts, Monaco editor
- Bilingual: French (default) and English

## Local development

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # build static site to dist/
npm run preview  # preview the production build
```

Node 20+ is required.

## Deployment

The site is deployed as a static bundle on GitLab Pages via `.gitlab-ci.yml`. The build artifact is the `dist/` directory served from `public/`.

Update `astro.config.mjs` (`site` field) with the final deployment URL when known.

## License

This software is distributed under the [CeCILL-B](https://cecill.info/licences/Licence_CeCILL-B_V1-en.txt) free software license — a permissive French license compatible with international standards (similar in spirit to BSD).
The full license text is available in the [`LICENSE`](./LICENSE) file.

## Maintainer

Maintained by [InterHop.org](https://interhop.org), a French non-profit association promoting open and ethical health data tools.
