# People: the directory and a protocol's people (plan)

*Drafted 2026-12-12. Nothing built. Related: [protocol-templates-plan.md](protocol-templates-plan.md)
(the People block), [budget-plan.md](budget-plan.md) (cost profiles).*

## Why

The *Authors* page (`/authors`, `author-library.ts`) keeps the people the user adds to
protocols, typed once. But the people a protocol names are not all its authors: a call for
projects asks for a project lead, a methodology lead, a data manager, a steering committee; a
hospital's protocol lists the sponsor's contact, the DPO, the investigators of each site. The page
is a directory of **people**, and a protocol has several **lists of people**, each with its roles.

## Naming

Decided (2026-12-12): **Personnes** / **People** for the page and its sidebar entry (`/people`,
`/en/people`), *Annuaire des personnes* / *People directory* as its title. Inside a protocol, each list keeps its own name
(*Auteurs du protocole*, *Équipe projet*, *Comité de pilotage*), set by the template.

What stays: the `linkr-sd-authors` storage key and the archive's `authors` kind (internal names,
renamed only in labels, so no migration and older archives still import); `/authors` keeps a page
that sends to `/people`; the protocols' `createdBy` (who made the protocol) is unchanged.

## The directory entry

Today: first and last name, profession, institution, email, ORCID, lineage, authorship. Added:

- **Affiliations**, several, each one line of text as an article's author list gives it
  (department, institution, city, country), written in each language; lines added and removed
  (decided 2026-12-12: simpler than one field per part). The first is the main one.
- **Title** (Dr, Pr) and **phone**, both optional.
- **Cost profile** (budget plan): the grid and grade the person is paid on, the default for a
  budget line that names them.

- **Organisations** (built 2026-12-12): a tab of the page (*Personnes et organisations*), Linkr's
  `Organization` fields; a person is linked to organisations apart from the affiliations, which
  stay free text (decided 2026-12-12). A protocol's partners will name organisations.

A person's **role is never in the directory** (decided 2026-12-12): the entry holds who the person
is (identity, affiliations, contact); the role is set in each protocol, list by list.

Personal data: the directory stays in the browser, but a protocol's backup carries the people it
names. A protocol can be versioned to a public or a private repository, as the user chooses
(Linkr's Git and catalogs). **Exporting for versioning** (the entity folder, a push) offers
*Leave out contact details* (email, phone; names, affiliations and ORCID stay), decided
2026-12-12. The backup to a colleague stays whole. Templates never hold people.

## A protocol's people

A **People block** (a built-in block of the template plan), placed and configured by the
template, as many as it needs:

| Setting | Example |
|---|---|
| Its title (FR / EN) | *Équipe projet* / *Project team* |
| The roles offered (FR / EN, stable ids), or free text; a person's role is per list | principal investigator, project lead, methodology lead, data manager, statistician, DPO |
| Roles required, and how many | exactly one principal investigator |
| Minimum / maximum people | at least 2 |
| The person's details asked | ORCID required, email required |
| Fields per person, for this list | share of time on the project (%), role under the GDPR (controller, processor), site |

A person picked from the directory is linked as today (`libraryLineageId`, *Save to the
directory*). The default template has one block, *Authors*, with a free-text role: today's
`generalInfo.authors`, unchanged.

Exports: each block is written as a list (report, Word, Markdown), its placeholders a loop
(`[[#people.<blockId>]]…`).

## Order of work

1. **Rename** the page and its labels (FR / EN), `/people` with `/authors` sending there, docs.
   No data change. Built 2026-12-12.
2. **The entry** (built 2026-12-12): title, profession with *other* typed in each language,
   specialty in each language, several affiliations (one line each, in each language), email,
   phone, website, the international identifiers (ORCID, Scopus Author ID; the French ones, RPPS,
   IdHAL and IdRef, left out on 2026-12-12), notes; a wide dialog in tabs; the cards and exports.
   Texts in each language are edited in the page's language, as in Linkr. Left: the profile
   page's own fields (its profession has no *other* text, its affiliation is one line). M.
3. **People blocks** in templates (with step 2 of the template plan): several lists, roles from
   the template, required roles and counts checked, per-list fields. M. *Built 2026-12-12* as the template's
   *People* field type: several lists, roles offered by the template (else typed), the counts
   checked. *Left*: roles required (exactly one principal investigator), per-list fields,
   the protocol's authors list becoming one such block.
4. **Cost profiles** on entries, with the budget plan. S.

