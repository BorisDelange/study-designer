# UI patterns

Which shared component to use, and the exact styling each pattern takes. **Read this before
writing any screen.**

Study Designer follows Linkr's UI. Linkr's [`docs/ui-patterns.md`](../../linkr/docs/ui-patterns.md)
is the reference for the rules (type scale, dialogs, tables, cards). This file covers what applies
here and what is already in this repo. When the two disagree, align with Linkr, or note here why
Study Designer differs.

**Before building any UI, in order:**
1. Does a component listed here already do it? Use it.
2. Does Linkr have one (`../linkr/apps/web/src/components/ui/`)? Copy it into `src/components/ui/`
   unchanged, adapt only what cannot work here (see *Copying from Linkr*), and add a row below.
3. Only then build. If what you build is reusable, put it in `src/components/ui/` and list it here.

## Copying from Linkr

The primitives in `src/components/ui/` are Linkr's files, copied as they are, so a later fix can
be carried over by diffing the two. Keep them that way:

- **Imports**: Linkr imports Radix through the `radix-ui` package; so does this repo.
- **Labels**: Linkr's primitives call react-i18next's `t()`. Here, a primitive either takes the
  label as a prop (`SearchInput`'s `clearLabel`) or reads it with `uiLabel("sd.…")`
  (`src/lib/ui-labels.ts`), which picks the page language from `<html lang>` and reads the labels
  the page carries (architecture.md, *i18n*). `uiLabel` is for
  primitives that render only in the browser (an open dialog). App code keeps using `t()` from the
  context.
- **Portals**: `src/lib/portal-container.ts` is Linkr's, kept so the files stay identical.
- Note any other change in a comment at the top of the file.

Theme tokens (`src/styles/global.css`) are Linkr's too, including `--warning`, and the
`dialog-form-scale` utility that dialogs use.

## Type scale

Linkr's five sizes, and nothing else in new code:

| Class | Use for |
|---|---|
| `text-2xl font-bold` | Page title (one per screen), through `PageHeader` |
| `text-base font-semibold` | Dialog titles: set by the primitive, never typed |
| `text-sm` | Body copy, card titles, list rows, **form labels** (`font-medium text-foreground/80`) |
| `text-xs` | Dense contexts: table cells, buttons, badges, hints |
| `text-[10px]` | Micro-chrome: status pills, counters |

**Form labels differ from Linkr on purpose**: Study Designer's fields carry long clinical labels
("Justification et calcul de la taille d'échantillon"), which read poorly at `text-xs`. `Label`
(`src/components/ui/label.tsx`, the one edit to that copy), `FieldLabel` and hand-written
`<label>`s are `text-sm`, with `space-y-2` between a label and its field.

Long text (Markdown fields) reads justified, at `leading-7`, with a paragraph gap; a single line
break typed in the editor stays one when read (`remark-breaks`, in the app and in the report).

The footer is the other exception: it copies Linkr's `StatusBar` exactly (`h-6`, `text-[11px]`).
The section pages still use `text-xl` titles from before this rule. Move them to the scale when
you touch them.

Write `<Button>`, `<Badge>` and `<DialogTitle>` with no size class: the primitive carries the size.

## Colour

- Theme tokens first (`text-muted-foreground`, `bg-accent`, `text-destructive`, `text-warning`).
- **Tinted icon squares** give a surface its colour: `size-10 rounded-lg bg-<hue>-500/10` with the
  icon in `text-<hue>-600 dark:text-<hue>-400`, as on Linkr's cards. One hue per kind of thing:
  violet for protocols, and on the export page one hue per format.
- Status pills are Linkr's project-status palette (amber draft, blue submitted, emerald approved,
  slate archived), with a dot.
- Never `focus:ring-violet-*` on a control: focus rings come from the primitive (`ring-ring`). A tab
  shows Linkr's ring when the keyboard reaches it, none after a click (`ui/tabs.tsx`: Radix focuses
  a clicked tab from script, which Chrome counts as a keyboard focus); its background, or its
  underline, marks the chosen one.

## Components in this repo

| Component | Use for |
|---|---|
| `Button` | Every button. Defaults to `size="sm"`; `icon-sm`, `icon-xs` for icon-only buttons (give them an `aria-label`). Icons inside at `size={14}`. |
| `Card` | Every card surface. A list card is `Card` + `flex min-h-44 cursor-pointer flex-col gap-0 py-0 hover:bg-accent` (see `ProjectDashboard`). |
| `CardGrid` | A grid of cards: as many ≥20rem columns as fit. Never `grid sm:grid-cols-2` for a card list. |
| `PasswordInput`, `FieldError` | Linkr's: a password field with its show/hide button; why the field above is refused, under it (warning icon, `text-destructive`). `server/NewPasswordFields` pairs a new password with its confirmation, as Linkr's. |
| `CardMetaFooter` | The bottom strip of a card: author · date, each with a tooltip. Reduced from Linkr's (no user directory, no licence). |
| `PageHeader` + `PageContainer` | Title, description and actions of a full page; `width="wide"` for card grids. A page opened from another (a vocabulary section, a cost table, a data model) puts its back link on the title's row (`back`), before the title. |
| `LocalizedTextField` (`study-designer/ui/`) | A short text written in French and English (`LocalizedText`: a status's, a function's, a role's name, a widget's title), edited in the page's language in one field, the other language's text as its placeholder; `commitOnBlur` saves when the field is left, `required` keeps one language written. |
| `Input`, `Textarea`, `Select` (`ui/`) | Every field, as Linkr's: 32 px, 13 px text, `border-input`, and on focus the `--ring` border and 3 px ring (never a colour of our own). A field that cannot be one of them (a native `<select>`, a hand-made picker's trigger) takes `INPUT_CLASS` / `TEXTAREA_CLASS`, with `px-2 text-xs` in dense rows (criteria, timeline); a table's column filter takes `FILTER_INPUT_CLASS` (`ui/data-table`). A native `<select>` shows the trigger's muted chevron (`global.css`). |
| `RequiredMark` (`ui/required-mark`) | The red asterisk after a required field's label, as Linkr's; the field gets `aria-required`. `FormField required` does both. Mark a field required only when the item cannot be saved without it (a variable's identifier). |
| `CodeEditor` (`study-designer/ui/`) | A text edited as code (a template as JSON, an export's HTML or Markdown): the Scripts page's Monaco, from the site's bundle, a text area until it loads. |
| `LicensePanel` (`study-designer/ui/`) | A licence picked among Creative Commons ones, written, or none (a protocol's and a template's Summary). |
| `TemplateFieldInput` (`study-designer/fields/`) | One field of a template's own page, any type, in edit and read mode: label, help and placeholder from the template in the page's language; a counter under a text with a limit (red over it); bounds under a number; choices as chips (a menu for more than six single choices); a table with rows added and removed (a row, a person or a file with something written after asking, `TableField`, `PeopleField`, `FileField`). A new field type gets its editor and read view here. |
| `MarkdownEditor` (`study-designer/ui/MarkdownEditor`) | Every long text. Linkr's README editor: a toolbar of 18 formats (headings, bold / italic / strikethrough, lists and checklists, code, quote, link, image by its address, inline and block formulas, footnote, rule, table; `lib/study-designer/markdown-format.ts`, tested), a reference picker, the protocol's attachments (a paperclip, or a file pasted or dropped on the text; see architecture.md, *Attachments*), a preview, and the syntax behind a help button. Text at Linkr's README size (13px, line height 1.625) when read and when edited. Formulas render with KaTeX, loaded the first time a text holds one. An image by its web address shows as a link to it, never fetched; links open in a new tab. The HTML / PDF report and the Word export do not render formulas or footnotes yet: they print that Markdown as written (Word writes a numbered list's numbers as text and a checklist's boxes as ☒ / ☐). |
| Stacked fields | A page's card of fields leaves 24 px between them (`space-y-6`, Objectives); a nested card or a dialog 20 px (`space-y-5`). A block among several long fields takes an icon in its title (`FieldLabel icon`, e.g. Data source, Objectives), so the field's own headings do not read as the page's. |
| `SearchInput` | A search box (`size="page"` above a list, `dense` in a panel). |
| `BadgeEditor`, `BadgeStrip`, `ProtocolBadgeChip` (`study-designer/ui/ProtocolBadges`) | Linkr's badges: rounded chips in a preset colour. The editor shows the attached ones (removable), the other protocols' badges as one-click suggestions, and a new label with a colour swatch; Enter adds (`data-no-enter-submit`). Cards show a `BadgeStrip` beside the version. With badge categories declared, a `Category::value` badge is a two-tone `CategoryChip` (category filled, value outlined) and the editor picks a category before the value. |
| `VersionField` (`ui/version-field`) | A version (`major.minor.patch`) with one button per bump, each showing the version it gives, as Linkr's. `lib/semver.ts`. |
| `ErrorDialog` (`ui/error-dialog`) | Every error reported in a dialog: the title in red with an alert icon, the message in a red box (`role="alert"`), the technical detail under it, one Close button. An error inside a form stays a red line under its field (`text-xs text-destructive`). |
| `ListPageToolbar` | A list page's row under its title: filters and sort in a popover (button with the count of active ones), then the search. Adapted from Linkr's; pure filtering in a `lib/` module (`project-filter.ts`). An option may be drawn as a chip (`badgeClass`) and runs of options headed (`subheading`: badges by category). |
| `EmptyState` | "Nothing here": `empty` for an empty collection, `filtered` for a search that matched nothing. |
| `TruncatedText` | Text that may be cut: a tooltip appears only when it is. |
| `Badge` | Chips (`variant="outline"` for a version, `secondary` for a mode). |
| `DropdownMenu` | Menus. A card's "…" trigger is `Button variant="ghost" size="icon-sm"` with `cardMenuTriggerClass` (`@/lib/utils`). `density="compact"` for a menu opened from small chrome (the footer). |
| `ProjectMenu` (`study-designer/`) | A protocol's actions (edit, duplicate, delete after confirming; its backup is on its *Backup & export* page), opened by the `trigger` it is given: the dashboard card's "…" or the header chip (`isOpen`: the copy opens, a delete returns to the dashboard). It hosts its own dialogs; on a card, wrap it in an element that stops click propagation. |
| `sidebarItemClass`, `SidebarMenuList`, `SidebarGroupLabel`, `SidebarToggleButton` (`layout/sidebar-parts`) | Linkr's sidebar rows, label and toggle. See *Pages* → *Sidebar*. |
| `Tooltip` | Every tooltip. Never the native `title=` attribute on a control. |
| `DialogShell` | Every dialog. `kind="form"` (one column of fields), `settings`, `workbench` (pickers, viewers). Omit `onConfirm` for a single Close button. |
| `ConfirmDialog` (`study-designer/ui/`) | A yes/no question, destructive or not. Built on `AlertDialog`. Whatever removes or replaces something (a delete, *Back to the defaults*, a reset) is `variant="destructive"`: its button is red. A menu item that deletes is `DropdownMenuItem variant="destructive"`, which colours its icon too (a `text-destructive` class leaves the icon grey). |
| `useConfirmDelete` (`study-designer/ui/`) | **Every delete button asks first.** `confirmDelete(name, run)` names the thing in the question; render its `dialog` once. An empty list line goes without asking. |
| `ColorButton` | Pick a colour: one swatch that opens the palette and a custom colour, Linkr's `BadgeColorButton`. Never a row of every swatch. |
| `DateStepField` (`study-designer/ui/`) | A date that is often moved (a phase, a project's bounds): the field, then − / + by day, month and year. |
| `Input`, `Textarea`, `Select`, `Label`, `Separator` | Form controls, as in Linkr. `Select` for a long list of choices. |
| `Checkbox` | A yes/no option, tied to a `Label htmlFor`. Linkr's, with an indeterminate state (a header that picks some rows). |
| `FileDropZone` | The dashed "choose a file" area, click or drop. Linkr's, unchanged. |
| Texts in each language | Linkr's rule: a text written in French and English (a variable's name, an affiliation, an attachment's description) is edited **in the page's language**, in one field. The English site edits the English text in the same field; there is no FR / EN switch in a form. A field not yet written in the page's language shows the other language's text as its placeholder; the field's info says it follows the page's language (`sd.labels.inPageLanguage`). Helpers: `labelInLanguage`, `withLabel`, `localizedLabel` (`localized-labels.ts`). |
| `Tabs` | Linkr's, with two differences: the tab bar is centered over the page (Linkr's sits at the left), as wide as its tabs, with 16 px before its panel (Linkr: 8 px). An icon at `size={14}` (`TabsTrigger className="gap-1.5 px-3"`), a count as `Badge variant="secondary"`. The chosen tab lives in the URL: `useUrlTab` (`src/hooks/use-url-tab.ts`), as in Linkr. |
| `StatusPill` (`study-designer/ui/`) | A protocol's status, everywhere it shows (cards, General information). |
| `InfoTip` (`study-designer/ui/`) | An `Info` icon (14 px, muted, ghost `icon-xs` button) that explains what sits beside it, in a `Tooltip` on hover and keyboard focus. `variant="card"` for rich content (links, several paragraphs, as the sample-size calculator's sources). |
| `SectionHeader`, `SubsectionHeader` (`study-designer/ui/`) | A section page's title (`h2`), or a card's or group's title inside it (`h3`), with its description in an `InfoTip`. |
| `FieldInfo` (`study-designer/ui/FormField`) | A field's `InfoTip`, beside a label written by hand. `FormField` and its siblings, `MarkdownEditor`, `DateStepField` and `FactTile` take it as an `info` prop. |
| `DataModelMappingView` (`study-designer/schema/`) | A data model's mapping, read-only, as Linkr shows it (subject tabs, one tinted block per relation, Linkr's column names): a data model's page and a protocol's Data model section. |
| `ArchiveSelectionList` (`study-designer/versioning/`) | Pick what goes in or out, by kind then by element, as Linkr's workspace export: a row per kind (icon in its hue, name, count, a checkbox that takes or leaves all, indeterminate when some), a muted line on what the kind holds, a checkbox per element; an empty kind is greyed. An optional pill after a name (*already here*). Used by both tabs of Versioning & export. |
| `SearchSelect` (`ui/search-select.tsx`) | One value among many, found by typing: a select's trigger, a popover with a search field on top, arrows and Enter. A long list (a cost table's rows); a short one stays a `Select`. |
| `DialogTabs` (`ui/entity-dialog-tabs.tsx`) | A dialog's tabs, every panel in one grid cell so the dialog keeps the tallest's height; a dot on a tab with a required field still empty. `EntityDialogTabs` (General / Metadata) is built on it; the budget line dialog (General / Cost) too. |
| `DataTable` + `ColumnVisibilityMenu` | A table of records (the protocol's concept sets, a concept set's concepts, the dictionaries' concept sets, paged, the vocabularies of an ATHENA download). Written after Linkr's (not copies, see below). |
| `ConceptSearchPanel` (`study-designer/vocabularies/`) + `useConceptSearch` | The imported OHDSI concepts as a table whose columns search, as Linkr's concept tables: id, name and code on Enter (a ↵ mark), vocabulary, domain and standard from dropdowns. Read-only on the Vocabularies page; with `onPick`, rows become choices (the concept dialog of a set). |

## Tables

A list of records with several fields each is a `DataTable` (`src/components/ui/data-table.tsx`),
Linkr's look, rebuilt without TanStack (Linkr's file is AGPL; this one is written after it):

- Header row on `bg-muted/50`, `text-xs` cells, compact rows (`px-2 py-1`), text cut with
  `TruncatedText` (full value on hover). Ids and codes in `font-mono`.
- A click on a header sorts: ascending, descending, off (`nextSorting`, `lib/data-table.ts`).
  Empty values stay last.
- `filter: true` puts a dashed text field under the header (every word, accents aside);
  `filter: "select"` a dropdown of the values the column holds (a category, a status, a source):
  several picked, a search field inside, *All* / *None*, as Linkr's (`MultiSelectFilter`, its labels
  in `tableLabels(t).select`).
- A row that opens something is clicked as a whole: its name is not underlined on hover. The
  table leaves room under its rows for the horizontal scrollbar, so it never covers the last one.
- `pageSize` pages a long table as Linkr does: previous / the page as a field ("3 / 12", typed to
  jump) / next, at the right of the footer; a new sort or filter goes back to page 1. Take the
  labels, paging included, from `tableLabels(t)` (`study-designer/ui/table-labels.ts`). A table
  with column filters needs no search box above it (the dictionaries' concept sets).
- `fill` makes a table take the height its parent leaves (a dialog's body): its rows scroll inside
  it under a header that stays in view (the concept-set picker's catalog).
- `selection` picks rows for an action on several (Linkr's Edit mode): a checkbox column first,
  the header's checking or unchecking the rows the filters show (indeterminate when some are),
  a row click picking instead of opening. The page holds the picked keys and its own toolbar
  (*Deselect all*, *Delete the selection (n)*), as the protocol's concept sets.
- `initialFilters` opens a table already filtered (a dictionary's card opens its sets).
- `reorder` moves rows by a handle that starts each row, when the order is the caller's (a cost
  table's rows, a budget section's lines): `onMove(key, overKey)`, the handle's name, and why the
  handles rest (`sd.table.movePaused`) while a sort or a filter is on, since the order shown is
  then not the one kept. Not with `selection`.
- `headerHint` puts a tooltip on a header, for a header that is an identifier (`patient_id`) and
  a label that says what it holds (the Data collection preview).
- **Example data** (a preview filled with made-up values, as the Data collection page): say so
  next to the table's title with an amber outline `Badge` (`border-warning/40 text-warning`,
  `FlaskConical`) and a one-line note under it; ids in `font-mono text-muted-foreground`.
- The footer reads `shown / total résultats`, then the gear (`ColumnVisibilityMenu`): one checkbox
  per column, *Toutes / Aucune*. The caller holds visibility; `useColumnVisibility(key, defaults)`
  keeps it in `localStorage` under a `linkr-sd-` key (list in architecture.md).
- Flags are centred: an icon when set (`Check`, `Ban` for an exclusion), a faint dash when not.
- **A row that opens a record** (the concept sets list): `onRowClick` for the mouse, and the
  record's name as a button in its cell for the keyboard; a button in the row stops the click.
- **Row actions** sit in a last column with an empty header (never hidden, never sorted): Pencil
  (`icon-xs`, opens the record's edit dialog), Trash (through `useConfirmDelete`). Read mode drops
  the column and the add button.
- **Editing is a dialog, not inline inputs**: a row cannot hold every field. `DialogShell
  kind="form"`, a draft compared with the original to disable *Enregistrer* until something
  changed (`dirtyTracked`), as `ConceptItemDialog` and `ReferenceDialog` do.

## Section pages

- **Tabs rather than blocks stacked one under the other**: a page with several parts puts each in a
  tab (`useUrlTab`, so the tab is in the URL), a count badge on a tab that lists things. Objectives
  (primary / secondary), Sample size (text / calculator), Statistical analyses (analyses /
  software), Timeline (calendar / phases), Data collection (columns / preview), Variables, General
  information. A tab made of texts only fills the page while editing, its long texts sharing the
  height (`listFills`).
- **Explanations behind info icons** (`FieldInfo`, `InfoTip`) beside what they explain, not as
  paragraphs under a field.

General information is the model for a section page:

- **One tile per field** (`FactTile`, `sections/general-info/parts.tsx`): a tinted icon square in
  the field's hue, the field's name, then its value (read mode) or its control (edit mode). The
  hue and icon stay the same in both modes, so a field is found by its colour.
- **A category is a chip, not plain text**: in read mode a `ValueChip` in the field's hue; in edit
  mode, a few short options are a row of chips (`ChipChoice`, a radio group), a long list is a
  `Select`.
- **Dates that bound something are a timeline** (`StudyPeriodCard`): both ends on a bar, the
  duration, and where today falls.
- **People are cards** with an avatar of their initials, chips for their role, and icons for how
  to reach them.
- **A long list of cards edited in place folds** (`AuthorsPanel`): each card's header (a chevron,
  then what identifies the item: avatar, name, chips) is one button with `aria-expanded` that
  folds it; *Collapse all* / *Expand all* are `ghost` buttons at the right of the add buttons, and
  a `SearchInput size="dense"` sits above the list. An item just added opens unfolded.
- Every control has a name: a `<label htmlFor>` (`FormField` and its siblings do it), or an
  `aria-label` where no visible label fits.
- **Help goes in an info tooltip, not as visible text.** A section's description sits behind an
  `InfoTip` beside its title (`SectionHeader`), never as a line under it. A field says what it
  expects (1–2 sentences, an example where it helps) through its `info` prop, keyed
  `sd.<area>.<field>Info`. Warnings and validation messages stay visible under the field.
- The info button's name is generic (`sd.info.section`, `sd.info.field`): never the field's own
  name, or `getByLabel` and screen readers take the button for the field.
- **A section that holds a single field** (Context, Missing data, Regulatory, Sample size) does not
  repeat its label: the section's title names it. `MarkdownEditor hideLabel` keeps the label as
  the editor's `aria-label`.

## Pages

- **Links between the app's pages open in the same tab** (with an arrow, not the external-link
  icon): each tab holds its own copy of the protocols, so a second tab falls out of step with the
  first. Only links that leave the app (Linkr's docs, a repository, an ORCID) open a new tab, and
  say so: `global.css` puts a small external-link icon after any `target="_blank"` link that has
  no icon of its own (`data-no-external-icon` opts one out).
- **Shell**: Linkr's. The sidebar (`AppSidebar`) runs the window's full height with the logo on
  top and lists the site's pages; inside a protocol it lists the sections. The header is 48 px
  with the page's name in `text-[13px] font-medium`. See *Page shell* in architecture.md.
- **Sidebar** (Linkr's `components/ui/sidebar.tsx` and `layout/Sidebar.tsx`, rebuilt in
  `layout/sidebar-parts.tsx`): every sidebar list (site pages, a protocol's sections, the mobile
  menus) uses these, never hand-written rows.
  - Toggle: `SidebarToggleButton`, a ghost `size-7` button whose 16 px icon's arrow shows where
    the sidebar goes: lucide `PanelLeftClose` while open, `PanelLeftOpen` in the rail
    (`collapsed`). Right of the logo (`LinkrLogo size={28}`, the name in
    `text-[15px] font-semibold`); centred alone in the rail.
  - Label: `SidebarGroupLabel`, *Menu* above the list: `h-8 px-2 text-xs font-medium
    text-sidebar-foreground/70`, truncated. Hidden in the rail. Inside a protocol the protocol's
    name heads the list instead (acronym, else title, full name in `title`, `text-sm font-semibold`),
    as Linkr names the project. The
    Simple / Advanced switch sits halfway between the back link's text and this label's (`mt-1`).
    Below the name, the sections are grouped by stage, as the protocol's template says
    (`templateNav`, `protocol-template.ts`; the default: Study, Population and data, Analysis,
    Conduct, Outputs), each under a `SidebarGroupLabel` with
    a dot of its hue; the group's hue colours its sections' icons here and in the header. In the
    rail the groups are separated by a rule.
  - Rows: `sidebarItemClass(active, rail)` in a `SidebarMenuList` (`gap-1`, group padding `p-2`):
    `h-8 p-2 gap-2 rounded-md text-sm`, 16 px icon; hover `bg-sidebar-accent
    text-sidebar-accent-foreground` with no colour transition; active the same background plus
    `font-medium`. A page's icon keeps its hue when inactive (`NAV_ICONS`) and takes the text
    colour when active; a section's icon is `text-muted-foreground` when inactive. In the rail,
    a `size-8` square with the label in a tooltip.
  - Back link (inside a protocol): Linkr's, `text-xs text-sidebar-foreground/60`, `ArrowLeft
    size={12}`, hidden in the rail.
  - Surface: `bg-sidebar text-sidebar-foreground`, `border-sidebar-border` above the bottom items.
- **The open protocol's chip** (header): Linkr's `HeaderEntityBadge`, a grey outline `Badge`
  (`bg-muted text-xs`, `hover:bg-foreground/10`) with `ClipboardList`, the name, then
  `MoreHorizontal`. It is a button that opens `ProjectMenu` (also on a right click), the same
  menu as the dashboard card's "…". The sidebar does not repeat the protocol's name.
- **List page** (the dashboard): `PageContainer width="wide"` → `PageHeader` with *Import*
  (outline) then *New …* (primary) → `ListPageToolbar` (Linkr's: a filters button opening
  filters and sort in a popover, then the search) → `CardGrid` of cards, or an `EmptyState`.
  As in Linkr, the create button says **New protocol**, and a dialog it opens says *Create*.
  Nothing is created before that dialog is confirmed: *New protocol* asks the acronym (required,
  unique), title and description (`ProjectEditDialog` with no protocol, the same dialog as
  *Edit*), then opens the new protocol.
- **App-level actions**: backing up and restoring everything is the *Versioning & export* page
  (Linkr's versioning page, Export and Import tabs), and nowhere else. Resetting is a tab of
  *Settings*, the sidebar's last entry (*About* is an icon of the header).
- **A long list in a card** scrolls inside the card, not the page: `PageContainer fill`, the
  card `h-full`, its content `min-h-0 flex-1 overflow-y-auto` (the archive export).
- **Where the data lives** is said once, on *Versioning & export*, in an orange band
  (`border-warning/40 bg-warning/10`, a `HardDrive` icon): clearing the browser loses what was
  not exported.
- **Nothing before the stored data is read**: pages are server-rendered, and the server cannot read
  the browser's storage. A list that comes from it renders nothing until it is read (a store's
  `loaded`, or `null` state for IndexedDB), never its empty state first: that would flash
  "nothing here" before the cards.
- **Header**: the right side is Linkr's: *Docs* (amber `ghost` button), *About* (`icon-sm`),
  language, theme (`icon-sm`), the avatar. See `HeaderActions.tsx`.
- **Footer**: `StatusBar`, Linkr's layout: product and version linked to its commit, deployment
  mode badge (Client / Server, with a tooltip), *Source code* (opens the Framagit / GitHub dialog).
- **Add buttons**: the main *Add …* of a list is a filled `Button size="sm"` with `Plus size={14}`,
  above the list when the list is long (criteria); the add at the end of a nested list is
  `variant="outline"` full width, dashed.

## Words

Users are clinicians. The UI never says *JSON*, *localStorage* or another file-format or storage
term where a plain one exists. The re-importable file is a **backup** (*sauvegarde*); the one
file holding every kind (protocols, authors, templates, data models) is the **archive** (*archive*).
The files made for people and other software are **exports**. Name a format only where the user picks one
(Word, Excel, PDF).

Two words that French would both call *modèle* are kept apart:

- a Word document with placeholders is a **template**, in French too (*un template*, *Mes
  templates*, *Word depuis un template*, *Templates Word*). Never *modèle* in that sense.
- where a warehouse keeps its tables and columns (Linkr's *schema preset*) is a **data model**,
  *modèle de données* (*Modèles de données*, *Mes modèles de données*), never *schéma* or
  *preset* in the UI. Its table-by-table content is its *correspondance* / *mapping*.

*Modèle* alone stays free for its other meanings (a prediction model, a Cox model). *Schéma*
stays for a database schema (`cdm.person`) and a study design (*schéma d'étude*).
