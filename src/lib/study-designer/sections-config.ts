import type { SectionNavItem } from "./types";

export const SECTIONS: SectionNavItem[] = [
  { id: "general-info", labelKey: "sd.nav.generalInfo", icon: "FileText" },
  { id: "context", labelKey: "sd.nav.context", icon: "BookOpen" },
  { id: "objectives", labelKey: "sd.nav.objectives", icon: "Target" },
  { id: "data-sources", labelKey: "sd.nav.dataSources", icon: "Database" },
  { id: "concept-sets", labelKey: "sd.nav.conceptSets", icon: "Library" },
  { id: "criteria", labelKey: "sd.nav.criteria", icon: "Filter" },
  { id: "sample-size", labelKey: "sd.nav.sampleSize", icon: "Calculator" },
  { id: "variables", labelKey: "sd.nav.variables", icon: "Variable" },
  { id: "data-collection", labelKey: "sd.nav.dataCollection", icon: "Sheet" },
  { id: "missing-data", labelKey: "sd.nav.missingData", icon: "AlertTriangle" },
  { id: "analysis", labelKey: "sd.nav.analysis", icon: "BarChart3" },
  { id: "timeline", labelKey: "sd.nav.timeline", icon: "Calendar" },
  { id: "regulatory", labelKey: "sd.nav.regulatory", icon: "Shield" },
  { id: "references", labelKey: "sd.nav.references", icon: "BookMarked" },
  { id: "custom-sections", labelKey: "sd.nav.customSections", icon: "LayoutList", mode: "advanced" },
  { id: "schema", labelKey: "sd.nav.schema", icon: "GitBranch", mode: "advanced" },
  { id: "scripts", labelKey: "sd.nav.scripts", icon: "Code", mode: "advanced" },
  { id: "export", labelKey: "sd.nav.export", icon: "Download" },
];

/**
 * Sections made of one long text: while editing, their editor takes the full height
 * of the page instead of growing with its content.
 */
export const FILL_SECTIONS: ReadonlySet<string> = new Set(["context", "data-sources", "missing-data", "regulatory"]);
