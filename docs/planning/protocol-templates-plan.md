# Protocol templates (plan)

*Drafted 2026-12-11, revised 2026-12-12 with the user's direction: the Templates page holds
protocol templates only; export templates (Word, HTML, PDF, Markdown) belong to a protocol
template; templates are versioned like protocols and shared through Linkr's catalogs. Step 1 is
built. Related: [people-directory-plan.md](people-directory-plan.md),
[budget-plan.md](budget-plan.md).*

## Goal

Before templates, every protocol had the same structure: five groups (Study, Population and
data, Analysis, Conduct, Outputs), their pages in a fixed list, and each page's fields in its
component. A **protocol template** makes that structure a choice, and carries how the protocol
is printed:

- **its structure**: groups (the sidebar's stages), pages in each group, and what each page
  holds (tabs, fields, built-in blocks), with names, help and colours in French and English;
- **its exports**: the documents the protocol is written out as (Word, HTML, PDF, Markdown), each
  a template of its own format.

The current structure becomes the **default template**, built into the app, read-only, which can
be duplicated to start a new one.

What it is for:

- **Calls for projects** (national and European calls, foundations): fixed headings, character or
  word limits, required items, the call's own forms to submit (a Word annex, a budget sheet).
- **Each hospital's house format**: a clinical research department (a CHU's DRCI, a CDC) keeps its
  headings, help texts, required items and its document layout.

## Vocabulary

| UI (fr / en) | Here | Today's code |
|---|---|---|
| Groupe / Group | a stage in the sidebar, with a colour | `TemplateGroup` |
| Page / Page | an entry of the sidebar, one URL | `TemplateSection` (`SectionId` for a built-in one) |
| Onglet / Tab | a part of a page, in `?tab=` | each section's own tabs |
| Bloc / Block | what a page or a tab holds: a field, or a built-in block | (step 2) |

The user's "sections and sub-sections" are the groups and pages. The French UI keeps
"template" (*Templates de protocole*), since "modèle" names the data models.

## Two kinds of content

1. **Built-in blocks**, with behaviour behind them: criteria (the tree becomes SQL), variables and
   anchors, concept sets, data collection, the sample size calculator, analyses, timeline (the
   Gantt chart), references (DOI lookup, styles), attachments, people (see the people plan), the
   budget (see the budget plan), the data model and scripts. The SQL builder, the Linkr export and
   the reports read their typed data. A template places, renames, annotates and requires one; it
   does not redefine its inside, though a block may expose a few options (the criteria's SQL on or
   off, which tabs of the variables page show).
2. **Fields**, from a catalogue of types:

   | Type | Options |
   |---|---|
   | Short text | placeholder, max characters |
   | Long text (Markdown) | max characters or words, the toolbar's references and attachments |
   | Number | unit (UCUM), min, max, decimals |
   | Date, date range | |
   | Single choice, multiple choice | options (FR / EN labels, stable ids), as chips or a list |
   | Yes / no | |
   | List | one line per item (objectives, keywords) |
   | Table | columns, each of a simple type; min / max rows |
   | People | roles offered (people plan) |
   | Expected file | accepted types, how many (an attachment slot: "CV of the principal investigator") |

   Every field has a label, an info bubble and a placeholder in French and English, required or
   not, and a width (full or half) so two short fields share a line. Values are stored
   generically: `protocol.fields[fieldId]`.

Today's text pages (Context, Objectives, Data sources text, Missing data, Regulatory, Sample size
text) are already one or two Markdown fields. In the default template they are fields that map
onto the existing typed properties (`target: "context.content"`), so exports, SQL and older
backups keep working without moving their data. The *Custom sections* (Advanced mode) become
fields of the protocol itself, outside its template.

## Model

```ts
interface ProtocolTemplate {
  // Linkr's identity and publishing fields (entity.json), as data models
  id: string; entityId: string; lineageId: string; parentLineageId?: string;
  version: string; license?: string; createdBy?: string; createdByDetails?: AuthorDetails; organization?: string;
  name: LocalizedText; description: LocalizedText; readme?: LocalizedText;
  options: { modes: boolean };            // the Simple / Advanced switch, off by default in a new template
  groups: TemplateGroup[];
  pages: TemplatePage[];                   // `sections` in step 1
  exports: ExportTemplate[];
}
interface TemplatePage {
  id: string; group: string; label: LocalizedText; help?: LocalizedText;
  icon: string;                            // from a curated set of Lucide icons
  advanced?: boolean; required?: boolean;
  builtin?: SectionId;                     // a whole built-in page (criteria, variables…)
  tabs?: { id: string; label: LocalizedText; icon?: string; blocks: TemplateBlock[] }[];
  blocks?: TemplateBlock[];                // a page without tabs
}
type TemplateBlock =
  | { kind: "field"; field: TemplateField }
  | { kind: "builtin"; block: BuiltinBlockId; options?: Record<string, unknown> };
```

**Always there**: the *Backup & export* page (last, cannot be removed: it is where the protocol
leaves the browser), and the protocol's identity (acronym and title, which name it on its card
and in its file names) somewhere in the template, General information by default. The editor
refuses to save a template without them.

**Simple / Advanced** is a template option. Off, the sidebar has no switch and every page shows;
on, a page marked advanced shows only in Advanced mode, as today.

A protocol keeps a **copy of its template** (`protocol.template`, with its lineage and version),
not a reference: its backup stays complete on another computer or in a catalog, and a change to
the template does not move a protocol under its author. *Update to version x.y.z* is on request,
as a protocol's data model is today: fields are matched by id, and the values of fields that are
gone stay in a *Not in the template* block, never dropped.

## Export templates

A template carries the documents its protocols are written out as, each one an `ExportTemplate`:
`{ id, format: "docx" | "html" | "pdf" | "md", name, description, file or source, default? }`. The
*Backup & export* page lists the protocol template's exports beside the backup.

- **Word**: a `.docx` with placeholders, as today (`docxtemplater`, `TEMPLATE_PLACEHOLDERS`).
- **HTML and PDF**: an HTML body and a stylesheet with the same placeholders, placed in the
  report's frame (its A4 pagination script, header, table of contents). The PDF is that HTML
  printed, as today. The built-in report becomes the default template's HTML / PDF export.
- **Markdown**: a Markdown text with placeholders; a ZIP with `attachments/` when needed.
- **Excel**, later: a funder's budget workbook with placeholders filled (budget plan).
- **Placeholders**: one language for the four formats, docxtemplater's (`[[tag]]`, loops
  `[[#items]]…[[/items]]`, conditions), with tags for every field (`[[fields.<id>]]`), every page
  (`[[pages.<id>]]`, its content written out in the format) and the built-in blocks. A text
  format gets a small renderer of that subset, unit tested against docxtemplater's results.
- **Safety**: an HTML template may come from a catalog, and the report opens in a frame of the
  app's own origin, so it could read the browser's storage. HTML templates are sanitized when
  imported and when rendered: no `<script>`, no event attributes, no `javascript:` or remote
  addresses, CSS without `url()` to another site. Only the report's own script runs.

**The Word templates of today** move into templates. Proposed: on the first visit after the
change, if the library holds Word templates, a copy of the default template is made,
*Default template (my exports)*, holding them; the library's page goes away. To decide.

## The Templates page

Protocol templates only, built as Linkr's entity pages (the Schemas page):

- **The list**: cards (name, description, version, author, date, how many protocols use it, its
  formats), *New* (from the default or a copy), *Import*, a *Catalog* tab (below). The default
  template is the first card, marked *Built-in*, read-only.
- **A template's page**, its tabs in the URL (`useUrlTab`):
  - **Overview**: identity, version, licence, the protocols that use it, its README.
  - **Structure**: the editor (below).
  - **Exports**: its export templates: add (a file, or from the starters), replace, download,
    the placeholders a file uses and the ones it does not know (`PlaceholderReport`, as today).
  - **More ▾** (`EntitySecondaryTabsTrigger`, Linkr's): README, Licence, Export (downloads the
    template's ZIP), Versioning.
- **Versioning**, as for protocols: the semver field with its bump buttons (`VersionField`), and,
  once the protocols' published versions exist (planner, *Versions*), the same *Publish version*
  and history for templates. In server mode, Linkr's Git tab (`GitRepositoryTab`).

## The template editor (Structure tab)

A graphical editor over one JSON document, so that what the screen does, an MCP tool can do
later (see *MCP*).

- **Left, the outline**: groups (a dot in their colour), their pages (icon and name), a page's
  tabs, then its blocks, as a tree. Drag and drop to reorder or move (dnd-kit, as the anchors);
  *+ Group*, *+ Page* (a new page, or a built-in page not yet used), *+ Tab*, *+ Block*. A page
  that lacks a translation, or a required setting, shows a dot, as the language switch does.
- **Middle, the page as the protocol will show it**: a live preview, in read or edit mode and in
  either language, using the same components as the protocol. A click on a block selects it.
- **Right, the selected item's settings**: for a group, its name (FR / EN switch) and colour
  (`ColorButton`, the group hues); for a page, its name, icon (a picker of curated Lucide icons),
  help, advanced, required; for a field, its type, label, info bubble, placeholder, required,
  limits, options, width; for a built-in block, its options.
- **A check before saving**: identity fields placed, *Backup & export* present, ids unique, every
  label written in both languages or flagged, choice options with ids; listed in a panel, each a
  link to the item.
- **Edit as JSON** (advanced): the document in Monaco, already in the bundle, checked by the same
  parser on save.

## Versioning, export and catalogs

- **File format**: Linkr's entity tree, so that Linkr's catalogs can index it: a folder with
  `entity.json` (`type: "protocol-template"`, `entityId`, `name`, `description`, `lineageId`,
  `version`, `license`, `createdBy`, `organization`, `appVersion`, `minAppVersion`), the structure
  in `template.json`, the export files in `exports/`, `README.md`. Protocols move to the same
  shape (`type: "study-protocol"`, the protocol in `protocol.json`, `attachments/`); readers keep
  reading today's backups. The two types are added to Linkr's `linkr-format` package and its
  catalog entry types, a change on Linkr's side to plan with it.
- **Catalogs**: Linkr's are git repositories (the community catalog, plus the ones a user adds,
  an organisation's, possibly private). Study Designer would read the same list: a *Catalog* tab
  on the Templates page and on the dashboard, listing templates and protocols, installed through
  the import's conflict queue (lineage, Replace / Keep both). Reading a catalog is a call the user
  makes, as the Linkr data model catalog today. **Publishing** (push) needs a git token: server
  mode only; client-only, *Export* gives the folder to commit by hand.
- **The archive of everything** gets a *Templates* kind.

## MCP

Study Designer has no server, so an MCP comes with server mode or through Linkr. The editor is
designed for it now: every edit is an operation on the template document (add a page, set a
label, move a block…), pure functions in `lib/` with their tests, which the screen calls and an
MCP tool would call the same way, checked by the same parser.

## Order of work

Each step leaves the app working, and the default template keeps today's screens.

1. **The structure as data** (built 2026-12-11): `ProtocolTemplate` (`protocol-template.ts`), the
   default template written as one (`DEFAULT_TEMPLATE`), the sidebar, header, routes and report
   colours built from it, a protocol's own template checked on load. Built-in pages only.
2. **Fields and blocks**: the model above (pages with tabs and blocks), the field types with
   their editors and read views, `protocol.fields`, their report / Word / Markdown output; today's
   text pages as mapped fields; custom sections moved to fields (migration step). L.
3. **The Templates page**: the list, a template's page with Overview, Exports (Word only at
   first, the current library moved in), More (README, licence, export, versioning); import /
   export as an entity folder; the archive kind. M.
4. **The editor** (Structure tab), its operations in `lib/`, the check, Edit as JSON. L.
5. **Choosing and changing**: a new protocol picks its template; a protocol's menu changes it or
   updates it, with the field matching. M.
6. **Export templates in HTML, PDF and Markdown**: the placeholder renderer, sanitizing, the
   default template's built-in exports. L.
7. **Calls for projects**: limits and counters, required fields, completion per page; a first
   real template, built from a call's official form supplied by the user (no headings invented). M.
8. **Catalogs**: entity format aligned with Linkr, reading Linkr's catalogs, installing. Then, with
   server mode, publishing and Git. L.

## Decided

- 2026-12-11: a template may leave out the pages the SQL needs (criteria, variables); the Scripts
  page and the Linkr export then say what is missing.
- 2026-12-12: the Templates page lists protocol templates only; export templates belong to a
  protocol template, in four formats (Word, HTML, PDF, Markdown); templates are versioned like
  protocols and shared through Linkr's catalogs; *Backup & export* is always there; Simple /
  Advanced is a template option.

## Open questions

- A copy of the template in each protocol (proposed), or a reference to the library's?
- Today's Word templates: moved into a copy of the default template (proposed)?
- Can a protocol use an export of another template than its own (a hospital's Word layout for a
  call's structure)? Proposed: no at first; copy the export into the template.
- Which calls first? Their official forms are needed.
