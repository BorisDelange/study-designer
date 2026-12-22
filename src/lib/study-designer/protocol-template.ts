import type { AuthorDetails } from "@/lib/user-profile";
import { readBadges } from "./badges";
import DEFAULT_TEMPLATE_FILE from "./default-template/template.json" with { type: "json" };
import { readAttachmentList } from "./entity-attachments";
import type { LabelLanguage } from "./localized-labels";
import { parseProtocolLicense } from "./protocol-summary";
import type { ProtocolTexts } from "./protocol-texts";
import { readReadme, type Readme } from "./readme";
import { BUILTIN_SECTIONS, GROUP_HUES, isBuiltinSectionId, isGroupHue, type GroupHue } from "./sections-config";
import { BUDGET_BLOCK, blockSpec, RETIRED_BLOCKS, targetSpec, targetUpdate, targetValue, type BlockId, type FieldTarget } from "./template-builtins";
import { FIELD_ID, fieldsCompletion, fieldText, hasLocalizedText, isOwnField, parseTemplateFields, readLocalizedText, type Completion, type TemplateField, type TemplateTab } from "./template-fields";
import type { ProtocolAttachment, ProtocolBadge, ProtocolLicense, SectionId, StudyProtocol } from "./types";

const targetSection = (target: FieldTarget): SectionId => targetSpec(target).section;

/**
 * The default template as its repository writes it (`template.json`: the template and its
 * versions), copied here by `scripts/fetch-default-content.mjs` from the published Study Designer
 * named in `default-content.config.json`.
 */
const DEFAULT_TEMPLATE_JSON: { sections: unknown[] } = (DEFAULT_TEMPLATE_FILE as { template: { sections: unknown[] } }).template;

/**
 * A protocol template: which pages a protocol has, in which groups and order, under which
 * names, and what each page holds, in tabs or not: fields of the template's own
 * (`template-fields.ts`), fields tied to the protocol's data and the app's blocks (the criteria
 * tree, the authors…, `template-builtins.ts`). The default template (`DEFAULT_TEMPLATE`, read
 * from `default-template/template.json`, the content of its repository) is today's structure;
 * a protocol without a template of its own follows it. The
 * plan, and what comes next (the templates page, the editor, choosing a template):
 * docs/planning/protocol-templates-plan.md.
 *
 * Pure: the sidebar, the header, the routes and the report read the structure through it.
 */

/** A text written in each language; a language left out shows the other. */
export type LocalizedText = Partial<Record<LabelLanguage, string>>;

/** A group of sections in the sidebar: a stage of the protocol, with its hue. */
export interface TemplateGroup {
  id: string;
  label: LocalizedText;
  hue: GroupHue;
}

/**
 * A page of the template: its fields and blocks, in tabs (`tabs`), or not (`fields`). Its id
 * names it in the URL: letters, digits and dashes. The app's pages keep their ids
 * (`criteria`…), so that a protocol's links still lead there.
 */
export interface FieldsTemplateSection {
  kind: "fields";
  id: string;
  group: string;
  label: LocalizedText;
  help?: LocalizedText;
  /** One of `TEMPLATE_PAGE_ICONS`; a document when absent. */
  icon?: string;
  advanced?: boolean;
  tabs?: TemplateTab[];
  fields?: TemplateField[];
}

export type TemplateSection = FieldsTemplateSection;

/** The icons a template's own page can wear (Lucide names, `components/study-designer/icons.ts`). */
export const TEMPLATE_PAGE_ICONS = [
  "FileText",
  "BookOpen",
  "Target",
  "ClipboardList",
  "ListChecks",
  "Users",
  "Building2",
  "Euro",
  "Scale",
  "Shield",
  "Lightbulb",
  "FlaskConical",
  "Microscope",
  "Stethoscope",
  "HeartPulse",
  "Pill",
  "Activity",
  "Globe",
  "MessageSquare",
  "Calendar",
  "BarChart3",
  "LayoutList",
  // The app's pages' own.
  "Database",
  "Network",
  "Library",
  "Filter",
  "Variable",
  "Sheet",
  "Calculator",
  "AlertTriangle",
  "BookMarked",
  "Paperclip",
  "Code",
  "Download",
  "Wrench",
] as const;

/** A page id a template may give its own page: a slug that is no built-in page's. */
export const PAGE_ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * A document a template's protocols are written out as (docs/planning/protocol-templates-plan.md,
 * *Export templates*). A Word export's file is kept in this browser's IndexedDB under its id
 * (`template-store.ts`; a new file is a new id, so a published version never changes); an
 * HTML or Markdown export is a text with placeholders, held here (`source`, `style`). None is
 * the app's: the default template's are its repository's, as any template's.
 */
export interface ExportTemplate {
  id: string;
  format: "docx" | "html" | "md";
  name: LocalizedText;
  description?: LocalizedText;
  /** Word: the file's name and size. */
  fileName?: string;
  size?: number;
  /** HTML and Markdown: the text with placeholders; HTML: its stylesheet. */
  source?: string;
  style?: string;
  /** HTML: what a protocol offers it as, a page to download and a PDF to print; both when unset. */
  outputs?: HtmlOutput[];
  /**
   * HTML: laid out on A4 sheets by the app's own script, as the report was (`paginatedPage`,
   * `export-render.ts`): its header on each sheet, its footer and page numbers, the contents'
   * page numbers, the report's options asked first (sections on new pages, landscape pages).
   */
  paginate?: boolean;
  /**
   * When the protocol is offered this export: a choice field of the template's and the answers
   * that call for it (a single-centre protocol, a multicentre one). Without it, always.
   */
  when?: ExportCondition;
}

/** An export offered when the choice field `field` (a field id of the template) holds one of `values`. */
export interface ExportCondition {
  field: string;
  values: string[];
}

export type HtmlOutput = "html" | "pdf";
export const HTML_OUTPUTS: readonly HtmlOutput[] = ["html", "pdf"];

/** What an HTML export is offered as: its outputs, both when it names none. */
export function htmlOutputs(e: Pick<ExportTemplate, "outputs">): HtmlOutput[] {
  return e.outputs?.length ? HTML_OUTPUTS.filter((o) => e.outputs!.includes(o)) : [...HTML_OUTPUTS];
}

export interface ProtocolTemplate {
  /** Local key. */
  id: string;
  /** Identity across browsers, as protocols and data models. */
  lineageId: string;
  /** The template this one was made from (a copy, *Keep both* on import). */
  parentLineageId?: string;
  version: string;
  name: LocalizedText;
  description: LocalizedText;
  groups: TemplateGroup[];
  sections: TemplateSection[];
  /** The template's README (Markdown) and licence, as a protocol's Summary has them. */
  readme?: Readme;
  license?: ProtocolLicense;
  /** The files its README shows or cites (`entity-attachments.ts`); their bytes in IndexedDB. */
  attachments?: ProtocolAttachment[];
  /** Simple / Advanced: on, the sidebar has the switch and advanced pages hide in Simple mode. */
  options?: { modes?: boolean };
  exports?: ExportTemplate[];
  /** Tags shown on its card and filtered on, as a protocol's (set in its edit dialog's Metadata). */
  badges?: ProtocolBadge[];
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  createdByDetails?: AuthorDetails;
}

export const DEFAULT_TEMPLATE_ID = "study-designer-default";

/**
 * The page every protocol has, whatever its template, above the template's groups: where a
 * protocol opens (overview, README, licence). Not a page of the template.
 */
export const SUMMARY_SECTION: SectionId = "summary";

/** The protocol's template: its own, else the default. */
export function protocolTemplate(protocol: Pick<StudyProtocol, "template"> | null | undefined): ProtocolTemplate {
  return protocol?.template ?? DEFAULT_TEMPLATE;
}

/** A text in one language, else in the other. */
export function localizedText(text: LocalizedText | undefined, locale: string): string {
  return fieldText(text, locale);
}

/** The template's own page of that id, if it has one. */
export function fieldsPage(template: ProtocolTemplate, id: string): FieldsTemplateSection | undefined {
  return template.sections.find((s): s is FieldsTemplateSection => s.kind === "fields" && s.id === id);
}

/** A page's fields, its tabs' in order. */
export function pageFields(page: FieldsTemplateSection): TemplateField[] {
  return page.tabs ? page.tabs.flatMap((tab) => tab.fields) : (page.fields ?? []);
}

/**
 * The app's tool a page is made of, when it holds that block alone (the criteria, the
 * variables…): the tool then lays the page out itself.
 */
export function pageWholeBlock(page: FieldsTemplateSection): BlockId | undefined {
  const items = pageFields(page);
  if ((page.tabs?.length ?? 0) > 1 || items.length !== 1) return undefined;
  const block = items[0].block;
  return block && blockSpec(block).whole ? block : undefined;
}

/**
 * Whether the template holds one of the app's sections (one of its blocks or tied fields): the
 * built-in documents write only the sections the protocol's template has.
 */
export function holdsAppSection(template: ProtocolTemplate, section: SectionId): boolean {
  return templateFields(template).some((f) => (f.block ? blockSpec(f.block).section === section : f.target ? targetSection(f.target) === section : false));
}

/**
 * The title the template gives one of the app's sections in the built-in documents: the name of
 * the page that stands for it (`pageOrigin`), else of the tied field that holds it alone; only
 * when the template renamed it (the default template's names leave the documents' own).
 */
export function appSectionTitle(template: ProtocolTemplate, section: SectionId, locale: string): string | undefined {
  const named = (t: ProtocolTemplate): string | undefined => {
    const page = t.sections.find((p) => pageOrigin(p) === section);
    if (page) return localizedText(page.label, locale) || undefined;
    const tied = templateFields(t).filter((f) => f.target && targetSection(f.target) === section);
    return tied.length === 1 ? localizedText(tied[0].label, locale) || undefined : undefined;
  };
  const own = named(template);
  return own && own !== named(DEFAULT_TEMPLATE) ? own : undefined;
}

/** A tied field's label in the documents, when the template renamed it from the default template's. */
export function targetTitle(template: ProtocolTemplate, target: FieldTarget, locale: string): string | undefined {
  const own = localizedText(targetField(template, target)?.label, locale);
  return own && own !== localizedText(targetField(DEFAULT_TEMPLATE, target)?.label, locale) ? own : undefined;
}

/** Every field and block of the template, page after page. */
export function templateFields(template: ProtocolTemplate): TemplateField[] {
  return template.sections.flatMap((s) => pageFields(s));
}

/** The choice fields an export can be offered on (single or multiple), in page order. */
export function conditionFields(template: ProtocolTemplate): TemplateField[] {
  return templateFields(template).filter((f) => (f.type === "choice" || f.type === "multi-choice") && (f.options ?? []).length > 0);
}

/**
 * Whether the protocol is offered the export: no condition, a field the template no longer has
 * (or without the choices named), or a field not answered yet (every document stays offered
 * until the choice is made) offers it; else one of the field's answers must be one it names.
 */
export function exportOffered(e: Pick<ExportTemplate, "when">, template: ProtocolTemplate, values: Record<string, unknown>): boolean {
  if (!e.when) return true;
  const field = conditionFields(template).find((f) => f.id === e.when!.field);
  const known = new Set((field?.options ?? []).map((o) => o.id));
  const wanted = e.when.values.filter((v) => known.has(v));
  if (!field || !wanted.length) return true;
  const raw = values[field.id];
  const answers = (Array.isArray(raw) ? raw : typeof raw === "string" && raw ? [raw] : []).filter((v): v is string => typeof v === "string" && known.has(v));
  return !answers.length || answers.some((a) => wanted.includes(a));
}

/**
 * The protocol's values, as the template's fields read them: those kept in `protocol.fields`,
 * and the tied fields' (`target`), read where the app keeps them, under their field's id.
 */
export function protocolFieldValues(template: ProtocolTemplate, protocol: StudyProtocol): Record<string, unknown> {
  const values: Record<string, unknown> = { ...(protocol.fields ?? {}) };
  for (const field of templateFields(template)) if (field.target) values[field.id] = targetValue(protocol, field.target);
  return values;
}

/**
 * The protocol with its template's default values written in: each text or Markdown field
 * with one, still empty, takes it in each language the default is written in (`texts`, under
 * the key `protocol-texts.ts` gives it: `fields.<id>`, or the tied field's target), and as its
 * value the text in `locale` (else in the other language), as a page in `locale` would write it.
 * A field's own value goes into `protocol.fields`; a tied field's, where the app keeps it. Run
 * when a protocol is created and when it changes template: what is typed is never overwritten.
 */
export function withFieldDefaults(protocol: StudyProtocol, template: ProtocolTemplate, locale: string): StudyProtocol {
  let next = protocol;
  const written = (v: unknown) => typeof v === "string" && v.trim() !== "";
  for (const field of templateFields(template)) {
    if ((field.type !== "text" && field.type !== "markdown") || !field.defaultValue) continue;
    const text = fieldText(field.defaultValue, locale);
    if (!text.trim()) continue;
    const key = field.target ?? `fields.${field.id}`;
    const current = field.target ? targetValue(next, field.target) : next.fields?.[field.id];
    if (written(current) || written(next.texts?.fr?.[key]) || written(next.texts?.en?.[key])) continue;
    if (field.target) {
      const { section, data } = targetUpdate(next, field.target, text);
      next = { ...next, [section]: data };
    } else {
      next = { ...next, fields: { ...(next.fields ?? {}), [field.id]: text } };
    }
    // The software's names (`analysis.software`) are no language's text (`protocol-texts.ts`).
    if (field.target === "analysis.software") continue;
    const texts: ProtocolTexts = { ...next.texts };
    for (const lang of ["fr", "en"] as const satisfies readonly LabelLanguage[]) {
      const own = field.defaultValue[lang];
      if (own?.trim()) texts[lang] = { ...texts[lang], [key]: own };
    }
    next = { ...next, texts };
  }
  return next;
}

/** The field tied to that piece of the protocol's data, if the template has one. */
export function targetField(template: ProtocolTemplate, target: FieldTarget): TemplateField | undefined {
  return templateFields(template).find((f) => f.target === target);
}

/**
 * The id of the page of the template that holds a block, a tied field, or (`section`) any block
 * or tied field of one of the app's pages, the first in sidebar order; the Summary for its own
 * section. Undefined when the template has none: a link to it is then left out. A link between
 * pages goes through it, since a template places the app's blocks on pages of its own.
 */
export function pageHolding(template: ProtocolTemplate, holds: { block: BlockId } | { target: FieldTarget } | { section: SectionId }): string | undefined {
  if ("section" in holds && holds.section === SUMMARY_SECTION) return SUMMARY_SECTION;
  const match = (f: TemplateField): boolean => {
    if ("block" in holds) return f.block === holds.block;
    if ("target" in holds) return f.target === holds.target;
    return f.block ? blockSpec(f.block).section === holds.section : f.target ? targetSection(f.target) === holds.section : false;
  };
  return templateSectionIds(template).find((id) => {
    const page = fieldsPage(template, id);
    return !!page && pageFields(page).some(match);
  });
}

/**
 * The app's page a page of the template stands for, in the built-in documents: the one its
 * first block or tied field comes from; none for a page of the template's own fields only.
 */
export function pageOrigin(page: FieldsTemplateSection): SectionId | undefined {
  for (const f of pageFields(page)) {
    if (f.block) return blockSpec(f.block).section;
    if (f.target) return targetSection(f.target);
  }
  return undefined;
}

// ── Reading the structure ──

/** A section as the sidebar and the header show it. */
export interface NavSection {
  /** A built-in page's `SectionId`, or the id of one of the template's own pages. */
  id: string;
  label: string;
  icon: string;
  advanced: boolean;
  /** Its group's hue. */
  hue: (typeof GROUP_HUES)[GroupHue];
  help: string;
}

export interface NavGroup {
  id: string;
  label: string;
  hue: (typeof GROUP_HUES)[GroupHue];
  sections: NavSection[];
}

/**
 * The template's groups with their sections, in order, labelled in the page's language.
 * Empty groups are left out; in Simple mode
 * (`advanced` false) so are the advanced sections.
 */
export function templateNav(template: ProtocolTemplate, t: (key: string) => string, locale: string, advanced = true): NavGroup[] {
  const groups = template.groups.length ? template.groups : DEFAULT_TEMPLATE.groups;
  const groupOf = (s: TemplateSection) => (groups.some((g) => g.id === s.group) ? s.group : groups[groups.length - 1].id);
  return groups
    .map((g) => {
      const hue = GROUP_HUES[g.hue] ?? GROUP_HUES.slate;
      const sections = template.sections
        .filter((s) => groupOf(s) === g.id)
        .map((s): NavSection => ({
          id: s.id,
          label: localizedText(s.label, locale) || s.id,
          icon: s.icon && (TEMPLATE_PAGE_ICONS as readonly string[]).includes(s.icon) ? s.icon : "FileText",
          advanced: s.advanced ?? false,
          hue,
          help: localizedText(s.help, locale),
        }))
        .filter((s) => advanced || !s.advanced);
      return { id: g.id, label: localizedText(g.label, locale), hue, sections };
    })
    .filter((g) => g.sections.length > 0);
}

/** The Summary, as the sidebar and the header show it: in the protocols' violet. */
export function summaryNav(t: (key: string) => string): NavSection {
  const builtin = BUILTIN_SECTIONS[SUMMARY_SECTION];
  return { id: SUMMARY_SECTION, label: t(builtin.labelKey), icon: builtin.icon, advanced: false, hue: GROUP_HUES.violet, help: "" };
}

/** One page of the protocol as the header shows it, or undefined if its template lacks it. */
export function templateSection(template: ProtocolTemplate, id: string, t: (key: string) => string, locale: string): NavSection | undefined {
  if (id === SUMMARY_SECTION) return summaryNav(t);
  return templateNav(template, t, locale).flatMap((g) => g.sections).find((s) => s.id === id);
}

/** The protocol's pages, in sidebar order (every mode): the Summary, then the template's. */
export function templateSectionIds(template: ProtocolTemplate): string[] {
  return [SUMMARY_SECTION, ...templateNav(template, (k) => k, "fr").flatMap((g) => g.sections.map((s) => s.id))];
}

/** The page a protocol opens on: its Summary, as a Linkr project opens on its own. */
export function firstSection(): SectionId {
  return SUMMARY_SECTION;
}

/** A section's group colour, for the report; slate for a section the template lacks. */
export function sectionHex(template: ProtocolTemplate, id: string): string {
  return templateSection(template, id, (k) => k, "fr")?.hue.hex ?? GROUP_HUES.slate.hex;
}

/**
 * Where the template's own fields go in a document whose app sections come in an order of
 * their own (`emitted`, the ids it writes): the app's data is written by the document itself,
 * so a page gives only its fields of its own, after the app section it stands for
 * (`pageOrigin`), or the nearest one before it that the document writes. The key "" is the
 * start of the document. Each page given keeps only its own fields (and its tabs holding some).
 */
export function fieldsPagesPlacement(template: ProtocolTemplate, emitted: readonly string[]): Map<string, FieldsTemplateSection[]> {
  const out = new Map<string, FieldsTemplateSection[]>();
  let anchor = "";
  for (const id of templateSectionIds(template)) {
    const page = fieldsPage(template, id);
    if (!page) continue;
    const origin = pageOrigin(page);
    if (origin && emitted.includes(origin)) anchor = origin;
    const own = ownFieldsPage(page);
    if (own) out.set(anchor, [...(out.get(anchor) ?? []), own]);
  }
  return out;
}

/** A field the documents write on its template page: one of the template's own, or the Budget block (no section of the app writes it). */
const writtenOnPage = (f: TemplateField) => isOwnField(f) || f.block === BUDGET_BLOCK;

/** The page with what the documents write on it only (its fields of its own, the budget); null when it has none. */
export function ownFieldsPage(page: FieldsTemplateSection): FieldsTemplateSection | null {
  if (page.tabs) {
    const tabs = page.tabs.map((tab) => ({ ...tab, fields: tab.fields.filter(writtenOnPage) })).filter((tab) => tab.fields.length > 0);
    return tabs.length ? { ...page, tabs } : null;
  }
  const fields = (page.fields ?? []).filter(writtenOnPage);
  return fields.length ? { ...page, fields } : null;
}

// ── Reading a template from a file ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const readText = readLocalizedText;
const hasText = (text: LocalizedText) => hasLocalizedText(text);

const EXPORT_FORMATS = ["docx", "html", "md"] as const;
/** The format of the default template's export an app document of before (`builtin`) stood for. */
const BUILTIN_FORMAT: Record<string, ExportTemplate["format"]> = { report: "html", "report-html": "html", "report-pdf": "html", word: "docx", markdown: "md" };

/** The default template's exports, once it is read: what an app document of before becomes. */
let defaultExports: readonly ExportTemplate[] = [];

/**
 * A template's exports from a file: a known format, an id once. An app document of before
 * (`builtin`: the report, the Word or Markdown document) is read as the default template's
 * export of its format, which writes the same document: nothing is the app's own any more.
 */
function readExports(raw: unknown[]): ExportTemplate[] {
  const out: ExportTemplate[] = [];
  const push = (x: ExportTemplate) => !out.some((o) => o.id === x.id) && out.push(x);
  for (const e of raw) {
    if (!isObj(e) || !str(e.id) || out.some((x) => x.id === e.id)) continue;
    if (typeof e.builtin === "string") {
      const format = BUILTIN_FORMAT[e.builtin];
      const standIn = format && defaultExports.find((d) => d.format === format);
      if (standIn) push(structuredClone(standIn));
      continue;
    }
    if (!(EXPORT_FORMATS as readonly string[]).includes(str(e.format))) continue;
    const name = readText(e.name);
    const x: ExportTemplate = { id: str(e.id), format: e.format as ExportTemplate["format"], name: hasText(name) ? name : { fr: str(e.id), en: str(e.id) } };
    const description = readText(e.description);
    if (hasText(description)) x.description = description;
    if (x.format === "docx") {
      if (str(e.fileName)) x.fileName = str(e.fileName);
      if (typeof e.size === "number" && e.size >= 0) x.size = e.size;
    } else {
      x.source = str(e.source);
      if (x.format === "html" && str(e.style)) x.style = str(e.style);
      const outputs = Array.isArray(e.outputs) ? HTML_OUTPUTS.filter((o) => (e.outputs as unknown[]).includes(o)) : [];
      if (x.format === "html" && outputs.length && outputs.length < HTML_OUTPUTS.length) x.outputs = outputs;
      if (x.format === "html" && e.paginate === true) x.paginate = true;
    }
    if (isObj(e.when) && FIELD_ID.test(str(e.when.field)) && Array.isArray(e.when.values)) {
      const values = [...new Set(e.when.values.filter((v): v is string => typeof v === "string" && !!v))];
      if (values.length) x.when = { field: str(e.when.field), values };
    }
    push(x);
  }
  return out;
}

/** Whether a page's items, as a file writes them, are only blocks the app no longer has. */
function holdsOnlyRetiredBlocks(s: Obj): boolean {
  const items = Array.isArray(s.tabs) ? s.tabs.flatMap((tab) => (isObj(tab) && Array.isArray(tab.fields) ? tab.fields : [])) : Array.isArray(s.fields) ? s.fields : [];
  return items.length > 0 && items.every((f) => isObj(f) && f.type === "block" && RETIRED_BLOCKS.includes(str(f.block)));
}

/** One of the template's own pages from a file; null when it cannot be one, or held only a retired block. */
function readFieldsPage(s: Obj, taken: Set<string>): FieldsTemplateSection | null {
  const id = str(s.id);
  if (!PAGE_ID.test(id) || id === SUMMARY_SECTION || holdsOnlyRetiredBlocks(s)) return null;
  const label = readText(s.label);
  const page: FieldsTemplateSection = { kind: "fields", id, group: str(s.group), label: hasText(label) ? label : { fr: id, en: id } };
  const help = readText(s.help);
  if (hasText(help)) page.help = help;
  if ((TEMPLATE_PAGE_ICONS as readonly string[]).includes(str(s.icon))) page.icon = str(s.icon);
  if (typeof s.advanced === "boolean") page.advanced = s.advanced;
  if (Array.isArray(s.tabs)) {
    const tabs: TemplateTab[] = [];
    for (const tab of s.tabs) {
      if (!isObj(tab) || !FIELD_ID.test(str(tab.id)) || tabs.some((x) => x.id === tab.id)) continue;
      const tabLabel = readText(tab.label);
      tabs.push({
        id: str(tab.id),
        label: hasText(tabLabel) ? tabLabel : { fr: str(tab.id), en: str(tab.id) },
        ...((TEMPLATE_PAGE_ICONS as readonly string[]).includes(str(tab.icon)) ? { icon: str(tab.icon) } : {}),
        fields: parseTemplateFields(tab.fields, taken),
      });
    }
    page.tabs = tabs;
  } else {
    page.fields = parseTemplateFields(s.fields, taken);
  }
  return page;
}

/** The default template's page of that id, as its file writes it. */
function defaultRawPage(id: string): Obj | undefined {
  const sections = DEFAULT_TEMPLATE_JSON.sections;
  return sections.find((x): x is Obj => isObj(x) && x.id === id);
}

/**
 * A template read from a protocol's backup or a file, made safe to show: groups without
 * an id or with a repeated one are dropped, a section the app does not know or listed
 * twice is dropped, an unknown hue becomes slate. A page of the template's own keeps the
 * fields it can show, each id once in the whole template. Null when nothing usable is left.
 */
export function parseProtocolTemplate(raw: unknown): ProtocolTemplate | null {
  if (!isObj(raw)) return null;
  const groups: TemplateGroup[] = [];
  for (const g of Array.isArray(raw.groups) ? raw.groups : []) {
    if (!isObj(g) || !str(g.id) || groups.some((x) => x.id === g.id)) continue;
    groups.push({ id: str(g.id), label: readText(g.label), hue: isGroupHue(g.hue) ? g.hue : "slate" });
  }
  const sections: TemplateSection[] = [];
  const fieldIds = new Set<string>();
  for (const s of Array.isArray(raw.sections) ? raw.sections : []) {
    if (!isObj(s) || sections.some((x) => x.id === s.id)) continue;
    if (s.kind === "fields") {
      const page = readFieldsPage(s, fieldIds);
      if (page) sections.push(page);
      continue;
    }
    // An app page of before (`kind: "builtin"`): the default template's page of that id, with
    // the name, help, group and mode it was given.
    if (!isBuiltinSectionId(s.id) || s.id === SUMMARY_SECTION) continue;
    const raw = defaultRawPage(s.id);
    if (!raw) continue;
    const label = readText(s.label);
    const help = readText(s.help);
    const page = readFieldsPage(
      { ...raw, group: str(s.group), ...(hasText(label) ? { label } : {}), ...(hasText(help) ? { help } : {}), ...(typeof s.advanced === "boolean" ? { advanced: s.advanced } : {}) },
      fieldIds,
    );
    if (page) sections.push(page);
  }
  if (!groups.length || !sections.length) return null;
  const id = str(raw.id) || str(raw.lineageId);
  const template: ProtocolTemplate = {
    id,
    lineageId: str(raw.lineageId) || id,
    version: str(raw.version) || "1.0.0",
    name: readText(raw.name),
    description: readText(raw.description),
    groups,
    sections,
  };
  if (str(raw.parentLineageId)) template.parentLineageId = str(raw.parentLineageId);
  const readme = readReadme(raw.readme);
  if (readme) template.readme = readme;
  const attachments = readAttachmentList(raw.attachments);
  if (attachments) template.attachments = attachments;
  const license = parseProtocolLicense(raw.license);
  if (license) template.license = license;
  if (isObj(raw.options) && typeof raw.options.modes === "boolean") template.options = { modes: raw.options.modes };
  if (Array.isArray(raw.exports)) template.exports = readExports(raw.exports);
  const badges = readBadges(raw.badges);
  if (badges.length) template.badges = badges;
  for (const key of ["createdAt", "updatedAt", "createdBy"] as const) if (str(raw[key])) template[key] = str(raw[key]);
  if (isObj(raw.createdByDetails)) {
    const details: AuthorDetails = {};
    for (const k of ["firstName", "lastName", "email", "affiliation", "profession", "orcid"] as const) {
      if (str(raw.createdByDetails[k])) details[k] = str(raw.createdByDetails[k]);
    }
    if (Object.keys(details).length) template.createdByDetails = details;
  }
  return template;
}

/**
 * Each page with what is left to do on it (required fields, limits), in sidebar order. `values`
 * are the protocol's as the fields read them (`protocolFieldValues`).
 */
export function templateCompletion(template: ProtocolTemplate, values: Record<string, unknown> | undefined): { page: FieldsTemplateSection; completion: Completion }[] {
  return templateSectionIds(template)
    .map((id) => fieldsPage(template, id))
    .filter((p): p is FieldsTemplateSection => !!p)
    .map((page) => ({ page, completion: fieldsCompletion(pageFields(page), values) }));
}

/**
 * Today's structure, as a template: five groups, every page the app knows, made of its fields
 * and blocks. Read from `default-template/template.json`, installed from its repository
 * (`linkr-public-content/protocol-templates/research-study`).
 */
// Last in the module: read with the parser above, once its helpers exist.
export const DEFAULT_TEMPLATE: ProtocolTemplate = parseProtocolTemplate(DEFAULT_TEMPLATE_JSON)!;
defaultExports = DEFAULT_TEMPLATE.exports ?? [];
