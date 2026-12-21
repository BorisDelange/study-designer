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

The current structure becomes the **default template**, built into the app, editable (with *Reset*), which can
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
   not, and a width (a quarter, a third, a half or the whole line) so short fields share a line. Values are stored
   generically: `protocol.fields[fieldId]`.

Today's text pages (Context, Objectives, Data sources text, Missing data, Regulatory, Sample size
text) are already one or two Markdown fields. In the default template they are fields that map
onto the existing typed properties (`target: "context.content"`), so exports, SQL and older
backups keep working without moving their data. The *Custom sections* (Advanced mode) were
removed instead (2026-12-12): adding a page is the template's job; a protocol's custom sections
moved to its README.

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

A protocol keeps a **copy of its template** (`protocol.template`) **with the template's
identity**: its `lineageId` (the id shared by every copy and version of the template, Linkr's
term) and its `version`. The copy keeps its backup complete on another computer or in a catalog,
and a change to the template never moves a protocol under its author; the lineage ties it back to
the library's template. *Update to version x.y.z* is on request, as a protocol's data model is
today: fields are matched by id, and the values of fields that are gone stay in a *Not in the
template* block, never dropped.

## A protocol's template on import

Importing a protocol (a backup, the archive, a catalog) compares its template's copy with the
library's template of the same lineage. A version number alone does not prove the content: each
side also has a content fingerprint (a hash of the structure and exports, written into the copy).

| The library holds | What happens |
|---|---|
| No template of that lineage | The protocol's copy is **added to the library**, said so in the import's summary, so that new protocols can use it. |
| The same version, same content | Nothing. |
| A **newer** version | The protocol keeps its copy: what was written against version 1.0 stays as written. Its Summary and its header say *Version 1.2 of the template is available*; *Update* shows what would change (pages added, removed or renamed; values that would go to *Not in the template*) before doing it. |
| An **older** version | The import asks, in its conflict queue: **Update my template** to the protocol's version (the other protocols keep their own copies, and are then offered the update), **Keep mine**, or **Keep both** (the copy enters the library under a new lineage, recording the one it came from). |
| The same version with **another content** (edited without a version bump) | Asked as an older version is, so that two different templates never share a version. |

To make the last case rare, a template is edited as a **draft**: the library's template keeps its
published version until *Publish version x.y.z* (the bump buttons of `VersionField`), as the
protocols' published versions (planner, *Versions*). Protocols only ever take published versions.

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
  app's own origin, so it could read the browser's storage. HTML templates are stored as written
  and sanitized when rendered (an allow-list, DOMPurify): no `<script>`, no event attributes, no
  `javascript:` or remote addresses, CSS without `url()` to another site; a Content-Security-Policy
  runs only the report's own script, and the PDF prints from a sandboxed frame.

**The Word templates of today** move into templates (decided 2026-12-12): on the first visit
after the change, if the library holds Word templates, a copy of the default template is made,
*Default template (my exports)* / *Template par défaut (mes exports)*, holding them, and the
Word template library's page goes away. The protocols that used the default template are offered
that copy (their structure is the same).

## The Templates page

Protocol templates only.

- **The list** (the site's sidebar, as the protocols' dashboard): cards (name, description,
  version, author, date, how many protocols use it, its formats), *New* (from the default or a
  copy), *Import* (a ZIP, a git repository or a catalog, in one dialog). The default template is
  the first card, marked *Built-in*, editable and reset.
- **An open template is laid out as an open protocol** (decided 2026-12-12): the sidebar becomes
  the template's own, the one its protocols will have, and is edited in place. From top to bottom:
  *← Templates*, the template's name (a chip with its menu: edit, duplicate, export, delete),
  *Summary*, then its groups and pages, and *Backup & export*, locked at the end.
  - **Summary**, Linkr's entity tabs: **Overview** (identity, version, licence, the protocols that
    use it, the README's start), **README**, **Licence**, **Exports**, **Versioning** (the draft,
    *Publish version*, the published versions; Linkr's Git tab in server mode).
  - **Exports**: its export templates: add (a file, or from the starters), replace, download, the
    placeholders a file uses and the ones it does not know (`PlaceholderReport`, as today).

## The template editor

A graphical editor over one JSON document, so that what the screen does, an MCP tool can do
later (see *MCP*). It is the protocol's own screen in **design mode** (what the read / edit
switch is to a protocol, *Design* is to a template): what is edited is what the protocol will
look like.

- **The sidebar is the outline**: groups (a dot in their colour) and their pages (icon and name),
  as a protocol shows them. In design mode, drag and drop moves a page within or between groups
  and reorders groups (dnd-kit, as the anchors); *+ Page* under each group, *+ Group* at the end
  (a new page, or a built-in page not yet used). A page that lacks a translation or a required
  setting shows a dot. With the Simple / Advanced option on, the switch shows, and advanced pages
  are marked.
- **The main area is the selected page**, drawn with the protocol's components, its tabs and
  blocks selectable: *+* between two blocks adds one (a field type, or a built-in block), a
  block's handle moves it, *+ Tab* adds a tab. A preview switch shows it in read or edit mode, in
  either language.
- **A settings panel at the right**, for what is selected: a group's name (FR / EN switch) and
  colour (`ColorButton`, the group hues); a page's name, icon (a picker of curated Lucide icons),
  help, advanced, required; a field's type, label, info bubble, placeholder, required, limits,
  options, width; a built-in block's options.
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
   *Built 2026-12-12*: a template's own pages (`kind: "fields"`), in tabs or not, with every field
   type of the table above but *People* and *Expected file*; values in `protocol.fields`; editors
   and read views; the report, Word and Markdown output, each page after the built-in section
   before it. Then the *Expected file* type (files join the protocol's attachments), the Excel
   sheet of the template's fields, `[[fields.<id>]]` and `[[pages.<id>]]` placeholders, and the
   *People* type (people typed or from the directory, a role the template offers or typed, a
   minimum and maximum). Then (2026-12-12, decided with the user: every page editable) **every
   page made of fields and blocks**: the app's pages became pages of fields in the default
   template (`default-template/template.json`), their texts fields tied to the protocol's data,
   their tools blocks (`template-builtins.ts`); General information split into blocks; the
   default template editable, with *Reset*. Custom sections removed (2026-12-12), their text
   moved to the protocol's README. *Left*: the default
   template installed from its repository (`research-study`) rather than shipped in the app, as
   Linkr installs its default content.
3. **The Templates page**: the list, a template's page with Overview, Exports (Word only at
   first, the current library moved in), More (README, licence, export, versioning); import /
   export as an entity folder; the archive kind. M. *Built 2026-12-12* (architecture.md,
   *Protocol templates*): drafts and published versions, the Word library moved into *Default
   template (my exports)*, the archive at version 3.
4. **The editor** (Structure tab), its operations in `lib/`, the check, Edit as JSON. L. *Built
   2026-12-12*: design mode on the template's own sidebar and pages (`template-edit.ts`). *Left*:
   dragging a page to another group (done from its settings), a preview switch of language.
5. **Choosing and changing**: a new protocol picks its template; a protocol's menu changes it or
   updates it, with the field matching. M. *Built 2026-12-12*: from the Summary; values of fields
   gone shown apart; an imported protocol's unknown template adopted. *Left*: the import table's
   other rows (older version here, same version with another content), which wait for the rules
   to be confirmed (open question).
6. **Export templates in HTML, PDF and Markdown**: the placeholder renderer, sanitizing, the
   default template's built-in exports. L. *Built 2026-12-12*: `export-render.ts`; the built-in
   report stays its own renderer (an HTML template is a standalone page printed as PDF, not placed
   in the report's frame). *Changed 2026-12-21*: nothing is the app's own any more. The default
   template's exports are its repository's (v1.1.0: a paginated report, a Word file in
   `exports/`, a Markdown text); the report's pagination is an option of any HTML export
   (`paginate`), titles are placeholders written in the app's language, `report.other_pages`
   writes the pages added since.
7. **Calls for projects**: limits and counters, required fields, completion per page; a first
   real template, built from a call's official form supplied by the user (no headings invented). M. *Built
   2026-12-12*: required fields, character and word limits, number bounds, table rows, checked per
   page (`fieldsCompletion`, `templateCompletion`): a line atop the page, a dot in the sidebar, a
   *To complete* card on the Summary. *Left*: the first real template, which needs a call's
   official form.
8. **Catalogs**: entity format aligned with Linkr, reading Linkr's catalogs, installing. Then, with
   server mode, publishing and Git. L. *Built 2026-12-12*: the entity folder (`entity.json`,
   `template.json`, `README.md`, `exports/`), the Catalog tab reading any Linkr catalog's
   `protocol-template` entries and installing them. *Built 2026-12-12, second pass*: Linkr's
   layout, a Catalog page (templates and data models, the catalogs of this browser, added and
   removed, public ones) and an import dialog (ZIP, Git, catalog) on the protocols', templates' and
   data models' pages; Git and installs read a public repository's archive from GitLab's API, so
   they work client-only (Linkr needs its server for both). *Left*: the type on Linkr's side
   (`linkr-format`, catalog entry types; protocols as `study-protocol`), publishing with server mode.

## Decided

- 2026-12-11: a template may leave out the pages the SQL needs (criteria, variables); the Scripts
  page and the Linkr export then say what is missing.
- 2026-12-12: the Templates page lists protocol templates only; export templates belong to a
  protocol template, in four formats (Word, HTML, PDF, Markdown); templates are versioned like
  protocols and shared through Linkr's catalogs; *Backup & export* is always there; Simple /
  Advanced is a template option.
- 2026-12-12: a protocol keeps a copy of its template with the template's lineage and version;
  importing a protocol whose template the library lacks adds that template (see *A protocol's
  template on import*). Today's Word templates move into a copy of the default template. An open
  template is laid out as an open protocol, its sidebar edited in place.

## Open questions

- Can a protocol use an export of another template than its own (a hospital's Word layout for a
  call's structure)? Proposed: no at first; copy the export into the template.
- The rules of *A protocol's template on import* (proposed, to confirm).
- Which calls first? Their official forms are needed.
