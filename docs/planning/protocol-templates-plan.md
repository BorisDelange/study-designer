# Protocol templates (proposal)

*Drafted 2026-12-11. Step 1 is built (see *Order of work*); the open questions left are in the
planner's Decide list.*

## Goal

Before templates, every protocol had the same structure: five groups (Study, Population and
data, Analysis, Conduct, Outputs), their sections in a fixed list, and each section's fields in
its component. A **protocol template** would make that structure a choice: which sections, in which
groups and order, under which names, holding which fields. The current structure becomes the
*default* template.

What it is for:

- **Calls for projects** (national and European calls, foundations) ask for fixed headings, often
  with a character or word limit and required fields. A template per call lets the protocol be
  written in the call's own form and exported as the call expects.
- **Each hospital's house format**: a clinical research department (a CHU's DRCI, a CDC) keeps its
  own headings, help texts and required items.

The current Word templates (`[[placeholders]]` in a `.docx`) only change how a protocol is
**printed**; a protocol template changes what is **written**. Both are needed, and they combine:
a call's protocol template, printed through the call's Word template.

## Two kinds of sections

The sections are not all alike, and the design follows from that.

1. **Built-in sections**, with behaviour behind them: criteria (the tree becomes SQL), variables and
   anchors, concept sets, data collection, sample size (the calculator), analyses, timeline (the
   Gantt chart), references (DOI lookup, styles), the data model and scripts. The SQL builder, the
   Linkr export and the report read their typed data. A template can **include or leave out,
   rename, regroup, reorder and annotate** one (help text, required), not redefine its inside.
2. **Form sections**, made of fields from a catalogue: short text, long text (Markdown, with an
   optional character or word limit), number, date, single or multiple choice, yes / no, a list of
   items, a table with set columns, people (from the author directory), an expected file (an
   attachment slot: "CV of the principal investigator", "letter of support"). Their values are
   stored generically, `protocol.fields[fieldId]`.

Today's text sections (Context, Objectives, the data sources text, Missing data, Regulatory, the
sample size text) are already "one or two Markdown fields": in the default template they are form
sections whose fields map onto the existing typed properties (`context.content`…), so the exports
and older backups keep working without a migration of their data. The *Custom sections* (Advanced
mode) become form sections of the protocol itself, outside its template.

## Model (sketch)

```ts
interface ProtocolTemplate {
  id: string; lineageId: string; version: string;           // as data models: Linkr's identity
  name: LocalizedText; description: LocalizedText;          // FR / EN
  groups: { id: string; label: LocalizedText; color: string }[];
  sections: TemplateSection[];                              // in order, each in a group
}
type TemplateSection =
  | { id: string; group: string; kind: "builtin"; builtin: SectionId; label?: LocalizedText; help?: LocalizedText; required?: boolean }
  | { id: string; group: string; kind: "form"; label: LocalizedText; help?: LocalizedText; icon: string; fields: TemplateField[] };
interface TemplateField {
  id: string; type: FieldType; label: LocalizedText; help?: LocalizedText;
  required?: boolean; maxChars?: number; maxWords?: number; options?: { id: string; label: LocalizedText }[];
  columns?: …;                                               // for a table
  target?: string;                                           // default template: the typed property it maps to
}
```

A protocol keeps a **copy of its template** (`protocol.template`, with its lineage and version),
not a reference: its backup stays complete on another computer, and a later change to the
template does not move an existing protocol under its author. *Update to the template's latest
version* is on request, as a protocol's data model is today. When a protocol changes template or
version, fields are matched by id; the values of fields that are gone are kept and shown in a
*Not in the template* block, never dropped.

## What follows the template

- **Sidebar and URLs**: built from the protocol's template (done in step 1).
- **Report, Word and Markdown exports**: the template's order, names and groups. Form fields have
  Word placeholders (`[[field.<id>]]`, and the section as a whole).
- **Completion**: a counter under a limited field (`1 840 / 2 000 characters`), required fields
  marked, a completion figure per section and for the protocol, useful before a call's deadline.
- **SQL, scripts, the Linkr export**: read the built-in sections. A template without criteria or
  variables (a call that asks for no data extraction) leaves them out, and those pages say why.

## The Templates page

One page, two kinds, on the Vocabularies page's model (a home with one card per kind, each its
own sub-page, `?section=`): **Protocol templates** and **Report templates** (today's Word
templates). The sidebar keeps one *Templates* entry. The French labels keep "template"
(*Templates de protocole*, *Templates de rapport*): "modèle" already names the data models.

- Protocol templates: cards as everywhere (author, date, version), *New* (from the default or a
  copy), *Import* / *Export* (one JSON file, Linkr's lineage and conflicts), a new kind in the
  archive of everything.
- The editor: groups and sections in a sortable list (drag and drop, as the anchors), a section's
  fields in a side panel, a live preview of the section as the protocol will show it.
- A new protocol asks for its template (the default preselected); the protocol's menu can change
  it.

## Order of work

Each step leaves the app working, and the default template keeps today's screens unchanged.

1. **The structure as data** (built): `ProtocolTemplate` (`protocol-template.ts`), the default
   template written as one (`DEFAULT_TEMPLATE`), the sidebar, header, routes and report colours
   built from it, a protocol's own template checked on load. Built-in sections only; the
   template's `help` is not shown yet. No visible change.
2. **Form sections**: field types, their editors and read views, `protocol.fields`, their report /
   Word / Markdown output. Custom sections move to form sections (migration step, `CURRENT_VERSION`).
3. **The Templates page** with its two cards, the protocol templates' list, import / export,
   the archive kind. The Word templates move under *Report templates* unchanged.
4. **The template editor**.
5. **Choosing and changing** a protocol's template; *Update to the latest version* with the
   field matching above.
6. **Calls for projects**: limits, required fields, completion, Word placeholders per field; a
   first real template built from a call's official form, supplied by the user (no headings
   invented).

Effort: L for each of steps 2, 4 and 5; M for 1, 3 and 6.

## Open questions

- **Decided (2026-12-11)**: a template may leave out the sections the SQL needs (criteria,
  variables); the Scripts section and the Linkr export then say what is missing.
- A copy of the template in each protocol (proposed), or a reference to the library's?
- Shared templates beyond files: a catalog repository, as Linkr's data model catalog? Later.
- Which calls first? Their official forms are needed to build the templates.
