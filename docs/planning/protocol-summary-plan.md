# A protocol's Summary page (plan)

*Drafted 2026-12-12, from the user's request: a Summary page as Linkr's projects have, with
README and licence. Step 1 built 2026-12-12 (see architecture.md, *Sections*). Related: [protocol-templates-plan.md](protocol-templates-plan.md)
(an open template has the same page).*

## What Linkr does

A Linkr project opens on **Résumé** / **Summary** (`features/projects/SummaryPage.tsx`, read for
its behaviour), first entry of the project's sidebar, with four tabs: **Vue d'ensemble** /
**Overview** (counts of the project's databases, cohorts, datasets, dashboards, reports; the
README's start; the open tasks; recent activity), **Readme** (Markdown with attachments),
**Licence**, **Tâches** / **Tasks**. Every versionable entity also carries a README and a
licence, which its export writes beside its `entity.json`.

## Here

A **Résumé** / **Summary** page, first entry of the protocol's sidebar, above the template's
groups and outside them: every protocol has it, whatever its template, as every protocol has
*Backup & export*. A protocol opens on it (decided 2026-12-12), as a Linkr project does. Its
tabs, in `?tab=`:

- **Overview**:
  - the protocol's card: acronym, title, status, version, badges, who created it and when;
  - its **template**: name and version, *Version x.y.z available* when the library holds a newer
    one, with *Update* (template plan, *A protocol's template on import*);
  - **counts**, each a link to its page: authors and people, concept sets, criteria, variables,
    analyses, phases, references, attachments, as the template has those pages;
  - **completion**, once templates have required fields and limits: per page, what is missing;
  - the README's start, the open tasks, the latest notes.
- **Readme**: Markdown, the protocol's editor with its attachments: what the protocol is for, how
  to read it, its history. Exported as `README.md` beside `protocol.json`.
- **Licence**: a licence picked from a list (Creative Commons for a protocol: CC BY 4.0, CC BY-SA,
  CC0…, as Linkr's licence picker), or *All rights reserved*, with its text. Written in the
  entity's `license` field and as `LICENSE` in its export; it matters once protocols are
  published in catalogs.
- **Tasks**: a to-do list, as Linkr's: a task has a title, a state (to do, done), an owner from
  the protocol's people, a due date, and may point to a page of the protocol ("write the sample
  size justification").
- **Notes**: dated notes in Markdown (a meeting, a reviewer's remark, a decision and why), newest
  first, each with its author (the profile) and optional link to a page.
- **Versioning**: the protocol's version and, once built, its published versions (planner,
  *Versions*); in server mode, Linkr's Git tab.

Tasks and notes are the protocol's working material (decided 2026-12-12): they are in its backup
and the archive, but **not** in the Linkr export, the reports or the export templates.

General information keeps the fields; the Summary shows them and links to them.

## Order of work

1. (Built) The page with Overview (card, counts, template), Readme and Licence; `readme` and
   `license` on the protocol (added fields, no migration); the licence in the report's identity
   and the Markdown export. The licences' texts are linked, not bundled (Linkr bundles them,
   236 KB). M.
2. Versioning tab, with the protocols' published versions. (Planner, *Versions*.)
3. (Built) Tasks and notes (`protocol.tasks`, `protocol.notes`, added fields), left out of the
   Linkr export and the documents. As Linkr's: a task is a text and a done flag; the notes are one
   Markdown text. An owner, a due date and a link to a page are left for later. The overview's
   counts and About block were dropped (2026-12-12): the README and the to-do list side by side,
   as Linkr's.
4. Completion, with step 7 of the template plan. S.
