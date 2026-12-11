/**
 * The report's icons and colours: the app's own section icons (lucide, ISC licence),
 * rendered once to inline SVG so the report stays one self-contained file, and the
 * sidebar groups' hues (`SECTION_GROUPS`), so a section wears the same colour in
 * the report as in the app.
 */
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  Calculator,
  Calendar,
  CalendarRange,
  CircleDot,
  Clock,
  Compass,
  Database,
  FileText,
  Filter,
  FlaskConical,
  LayoutList,
  Library,
  Mail,
  Network,
  Paperclip,
  Shield,
  Sheet,
  Tag,
  Target,
  User,
  Users,
  Variable,
} from "lucide-react";
import type { SectionGroupId } from "../types";

/** The hue of each sidebar group, as hex (Tailwind's 500 shades the sidebar uses). */
export const GROUP_HEX: Record<SectionGroupId, string> = {
  study: "#3b82f6",
  data: "#10b981",
  analysis: "#f59e0b",
  conduct: "#8b5cf6",
  outputs: "#64748b",
};

const ICONS = {
  authors: Users,
  context: BookOpen,
  objectives: Target,
  dataSources: Database,
  conceptSets: Library,
  criteria: Filter,
  variables: Variable,
  dataCollection: Sheet,
  sampleSize: Calculator,
  missingData: AlertTriangle,
  analysis: BarChart3,
  timeline: Calendar,
  regulatory: Shield,
  references: BookMarked,
  custom: LayoutList,
  annex: Paperclip,
  attachments: Paperclip,
  studyType: FlaskConical,
  studyObjective: Compass,
  period: CalendarRange,
  status: CircleDot,
  version: Tag,
  design: Building2,
  unit: User,
  email: Mail,
  dataModel: Network,
  anchor: Clock,
  document: FileText,
} satisfies Record<string, ComponentType<Record<string, unknown>>>;

export type ReportIcon = keyof typeof ICONS;

const cache = new Map<string, string>();

/** An icon as inline SVG, `size` px, stroked in `color` (default: the text colour). */
export function icon(name: ReportIcon, size = 16, color = "currentColor"): string {
  const key = `${name}:${size}:${color}`;
  let svg = cache.get(key);
  if (!svg) {
    svg = renderToStaticMarkup(createElement(ICONS[name], { size, color, strokeWidth: 2, "aria-hidden": "true" }));
    cache.set(key, svg);
  }
  return svg;
}
