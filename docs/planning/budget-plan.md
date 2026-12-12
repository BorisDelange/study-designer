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
published once, installed by everyone answering the call). A table has no kind (decided
2026-12-12): it holds rows of three kinds at once, each in a section, so that one table gathers what
one document gives.

| Kind of row | Rows | Columns |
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

1. **Cost references** (*built 2026-12-12*: the page, tables holding three kinds of rows, sources, versions, files,
   import from a ZIP, Git or a catalog, the archive; employer statuses on salary grids. *Left*:
   DRCI-style profiles, "a grade plus a bonus %", a default table, decided later; see *Official
   sources for French grids* below): the model, the page (list, a table's page with its rows edited in a
   table, Overview, More: README, licence, export, versioning), import / export, the archive
   kind. M.
2. **The Budget block**: lines, computation (pure, tested), totals, copied values. L.
3. **Template settings**: categories, grids and rates, limits. M.
4. **Exports**: report, Word, Markdown, the Excel export's sheet; the `.xlsx` export template. M.
5. **Catalogs**, with the template plan's step 8.

## Official sources for French grids (found 2026-12-12, nothing shipped)

For a later default table (`cost-references` group, repository to be named). Official texts and
employers' pages only; union compilations were rejected. Légifrance refused automated reads: the
consolidated versions are still to be checked there before any figure is shipped.

- **Index point**: décret n° 2023-519 du 28 juin 2023 (5 907,34 € a year for index 100 since
  1 July 2023; +5 points from 1 January 2024; its annexe IV is the official IB → IM table), still
  in force per service-public.gouv.fr (A15184) and the DGAFP's 2026 Q2 note.
- **Research engineers and technicians** (ITRF in universities and ITA in EPST share the grids):
  décret n° 2022-1751 (IR), décret n° 2024-526 (IE, from 1 January 2025), décrets n° 2012-1162 and
  2017-561 (ASI), décret n° 2008-836 art. 8-1 (technicians); reproduced by Inserm's HR
  ("Échelonnement… corps des IT", 2025) and Université de Lorraine's official recueil (2024).
- **Researchers**: Inserm's grid of chargés and directeurs de recherche (2024), CNRS's pay page;
  maîtres de conférences: the ministry's grid on galaxie.enseignementsup-recherche.gouv.fr (2024).
- **Hospital non-medical staff**: décret n° 2021-1262 (nurses), décret n° 2022-1207 (category B:
  AMA, hospital technicians), décrets n° 2024-53 and 2024-54 (hospital engineers); the names of the
  grades come from each corps' statut particulier, not yet read.
- **Medical staff**: arrêté du 29 juin 2023 amending the arrêté du 8 juillet 2022 (PH, assistants,
  interns), reproduced by the CNG's 2026 note.
- **Employer contributions 2026**: décret n° 2025-86 (CNRACL 37,65 % in 2026, rising 3 points a
  year to 2028), ircantec.retraites.fr (called rates from 1 January 2026), urssaf.fr's public
  sector rates page (to be read directly: not reachable automatically).
- **Contract research staff**: no national grid. Employers publish their own (Inserm's CDD scale
  from 1 June 2026, CNRS's indicative ranges); the convention unique (arrêté du 29 juillet 2024,
  annexe 2.1) holds the cost grid for industry-sponsored trials.

## Open questions

- ~~One currency or several?~~ Decided 2026-12-12: euro and US dollar for now. Each table and
  each budget is in one currency; no conversion.
- Indexation by year (a grid of 2026 used for a project running to 2029)?
- ~~Partners~~ Decided 2026-12-12: the protocol's partners, set in the protocol (not in the
  budget), each an organisation; the budget splits its lines among them. Organisations to come
  to the People page (Linkr's `Organization`), a person's affiliation pointing to one.
