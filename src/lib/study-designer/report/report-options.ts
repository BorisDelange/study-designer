/**
 * The options asked before a report export (PDF or HTML): sections on new pages,
 * which wide elements get a landscape page, and the date in the file name.
 *
 * Kept in this browser, per protocol, under `localStorage` `linkr-sd-report-options`
 * (`{ version, last, projects: { [protocolId]: options } }`). A protocol with no
 * stored choices starts from the last ones used on any protocol, so a new protocol
 * takes the options of the previous export.
 *
 * Landscape picks are element keys (`LANDSCAPE_ELEMENTS`). A key the protocol no
 * longer has (its variables deleted, say) stays stored and is ignored, so it comes
 * back checked if the element does. The options of a protocol no longer in this
 * browser are dropped when options are saved.
 */
import type { StudyProtocol } from "../types";
import { documentProtocol } from "../document-view";
import { orderedAnchors } from "./anchor-timeline";

export const REPORT_OPTIONS_STORAGE_KEY = "linkr-sd-report-options";
const STORAGE_VERSION = 1;

export type FileDateStamp = "none" | "date" | "datetime";
export const FILE_DATE_STAMPS: readonly FileDateStamp[] = ["none", "date", "datetime"];

export interface ReportExportOptions {
  /** Every numbered section starts on a new page. */
  sectionPageBreak: boolean;
  /** Keys of the elements laid out on landscape pages of their own. */
  landscape: string[];
  /** What is appended to the file name: nothing, the date, or the date and the local time. */
  fileDate: FileDateStamp;
}

export const DEFAULT_REPORT_EXPORT_OPTIONS: ReportExportOptions = { sectionPageBreak: false, landscape: [], fileDate: "none" };

/** What the report renderer needs of the options. */
export interface ReportLayout {
  sectionPageBreak?: boolean;
  landscape?: readonly string[];
}

/** The report's elements that may go on a landscape page, in the report's order, with their label. */
export const LANDSCAPE_ELEMENTS = [
  { key: "concept-sets-table", label: "sd.reportOptions.el.conceptSets" },
  { key: "variables-table", label: "sd.reportOptions.el.variables" },
  { key: "anchor-timeline", label: "sd.reportOptions.el.anchorTimeline" },
  { key: "data-collection-table", label: "sd.reportOptions.el.dataCollection" },
  { key: "gantt", label: "sd.reportOptions.el.gantt" },
  { key: "annex-concepts", label: "sd.reportOptions.el.annex" },
] as const;

export type LandscapeElementKey = (typeof LANDSCAPE_ELEMENTS)[number]["key"];

/** Phases the Gantt chart can draw: both dates set and readable. */
export function ganttPhases(protocol: StudyProtocol) {
  return [...protocol.timeline.phases]
    .filter((p) => p.startDate && p.endDate && !Number.isNaN(Date.parse(p.startDate)) && !Number.isNaN(Date.parse(p.endDate)))
    .sort((a, b) => a.order - b.order);
}

/**
 * The landscape-eligible elements this protocol's report holds (render-html.ts draws them under
 * the same conditions, on what its template holds: `documentProtocol`).
 */
export function landscapeCandidates(source: StudyProtocol): { key: LandscapeElementKey; label: string }[] {
  const protocol = documentProtocol(source);
  const has: Record<LandscapeElementKey, boolean> = {
    "concept-sets-table": protocol.conceptSets.length > 0,
    "variables-table": protocol.variables.length > 0,
    "anchor-timeline": orderedAnchors(protocol.anchors, protocol.variables.filter((v) => v.temporalAnchor)).length > 0,
    "data-collection-table": (protocol.dataCollection?.columns ?? []).length > 0,
    gantt: ganttPhases(protocol).length > 0,
    "annex-concepts": protocol.conceptSets.some((cs) => cs.expression.items.length > 0),
  };
  return LANDSCAPE_ELEMENTS.filter((e) => has[e.key]).map((e) => ({ key: e.key, label: e.label }));
}

/** Options read from storage or a file, with anything missing or malformed set to its default. */
export function normalizeReportExportOptions(raw: unknown): ReportExportOptions {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    sectionPageBreak: typeof o.sectionPageBreak === "boolean" ? o.sectionPageBreak : DEFAULT_REPORT_EXPORT_OPTIONS.sectionPageBreak,
    landscape: Array.isArray(o.landscape) ? [...new Set(o.landscape.filter((k): k is string => typeof k === "string"))] : [],
    fileDate: FILE_DATE_STAMPS.includes(o.fileDate as FileDateStamp) ? (o.fileDate as FileDateStamp) : DEFAULT_REPORT_EXPORT_OPTIONS.fileDate,
  };
}

interface StoredReportOptions {
  version: number;
  last?: ReportExportOptions;
  projects: Record<string, ReportExportOptions>;
}

function readStore(): StoredReportOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(REPORT_OPTIONS_STORAGE_KEY) ?? "null");
    if (!raw || typeof raw !== "object" || typeof raw.projects !== "object" || raw.projects === null) return { version: STORAGE_VERSION, projects: {} };
    return { version: STORAGE_VERSION, last: raw.last, projects: raw.projects };
  } catch {
    return { version: STORAGE_VERSION, projects: {} };
  }
}

/** This protocol's options; else the last ones used on any protocol; else the defaults. */
export function loadReportExportOptions(projectId: string): ReportExportOptions {
  const store = readStore();
  return normalizeReportExportOptions(store.projects[projectId] ?? store.last ?? DEFAULT_REPORT_EXPORT_OPTIONS);
}

/**
 * Keeps the options for this protocol, and as the ones a protocol without its own starts from.
 * `protocolIds`: the protocols in this browser; the options of any other are dropped.
 */
export function saveReportExportOptions(projectId: string, options: ReportExportOptions, protocolIds?: Iterable<string>): void {
  const store = readStore();
  const clean = normalizeReportExportOptions(options);
  if (protocolIds) {
    const kept = new Set(protocolIds);
    for (const id of Object.keys(store.projects)) if (id !== projectId && !kept.has(id)) delete store.projects[id];
  }
  store.projects[projectId] = clean;
  store.last = clean;
  try {
    localStorage.setItem(REPORT_OPTIONS_STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, last: store.last, projects: store.projects }));
  } catch (e) {
    console.warn("Failed to save the report options:", e);
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `stem`, `stem-2026-11-03` or `stem-2026-11-03_23-32-12`, in local time. */
export function datedFileStem(stem: string, stamp: FileDateStamp, now: Date): string {
  if (stamp === "none") return stem;
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (stamp === "date") return `${stem}-${date}`;
  return `${stem}-${date}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
}

export function reportFileName(stem: string, extension: string, stamp: FileDateStamp, now: Date): string {
  return `${datedFileStem(stem, stamp, now)}.${extension}`;
}
