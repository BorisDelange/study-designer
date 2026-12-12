import { getStudyDesignerLabels } from "@/lib/i18n";
import { asLabelLanguage, LABEL_LANGUAGES, type LabelLanguage } from "./localized-labels";
import { BUILTIN_SECTIONS, GROUP_HUES, isBuiltinSectionId, isGroupHue, type GroupHue } from "./sections-config";
import type { SectionId, StudyProtocol } from "./types";

/**
 * A protocol template: which sections a protocol has, in which groups and order, under
 * which names. Today's structure is the default template (`DEFAULT_TEMPLATE`); a protocol
 * without a template of its own follows it. The plan, and what comes next (sections made
 * of fields, the templates page, choosing a template): docs/planning/protocol-templates-plan.md.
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
 * A section of the template. Today every section is one the app knows (`BUILTIN_SECTIONS`),
 * at most once: its id is the section's. A template can rename it and say what it expects.
 */
export interface TemplateSection {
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
  if (!text) return "";
  const lang = asLabelLanguage(locale);
  return text[lang]?.trim() || LABEL_LANGUAGES.map((l) => text[l]?.trim()).find(Boolean) || "";
}

// ── Reading the structure ──

/** A section as the sidebar and the header show it. */
export interface NavSection {
  id: SectionId;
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
export function templateSectionIds(template: ProtocolTemplate): SectionId[] {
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

// ── Reading a template from a file ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");

function readText(v: unknown): LocalizedText {
  if (typeof v === "string") return { fr: v, en: v };
  if (!isObj(v)) return {};
  const out: LocalizedText = {};
  for (const l of LABEL_LANGUAGES) if (typeof v[l] === "string") out[l] = v[l] as string;
  return out;
}

const hasText = (text: LocalizedText) => LABEL_LANGUAGES.some((l) => text[l]?.trim());

/**
 * A template read from a protocol's backup or a file, made safe to show: groups without
 * an id or with a repeated one are dropped, a section the app does not know or listed
 * twice is dropped, an unknown hue becomes slate. Null when nothing usable is left.
 */
export function parseProtocolTemplate(raw: unknown): ProtocolTemplate | null {
  if (!isObj(raw)) return null;
  const groups: TemplateGroup[] = [];
  for (const g of Array.isArray(raw.groups) ? raw.groups : []) {
    if (!isObj(g) || !str(g.id) || groups.some((x) => x.id === g.id)) continue;
    groups.push({ id: str(g.id), label: readText(g.label), hue: isGroupHue(g.hue) ? g.hue : "slate" });
  }
  const sections: TemplateSection[] = [];
  for (const s of Array.isArray(raw.sections) ? raw.sections : []) {
    if (!isObj(s) || !isBuiltinSectionId(s.id) || s.id === SUMMARY_SECTION || sections.some((x) => x.id === s.id)) continue;
    const section: TemplateSection = { kind: "builtin", id: s.id, group: str(s.group) };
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
