import type { SectionGroupId, SectionId, SectionNavItem } from "./types";

/**
 * The protocol's sections, in sidebar order: grouped by `group`, each group's
 * sections together, in `SECTION_GROUPS` order.
 */
export const SECTIONS: SectionNavItem[] = [
  { id: "general-info", labelKey: "sd.nav.generalInfo", icon: "FileText", group: "study" },
  { id: "context", labelKey: "sd.nav.context", icon: "BookOpen", group: "study" },
  { id: "objectives", labelKey: "sd.nav.objectives", icon: "Target", group: "study" },
  { id: "data-sources", labelKey: "sd.nav.dataSources", icon: "Database", group: "data" },
  { id: "schema", labelKey: "sd.nav.schema", icon: "Network", mode: "advanced", group: "data" },
  { id: "concept-sets", labelKey: "sd.nav.conceptSets", icon: "Library", group: "data" },
  { id: "criteria", labelKey: "sd.nav.criteria", icon: "Filter", group: "data" },
  { id: "variables", labelKey: "sd.nav.variables", icon: "Variable", group: "data" },
  { id: "data-collection", labelKey: "sd.nav.dataCollection", icon: "Sheet", group: "data" },
  { id: "sample-size", labelKey: "sd.nav.sampleSize", icon: "Calculator", group: "analysis" },
  { id: "missing-data", labelKey: "sd.nav.missingData", icon: "AlertTriangle", group: "analysis" },
  { id: "analysis", labelKey: "sd.nav.analysis", icon: "BarChart3", group: "analysis" },
  { id: "timeline", labelKey: "sd.nav.timeline", icon: "Calendar", group: "conduct" },
  { id: "regulatory", labelKey: "sd.nav.regulatory", icon: "Shield", group: "conduct" },
  { id: "references", labelKey: "sd.nav.references", icon: "BookMarked", group: "conduct" },
  { id: "attachments", labelKey: "sd.nav.attachments", icon: "Paperclip", group: "conduct" },
  { id: "custom-sections", labelKey: "sd.nav.customSections", icon: "LayoutList", mode: "advanced", group: "conduct" },
  { id: "scripts", labelKey: "sd.nav.scripts", icon: "Code", mode: "advanced", group: "outputs" },
  { id: "export", labelKey: "sd.nav.export", icon: "Download", group: "outputs" },
];

/**
 * The sidebar's groups, to take the protocol in by stage. Each has one hue, worn by
 * its label's dot and by its sections' icons, in the sidebar and the header.
 */
export const SECTION_GROUPS: { id: SectionGroupId; labelKey: string; color: string; dot: string }[] = [
  { id: "study", labelKey: "sd.nav.group.study", color: "text-blue-500", dot: "bg-blue-500" },
  { id: "data", labelKey: "sd.nav.group.data", color: "text-emerald-500", dot: "bg-emerald-500" },
  { id: "analysis", labelKey: "sd.nav.group.analysis", color: "text-amber-500", dot: "bg-amber-500" },
  { id: "conduct", labelKey: "sd.nav.group.conduct", color: "text-violet-500", dot: "bg-violet-500" },
  { id: "outputs", labelKey: "sd.nav.group.outputs", color: "text-slate-500", dot: "bg-slate-500" },
];

/** A section's group, for its colour. */
export function sectionGroup(id: SectionId) {
  const group = SECTIONS.find((s) => s.id === id)?.group;
  return SECTION_GROUPS.find((g) => g.id === group);
}

/**
 * Sections made of one long text: while editing, their editor takes the full height
 * of the page instead of growing with its content.
 */
export const FILL_SECTIONS: ReadonlySet<string> = new Set(["context", "objectives", "data-sources", "missing-data", "analysis", "regulatory"]);
