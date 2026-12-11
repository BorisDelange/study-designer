/**
 * The variables' time windows around their anchors, as the app's overview draws
 * them (variables/VariableTimeline.tsx): one dashed line per anchor, in its colour,
 * one row per variable with a bar over its window. Static SVG for the report.
 *
 * Bar lengths follow the app's rank scale: a longer window gets a longer bar, but
 * not proportionally (24 h and 28 days both stay readable). The exact window is
 * written at the end of each row.
 *
 * A long list is cut into figures of `ROWS_PER_FIGURE` rows (fewer when drawn for a landscape page), each with the anchor
 * names on top, so the report's pagination can move to the next page between two
 * figures instead of cutting one.
 *
 * A name cut short to fit (a variable's label, an anchor's name) ends with a small
 * reference number, and the figure's notes give it in full (`notes`, listed under
 * the figure by render-html.ts, in the same block so they stay together).
 *
 * Each variable's row and each anchor carries what the app's overview shows on hover
 * in `data-tip` (JSON pairs of label and value), which the HTML report's tooltip
 * script reads (report-template.ts, TOOLTIP_SCRIPT). Printing ignores it.
 */
import type { TemporalAnchor, VariableDefinition } from "../types";

type T = (key: string) => string;

/** Bar fill, anchor line and label, per anchor in turn (the app's violet, sky, amber, emerald, rose). */
export const ANCHOR_PALETTE = [
  { bar: "#c4b5fd", line: "#a78bfa", label: "#7c3aed" },
  { bar: "#7dd3fc", line: "#38bdf8", label: "#0284c7" },
  { bar: "#fcd34d", line: "#fbbf24", label: "#b45309" },
  { bar: "#6ee7b7", line: "#34d399", label: "#047857" },
  { bar: "#fda4af", line: "#fb7185", label: "#be123c" },
];

export const ROWS_PER_FIGURE = 24;
/** Fewer on a landscape page, which is less tall: a figure and its notes fit one page. */
export const ROWS_PER_FIGURE_LANDSCAPE = 18;

/** The figure's width in SVG units on a portrait page; a landscape page draws it wider, so rows stay as tall. */
export const TIMELINE_WIDTH = 686;
export const TIMELINE_WIDTH_LANDSCAPE = 1000;

const WINDOW_W = 92;
const ROW_H = 19;
const HEAD_H = 26;
const GAP = 8;

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s;
}

/** "−24 → +0 heures": before the anchor with a minus, after with a plus, ∞ for no limit. */
export function windowText(v: VariableDefinition, t: T): string {
  if (v.timeWindowStart == null && v.timeWindowEnd == null) return "";
  const before = v.timeWindowStart == null ? "−∞" : v.timeWindowStart === 0 ? "0" : `−${v.timeWindowStart}`;
  const after = v.timeWindowEnd == null ? "+∞" : v.timeWindowEnd === 0 ? "0" : `+${v.timeWindowEnd}`;
  return `${before} → ${after} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`;
}

/** The anchors in the protocol's order, then any a variable names that no longer exists. */
export function orderedAnchors(anchors: TemporalAnchor[], variables: VariableDefinition[]): { id: string; name: string }[] {
  const list = [...anchors].sort((a, b) => a.order - b.order).map((a) => ({ id: a.id, name: a.name }));
  for (const v of variables) {
    if (v.temporalAnchor && !list.some((a) => a.id === v.temporalAnchor)) list.push({ id: v.temporalAnchor, name: v.temporalAnchor });
  }
  return list;
}

/** A tooltip's rows as a `data-tip` attribute: JSON of [label, value] pairs, empty values left out. */
function tipAttr(rows: [string, string | undefined][]): string {
  return ` data-tip="${escapeXml(JSON.stringify(rows.filter((r): r is [string, string] => !!r[1])))}"`;
}

export interface TimelineFigureOptions {
  /** Width in SVG units (`TIMELINE_WIDTH` by default). */
  width?: number;
  /** The concept set a variable reads, by name, for its tooltip. */
  conceptSetName?: (v: VariableDefinition) => string;
}

/** The figures (SVG markup, one per chunk of rows); empty when there are no anchors. */
export function anchorTimelineSvgs(anchors: TemporalAnchor[], variables: VariableDefinition[], t: T, opts: TimelineFigureOptions = {}): string[] {
  return anchorTimelineFigures(anchors, variables, t, opts).map((f) => f.svg);
}

export interface TimelineFigure {
  svg: string;
  /** The names cut short in this figure, in full, in the order of their reference numbers (1, 2, …). */
  notes: string[];
}

/** The figures with the full names of what each cuts short; empty when there are no anchors. */
export function anchorTimelineFigures(anchors: TemporalAnchor[], variables: VariableDefinition[], t: T, opts: TimelineFigureOptions = {}): TimelineFigure[] {
  const WIDTH = opts.width ?? TIMELINE_WIDTH;
  const LABEL_W = WIDTH > TIMELINE_WIDTH ? 240 : 168;
  const nameMax = WIDTH > TIMELINE_WIDTH ? 44 : 30;
  const anchorOf = new Map(anchors.map((a) => [a.id, a]));
  const rows = [...variables].sort((a, b) => a.order - b.order).filter((v) => v.temporalAnchor);
  const list = orderedAnchors(anchors, rows);
  if (!list.length) return [];

  const chartX = LABEL_W + GAP;
  const chartW = WIDTH - chartX - GAP - WINDOW_W;
  const n = list.length;
  const pad = n === 1 ? 0 : chartW * 0.1;
  const xOf = new Map(list.map((a, i) => [a.id, n === 1 ? chartX + chartW / 2 : chartX + pad + (i * (chartW - 2 * pad)) / (n - 1)]));
  const colorOf = new Map(list.map((a, i) => [a.id, ANCHOR_PALETTE[i % ANCHOR_PALETTE.length]]));
  const spacing = n > 1 ? (chartW - 2 * pad) / (n - 1) : chartW * 0.8;
  const nameChars = Math.max(6, Math.floor(spacing / 5.6));

  // The app's rank scale: distinct window extents ranked, the longest reaching 42% of the gap.
  const extents = [...new Set(rows.flatMap((v) => [v.timeWindowStart, v.timeWindowEnd]).filter((x): x is number => x != null && x !== 0).map(Math.abs))].sort((a, b) => a - b);
  const rank = new Map(extents.map((x, i) => [x, i + 1]));
  const unit = (spacing * 0.42) / Math.max(1, extents.length);
  const scale = (x: number) => (x === 0 ? 0 : (rank.get(Math.abs(x)) ?? 1) * unit * Math.sign(x));

  const chunks: VariableDefinition[][] = [];
  const perFigure = WIDTH > TIMELINE_WIDTH ? ROWS_PER_FIGURE_LANDSCAPE : ROWS_PER_FIGURE;
  for (let i = 0; i < Math.max(rows.length, 1); i += perFigure) chunks.push(rows.slice(i, i + perFigure));

  return chunks.map((chunk) => {
    const notes: string[] = [];
    /** The name as it fits, or cut with its reference number (two characters fewer, for the number's room). */
    const fit = (name: string, max: number) => {
      if (name.length <= max) return escapeXml(name);
      notes.push(name);
      return `${escapeXml(clip(name, Math.max(4, max - 2)))}<tspan dy="-3.5" font-size="6.5" font-weight="600">${notes.length}</tspan>`;
    };
    const height = HEAD_H + Math.max(chunk.length, 1) * ROW_H + 6;
    const lines = list
      .map((a) => {
        const x = xOf.get(a.id)!;
        const c = colorOf.get(a.id)!;
        const full = anchorOf.get(a.id);
        const tip = tipAttr([
          [t("sd.variables.temporalAnchor"), a.name],
          [t("sd.variables.anchorType"), full ? t(`sd.variables.anchorType.${full.type}`) : ""],
          [t("sd.variables.description"), full?.description],
        ]);
        return `<g class="tl-anchor"${tip}><text x="${x.toFixed(1)}" y="12" text-anchor="middle" font-size="9.5" font-weight="600" fill="${c.label}">${fit(a.name, nameChars)}</text><line x1="${x.toFixed(1)}" y1="${HEAD_H - 8}" x2="${x.toFixed(1)}" y2="${height - 2}" stroke="${c.line}" stroke-width="1" stroke-dasharray="4 2"/></g>`;
      })
      .join("");
    const bars = chunk
      .map((v, i) => {
        const y = HEAD_H + i * ROW_H;
        const x = xOf.get(v.temporalAnchor)!;
        const c = colorOf.get(v.temporalAnchor)!;
        const start = v.timeWindowStart == null ? chartX : x - scale(v.timeWindowStart);
        const end = v.timeWindowEnd == null ? chartX + chartW : x + scale(v.timeWindowEnd);
        const left = Math.max(chartX, Math.min(start, end));
        const width = Math.max(Math.max(start, end) - left, 8);
        const zebra = `<rect x="0" y="${y}" width="${WIDTH}" height="${ROW_H}" fill="${i % 2 ? "#f6f8fb" : "transparent"}"/>`;
        const tip = tipAttr([
          [t("sd.variables.name"), v.name],
          [t("sd.variables.sqlId"), v.sqlId],
          [t("sd.variables.conceptSet"), v.variableType === "concept_set" ? opts.conceptSetName?.(v) || v.conceptSetName : ""],
          [t("sd.variables.computedKind"), v.variableType === "computed" && v.computedKind ? t(`sd.variables.computedKind.${v.computedKind}`) : ""],
          [t("sd.variables.dataType"), v.dataType ? t(`sd.dataType.${v.dataType}`) : ""],
          [t("sd.variables.temporalAnchor"), anchorOf.get(v.temporalAnchor)?.name || v.temporalAnchor],
          [t("sd.variables.timeWindow"), windowText(v, t)],
          [t("sd.variables.aggregateFunction"), v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : ""],
          [t("sd.variables.description"), v.description],
        ]);
        return `<g class="tl-row"${tip}>${zebra}<text x="${LABEL_W}" y="${y + 13}" text-anchor="end" font-size="10" fill="#33445c">${fit(v.name, nameMax)}</text><rect class="tl-bar" x="${left.toFixed(1)}" y="${y + 4}" width="${width.toFixed(1)}" height="${ROW_H - 8}" rx="3" fill="${c.bar}"/><text x="${WIDTH - WINDOW_W}" y="${y + 13}" font-size="9" fill="#667892">${escapeXml(windowText(v, t))}</text></g>`;
      })
      .join("");
    const svg = `<svg viewBox="0 0 ${WIDTH} ${height}" width="100%" role="img" aria-label="${escapeXml(t("sd.timeline.visualization"))}" xmlns="http://www.w3.org/2000/svg">${bars}${lines}</svg>`;
    return { svg, notes };
  });
}
