/**
 * The variables' time windows around their anchors, as the app's overview draws
 * them (variables/VariableTimeline.tsx): one dashed line per anchor, in its colour,
 * one row per variable with a bar over its window. Static SVG for the report.
 *
 * Bar lengths follow the app's rank scale: a longer window gets a longer bar, but
 * not proportionally (24 h and 28 days both stay readable). The exact window is
 * written at the end of each row.
 *
 * A long list is cut into figures of `ROWS_PER_FIGURE` rows, each with the anchor
 * names on top, so the report's pagination can move to the next page between two
 * figures instead of cutting one.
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

const WIDTH = 686;
const LABEL_W = 168;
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

/** The figures (SVG markup, one per chunk of rows); empty when there are no anchors. */
export function anchorTimelineSvgs(anchors: TemporalAnchor[], variables: VariableDefinition[], t: T): string[] {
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
  for (let i = 0; i < Math.max(rows.length, 1); i += ROWS_PER_FIGURE) chunks.push(rows.slice(i, i + ROWS_PER_FIGURE));

  return chunks.map((chunk) => {
    const height = HEAD_H + Math.max(chunk.length, 1) * ROW_H + 6;
    const lines = list
      .map((a) => {
        const x = xOf.get(a.id)!;
        const c = colorOf.get(a.id)!;
        return `<text x="${x.toFixed(1)}" y="12" text-anchor="middle" font-size="9.5" font-weight="600" fill="${c.label}">${escapeXml(clip(a.name, nameChars))}</text><line x1="${x.toFixed(1)}" y1="${HEAD_H - 8}" x2="${x.toFixed(1)}" y2="${height - 2}" stroke="${c.line}" stroke-width="1" stroke-dasharray="4 2"/>`;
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
        const zebra = i % 2 ? `<rect x="0" y="${y}" width="${WIDTH}" height="${ROW_H}" fill="#f6f8fb"/>` : "";
        return `${zebra}<text x="${LABEL_W}" y="${y + 13}" text-anchor="end" font-size="10" fill="#33445c">${escapeXml(clip(v.name, 30))}</text><rect x="${left.toFixed(1)}" y="${y + 4}" width="${width.toFixed(1)}" height="${ROW_H - 8}" rx="3" fill="${c.bar}"/><text x="${WIDTH - WINDOW_W}" y="${y + 13}" font-size="9" fill="#667892">${escapeXml(windowText(v, t))}</text>`;
      })
      .join("");
    return `<svg viewBox="0 0 ${WIDTH} ${height}" width="100%" role="img" aria-label="${escapeXml(t("sd.timeline.visualization"))}" xmlns="http://www.w3.org/2000/svg">${bars}${lines}</svg>`;
  });
}
