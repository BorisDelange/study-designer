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
published once, installed by everyone answering the call).

**One shape of row** (decided 2026-12-15, replacing the three kinds of 2026-12-12):

| Column | Example |
|---|---|
| Label | Research engineer, data storage, a software licence |
| Nature | *personnel* (a job's loaded cost: gross pay and employer's contributions together) or *other cost* |
| Amount | 5 668 € |
| Per | month (default), year, day, hour, a unit named (patient, TB), or once for the project |
| Source, note | the call's annex, the hospital's grid |

No index and no contribution rate (decided 2026-12-15): calls and hospitals give loaded monthly
costs (the DAtAE grid: a project manager 5 541 € a month), and a French civil servant's pay from
an index is rarely what a budget asks. Percentages are no rows: they are rules of a budget.

Each table records its **source** (document, address, date), its **validity** (from, to), the
employer or funder it is for, and whether amounts are with or without VAT.

## A protocol's budget

A **Budget field of the app** (decided 2026-12-15), configured in the template:

- **Sections** from the template (decided 2026-12-15): as many as wanted, each with sub-sections,
  nested freely (DAtAE: Titre I → permanent staff → coordination mission); each section has its
  total (its sub-sections' included), and the budget its whole total. A template starts with
  none; its sections are where a protocol starts, and the protocol adds, names, moves and deletes
  its own (decided 2026-12-16).
- **Lines**, each in a section, moved by a handle in their section's table:
  - a label, taken from a cost reference (its values copied, with the table's lineage and
    version: a table's update never changes a budget silently; *Update* shows what would change)
    or typed;
  - *personnel*: amount a month × months × share of time (or person-months typed);
  - *other cost*: amount × quantity, × duration for an amount per a period; *once*: counted once;
  - **organisations** (decided 2026-12-15): several, picked from the Organizations page (People
    and organisations); a line of several is split among them in equal shares, or in shares typed
    (60 % / 40 %), for the totals per organisation.
- **Totals**: per section and sub-section, the whole budget, per organisation.
- **Rules in percent** (built 2026-12-16): a name (management fees, overheads,
  yearly indexation), a rate (a default, a cap, editable by the protocol or not) and its base, the
  sections it applies to (all of them for a global percentage; DAtAE: Titre I only; Horizon
  Europe: all but subcontracting), or the total so far (the lines and the percentages above: a
  fee on the whole, decided 2026-12-16); its amount a line of the totals. A protocol adds
  percentages of its own after the template's.
- **Limits**, optional: a cap on the total, a share of a section (a warning, as the template's
  check).
- **Computed in cents** (integers), in pure functions with their tests: no float drift in totals.

## Exports

*Built 2026-12-21*: the documents (report, Word, Markdown, Excel's fields sheet, the HTML,
Word and Markdown exports of a template through `report.page.<id>`, `pages.<id>` and
`fields.<id>`) write the budget on its template page as tables (`budget-output.ts`): one per
section holding lines, named by its path, its total in bold; the totals; the split per
organisation. *Left*: placeholders per category, partner or line. A budget sheet usually has to be the funder's own Excel file: the
template plan's export formats gain **Excel (`.xlsx`)**, a workbook with placeholders filled
(ExcelJS is in the bundle). The current Excel export gains a Budget sheet.

## Order of work

1. **Cost references** (*built 2026-12-12; rows of one shape since 2026-12-15*: the page, sources, versions, files,
   import from a ZIP, Git or a catalog, the archive; a Linkr table of rows, each edited in a dialog.
   *Left*: a default table, decided later; see *Official
   sources for French grids* below): the model, the page (list, a table's page with its rows edited in a
   table, Overview, More: README, licence, export, versioning), import / export, the archive
   kind. M.
2. **The Budget field** (*built 2026-12-16*; *Update* to a cost table's newer version and caps per section *built 2026-12-21*; *left*: a cap on the total): sections, lines, organisations and their shares, computation (pure, tested), totals, copied values. A rule's amount is rounded once on its whole base, then shared among the organisations (2026-12-21); a rule whose sections are all deleted applies to nothing; an update counts the duration in the new period where that is exact. L.
3. **Template settings** (*built 2026-12-16*; caps per section 2026-12-21): sections, rules in percent, limits. M.
4. **Exports** (*built 2026-12-21*: report, Word, Markdown, the Excel fields sheet; *left*: a Budget sheet of its own, placeholders per category, the `.xlsx` export template). M.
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
  each budget is in one currency; no conversion. Since 2026-12-21 a line copies only from a table
  in its budget's currency (the others listed, disabled), keeps the table's currency and VAT in its
  source, an update from a table now in another currency is blocked, and the block warns when
  lines come from another currency or mix VAT-included and VAT-excluded costs.
- Indexation by year (a grid of 2026 used for a project running to 2029)?
- ~~Partners~~ Decided 2026-12-12: the protocol's partners, set in the protocol (not in the
  budget), each an organisation; the budget splits its lines among them. Organisations to come
  to the People page (Linkr's `Organization`), a person's affiliation pointing to one.
