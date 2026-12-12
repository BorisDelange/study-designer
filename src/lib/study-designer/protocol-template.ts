import { getStudyDesignerLabels } from "@/lib/i18n";
import { LABEL_LANGUAGES, type LabelLanguage } from "./localized-labels";
import { BUILTIN_SECTIONS, GROUP_HUES, isBuiltinSectionId, isGroupHue, type GroupHue } from "./sections-config";
import { FIELD_ID, fieldText, hasLocalizedText, parseTemplateFields, readLocalizedText, type TemplateField, type TemplateTab } from "./template-fields";
import type { SectionId, StudyProtocol } from "./types";

/**
 * A protocol template: which pages a protocol has, in which groups and order, under which
 * names. A page is one the app knows (criteria, variables…), or one of the template's own,
 * made of fields (`template-fields.ts`), in tabs or not. Today's structure is the default
 * template (`DEFAULT_TEMPLATE`); a protocol without a template of its own follows it. The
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
 * A page the app knows (`BUILTIN_SECTIONS`), at most once: its id is the section's. A template
 * can rename it and say what it expects.
 */
export interface BuiltinTemplateSection {
  kind: "builtin";
  id: SectionId;
  /** The group it is listed under; an unknown group puts it in the last one. */
  group: string;
  /** Its name in this template, instead of the app's. */
  label?: LocalizedText;
  /** What the template expects in it, shown beside its title. */
  help?: LocalizedText;
  /** Hidden in the sidebar's Simple mode; the section's own setting when absent. */
  advanced?: boolean;
}

/**
 * A page of the template's own, made of fields: in tabs (`tabs`), or not (`fields`). Its id
 * names it in the URL: letters, digits and dashes, never a built-in page's.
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

export type TemplateSection = BuiltinTemplateSection | FieldsTemplateSection;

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
] as const;

/** A page id a template may give its own page: a slug that is no built-in page's. */
export const PAGE_ID = /^[a-z0-9][a-z0-9-]*$/;

export interface ProtocolTemplate {
  /** Local key. */
  id: string;
  /** Identity across browsers, as protocols and data models. */
  lineageId: string;
  version: string;
  name: LocalizedText;
  description: LocalizedText;
  groups: TemplateGroup[];
  sections: TemplateSection[];
}

export const DEFAULT_TEMPLATE_ID = "study-designer-default";

/**
 * The page every protocol has, whatever its template, above the template's groups: where a
 * protocol opens (overview, README, licence). Not a page of the template.
 */
export const SUMMARY_SECTION: SectionId = "summary";

/** The default template's groups and sections, in sidebar order. */
const DEFAULT_LAYOUT: { id: string; labelKey: string; hue: GroupHue; sections: SectionId[] }[] = [
  { id: "study", labelKey: "sd.nav.group.study", hue: "blue", sections: ["general-info", "context", "objectives"] },
  { id: "data", labelKey: "sd.nav.group.data", hue: "emerald", sections: ["data-sources", "schema", "concept-sets", "criteria", "variables", "data-collection"] },
  { id: "analysis", labelKey: "sd.nav.group.analysis", hue: "amber", sections: ["sample-size", "missing-data", "analysis"] },
  { id: "conduct", labelKey: "sd.nav.group.conduct", hue: "violet", sections: ["timeline", "regulatory", "references", "attachments", "custom-sections"] },
  { id: "outputs", labelKey: "sd.nav.group.outputs", hue: "slate", sections: ["scripts", "export"] },
];

/** A label of the app's table, in both languages. */
function bothLanguages(key: string): LocalizedText {
  return Object.fromEntries(LABEL_LANGUAGES.map((l) => [l, getStudyDesignerLabels(l)[key] ?? key]));
}

/** Today's structure, as a template: five groups, every section the app knows. */
export const DEFAULT_TEMPLATE: ProtocolTemplate = {
  id: DEFAULT_TEMPLATE_ID,
  lineageId: DEFAULT_TEMPLATE_ID,
  version: "1.0.0",
  name: bothLanguages("sd.templates.defaultName"),
  description: bothLanguages("sd.templates.defaultDesc"),
  groups: DEFAULT_LAYOUT.map((g) => ({ id: g.id, label: bothLanguages(g.labelKey), hue: g.hue })),
  sections: DEFAULT_LAYOUT.flatMap((g) => g.sections.map((id): TemplateSection => ({ kind: "builtin", id, group: g.id }))),
};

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

/** Every field of the template, page after page. */
export function templateFields(template: ProtocolTemplate): TemplateField[] {
  return template.sections.flatMap((s) => (s.kind === "fields" ? pageFields(s) : []));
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
 * The template's groups with their sections, in order, labelled in the page's language
 * (`t` for the app's own section names). Empty groups are left out; in Simple mode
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
        .map((s): NavSection => {
          if (s.kind === "fields") {
            return {
              id: s.id,
              label: localizedText(s.label, locale) || s.id,
              icon: s.icon && (TEMPLATE_PAGE_ICONS as readonly string[]).includes(s.icon) ? s.icon : "FileText",
              advanced: s.advanced ?? false,
              hue,
              help: localizedText(s.help, locale),
            };
          }
          const builtin = BUILTIN_SECTIONS[s.id];
          return {
            id: s.id,
            label: localizedText(s.label, locale) || t(builtin.labelKey),
            icon: builtin.icon,
            advanced: s.advanced ?? builtin.advanced ?? false,
            hue,
            help: localizedText(s.help, locale),
          };
        })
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
export function firstSection(_template?: ProtocolTemplate): SectionId {
  return SUMMARY_SECTION;
}

/** A section's group colour, for the report; slate for a section the template lacks. */
export function sectionHex(template: ProtocolTemplate, id: string): string {
  return templateSection(template, id, (k) => k, "fr")?.hue.hex ?? GROUP_HUES.slate.hex;
}

/**
 * Where the template's own pages go in a document whose built-in sections come in an order
 * of their own (`emitted`, the ids it writes): each after the built-in section before it in
 * the template, or the nearest one before that the document writes. The key "" is the start
 * of the document.
 */
export function fieldsPagesPlacement(template: ProtocolTemplate, emitted: readonly string[]): Map<string, FieldsTemplateSection[]> {
  const out = new Map<string, FieldsTemplateSection[]>();
  let anchor = "";
  for (const id of templateSectionIds(template)) {
    const page = fieldsPage(template, id);
    if (page) out.set(anchor, [...(out.get(anchor) ?? []), page]);
    else if (emitted.includes(id)) anchor = id;
  }
  return out;
}

// ── Reading a template from a file ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const readText = readLocalizedText;
const hasText = (text: LocalizedText) => hasLocalizedText(text);

/** One of the template's own pages from a file; null when it cannot be one. */
function readFieldsPage(s: Obj, taken: Set<string>): FieldsTemplateSection | null {
  const id = str(s.id);
  if (!PAGE_ID.test(id) || isBuiltinSectionId(id)) return null;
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
    if (!isBuiltinSectionId(s.id) || s.id === SUMMARY_SECTION) continue;
    const section: BuiltinTemplateSection = { kind: "builtin", id: s.id, group: str(s.group) };
    const label = readText(s.label);
    const help = readText(s.help);
    if (hasText(label)) section.label = label;
    if (hasText(help)) section.help = help;
    if (typeof s.advanced === "boolean") section.advanced = s.advanced;
    sections.push(section);
  }
  if (!groups.length || !sections.length) return null;
  const id = str(raw.id) || str(raw.lineageId);
  return {
    id,
    lineageId: str(raw.lineageId) || id,
    version: str(raw.version) || "1.0.0",
    name: readText(raw.name),
    description: readText(raw.description),
    groups,
    sections,
  };
}
