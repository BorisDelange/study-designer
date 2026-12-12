import type { SectionId } from "./types";

/**
 * The sections the app knows how to show: each with its label, its icon, and how it
 * behaves. Which of them a protocol has, in which groups and order, is its template's
 * choice (`protocol-template.ts`); the default template lists them all, in this order.
 */
export interface BuiltinSection {
  labelKey: string;
  icon: string;
  /** Hidden in the sidebar's Simple mode. */
  advanced?: boolean;
  /**
   * One long text: while editing, its editor takes the full height of the page instead
   * of growing with its content.
   */
  fill?: boolean;
  /** Takes the page's full width and height, in read mode too (the Summary). */
  wide?: boolean;
}

export const BUILTIN_SECTIONS: Record<SectionId, BuiltinSection> = {
  // Every protocol has it, above its template's groups (`protocol-template.ts`).
  summary: { labelKey: "sd.nav.summary", icon: "LayoutDashboard", wide: true },
  "general-info": { labelKey: "sd.nav.generalInfo", icon: "FileText" },
  context: { labelKey: "sd.nav.context", icon: "BookOpen", fill: true },
  objectives: { labelKey: "sd.nav.objectives", icon: "Target", fill: true },
  "data-sources": { labelKey: "sd.nav.dataSources", icon: "Database", fill: true },
  schema: { labelKey: "sd.nav.schema", icon: "Network", advanced: true },
  "concept-sets": { labelKey: "sd.nav.conceptSets", icon: "Library" },
  criteria: { labelKey: "sd.nav.criteria", icon: "Filter" },
  variables: { labelKey: "sd.nav.variables", icon: "Variable" },
  "data-collection": { labelKey: "sd.nav.dataCollection", icon: "Sheet" },
  "sample-size": { labelKey: "sd.nav.sampleSize", icon: "Calculator" },
  "missing-data": { labelKey: "sd.nav.missingData", icon: "AlertTriangle", fill: true },
  analysis: { labelKey: "sd.nav.analysis", icon: "BarChart3", fill: true },
  timeline: { labelKey: "sd.nav.timeline", icon: "Calendar" },
  regulatory: { labelKey: "sd.nav.regulatory", icon: "Shield", fill: true },
  references: { labelKey: "sd.nav.references", icon: "BookMarked" },
  attachments: { labelKey: "sd.nav.attachments", icon: "Paperclip" },
  "custom-sections": { labelKey: "sd.nav.customSections", icon: "LayoutList", advanced: true },
  scripts: { labelKey: "sd.nav.scripts", icon: "Code", advanced: true },
  export: { labelKey: "sd.nav.export", icon: "Download" },
};

export const BUILTIN_SECTION_IDS = Object.keys(BUILTIN_SECTIONS) as SectionId[];

export function isBuiltinSectionId(id: unknown): id is SectionId {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(BUILTIN_SECTIONS, id);
}

/** Whether the section is one long text that fills the page while editing. */
export function fillsPage(id: string): boolean {
  return isBuiltinSectionId(id) ? (BUILTIN_SECTIONS[id].fill ?? false) : false;
}

/** Whether the page takes the window's full width and height (the Summary). */
export function isWidePage(id: string): boolean {
  return isBuiltinSectionId(id) ? (BUILTIN_SECTIONS[id].wide ?? false) : false;
}

/**
 * The hues a group of sections can wear, on its label's dot and its sections' icons, in
 * the sidebar, the header and the report. Classes written out whole, for Tailwind.
 */
export const GROUP_HUES = {
  blue: { text: "text-blue-500", dot: "bg-blue-500", hex: "#3b82f6" },
  emerald: { text: "text-emerald-500", dot: "bg-emerald-500", hex: "#10b981" },
  amber: { text: "text-amber-500", dot: "bg-amber-500", hex: "#f59e0b" },
  violet: { text: "text-violet-500", dot: "bg-violet-500", hex: "#8b5cf6" },
  slate: { text: "text-slate-500", dot: "bg-slate-500", hex: "#64748b" },
  rose: { text: "text-rose-500", dot: "bg-rose-500", hex: "#f43f5e" },
  cyan: { text: "text-cyan-500", dot: "bg-cyan-500", hex: "#06b6d4" },
  orange: { text: "text-orange-500", dot: "bg-orange-500", hex: "#f97316" },
} as const;

export type GroupHue = keyof typeof GROUP_HUES;

export function isGroupHue(v: unknown): v is GroupHue {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(GROUP_HUES, v);
}
