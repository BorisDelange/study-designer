# Budgets and cost references (plan)

*Drafted 2026-12-12. Nothing built; later than the templates. Related:
[protocol-templates-plan.md](protocol-templates-plan.md) (the Budget block, export templates),
[people-directory-plan.md](people-directory-plan.md) (cost profiles).*

## Why

A call for projects asks for a budget, in its own headings and often from its own reference
costs (a grid of "standard HR profiles" with their loaded monthly cost, a cap on overheads). Each
hospital has its own grids (a research engineer's cost by grade, a platform's monthly rate).
The DAtAE project manager (`../project-manager`, one HTML page) does this for one call: personnel
and operating costs, totals per site, management fees, its Excel annex filled from a template.
Study Designer would do it for any call or hospital, through templates and shared grids.

Study Designer ships **no figures**: grids come from the documents a user or a funder provides
(the call's own grid, the hospital's), each citing its source. An example grid, if any, is marked
fictitious.

## Cost references: a page of their own

A sidebar page, **Coûts de référence** / **Cost references** (name decided 2026-12-12), listing reference
tables. Each table is an entity like a data model or a template: lineage, version, licence,
author, organisation, README, export as a folder, the archive, Linkr's catalogs (a funder's grid
published once, installed by everyone answering the call). Three kinds:

| Kind | Rows | Columns |
|---|---|---|
| **Salary grid** | a profile (research engineer, data manager, clinical research associate, statistician, physician…) and its grades or steps | loaded monthly cost (or gross and an employer rate), currency, year |
| **Unit costs** | an item (a platform per month, storage per TB and month, a licence per year, an article's fee, a trip) | unit, cost per unit, category |
| **Rates** | a rule (management fees, overheads, yearly indexation) | percentage, what it applies to |

Each table records its **source** (document, address, date), its **validity** (from, to), the
employer or funder it is for, and whether amounts are with or without VAT.

## A protocol's budget

A **Budget block** (a built-in block of the template plan):

- **Lines**, each in a category and for a partner (site):
  - *personnel*: a person (optional, from the protocol's people), a profile and grade from a grid
    (or a monthly cost typed), share of time, months, start → cost;
  - *other costs*: an item from a unit-cost table (or typed), quantity → cost.
- **Totals** per category, per partner, per year; **fees** applied as the rates say; requested
  funding apart from the partners' own contribution.
- **Values are copied** from the grid when a line takes them (with the grid's lineage and version),
  so a grid's update never changes a submitted budget silently; *Update to version x.y.z* shows
  what would change and asks.
- **Computed in cents** (integers), in pure functions with their tests: no float drift in totals.

The template sets the **categories** and their order (the funder's headings: personnel,
operating, equipment, subcontracting…), the grids offered, the rates applied, and the limits
checked (a cap on the total, on a category's share).

## Exports

The report and Word / Markdown templates get the budget's tables and totals (placeholders per
category, partner, line). A budget sheet usually has to be the funder's own Excel file: the
template plan's export formats gain **Excel (`.xlsx`)**, a workbook with placeholders filled
(ExcelJS is in the bundle). The current Excel export gains a Budget sheet.

## Order of work

1. **Cost references** (*built 2026-12-12*: the page, the three kinds, sources, versions, files,
   import from a ZIP, Git or a catalog, the archive; employer statuses on salary grids. *Left*:
   DRCI-style profiles, "a grade plus a bonus %", a figure-checked default table, decided later;
   official sources found for French grids are listed in the session notes, not shipped): the model, the page (list, a table's page with its rows edited in a
   table, Overview, More: README, licence, export, versioning), import / export, the archive
   kind. M.
2. **The Budget block**: lines, computation (pure, tested), totals, copied values. L.
3. **Template settings**: categories, grids and rates, limits. M.
4. **Exports**: report, Word, Markdown, the Excel export's sheet; the `.xlsx` export template. M.
5. **Catalogs**, with the template plan's step 8.

## Open questions

- ~~One currency or several?~~ Decided 2026-12-12: euro and US dollar for now. Each table and
  each budget is in one currency; no conversion.
- Indexation by year (a grid of 2026 used for a project running to 2029)?
- ~~Partners~~ Decided 2026-12-12: the protocol's partners, set in the protocol (not in the
  budget), each an organisation; the budget splits its lines among them. Organisations to come
  to the People page (Linkr's `Organization`), a person's affiliation pointing to one.
