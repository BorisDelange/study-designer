import type { VariableDefinition, TemporalAnchor } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { cn } from "@/lib/utils";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePortalTarget } from "@/lib/portal-container";
import { localizedLabel } from "@/lib/study-designer/localized-labels";

interface VariableTimelineProps {
  variables: VariableDefinition[];
}

/* ── colour palette for anchors ── */
const ANCHOR_COLORS = [
  { line: "text-violet-400 dark:text-violet-600", label: "fill-violet-600 dark:fill-violet-400", bar: "fill-violet-300 dark:fill-violet-700", barHover: "fill-violet-500 dark:fill-violet-400" },
  { line: "text-sky-400 dark:text-sky-600", label: "fill-sky-600 dark:fill-sky-400", bar: "fill-sky-300 dark:fill-sky-700", barHover: "fill-sky-500 dark:fill-sky-400" },
  { line: "text-amber-400 dark:text-amber-600", label: "fill-amber-600 dark:fill-amber-400", bar: "fill-amber-300 dark:fill-amber-700", barHover: "fill-amber-500 dark:fill-amber-400" },
  { line: "text-emerald-400 dark:text-emerald-600", label: "fill-emerald-600 dark:fill-emerald-400", bar: "fill-emerald-300 dark:fill-emerald-700", barHover: "fill-emerald-500 dark:fill-emerald-400" },
  { line: "text-rose-400 dark:text-rose-600", label: "fill-rose-600 dark:fill-rose-400", bar: "fill-rose-300 dark:fill-rose-700", barHover: "fill-rose-500 dark:fill-rose-400" },
];

export default function VariableTimeline({ variables }: VariableTimelineProps) {
  const { t, activeProject, locale } = useStudyDesigner();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // Where the hovered bar sits on screen. The tooltip is drawn above the page in a portal: inside
  // the SVG it was painted under the rows that follow it, and clipped by the scrolling column.
  const [hoverRect, setHoverRect] = useState<DOMRect | null>(null);
  // The full text of a hovered label (variable or anchor), shown in a dark tooltip beside it.
  const [labelTip, setLabelTip] = useState<{ text: string; rect: DOMRect } | null>(null);
  const portalTarget = usePortalTarget();
  const scrollRef = useRef<HTMLDivElement>(null);

  const projectAnchors: TemporalAnchor[] = activeProject?.anchors ?? [];
  const varsWithAnchors = variables.filter((v) => v.temporalAnchor);

  // Show timeline if there are anchors defined, even without variables
  if (projectAnchors.length === 0 && varsWithAnchors.length === 0) return null;

  // Build anchor lookup
  const anchorMap = new Map(projectAnchors.map((a) => [a.id, a]));
  const anchorName = (id: string) => {
    const a = anchorMap.get(id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

  // Show ALL project anchors (in definition order), not just those used by variables
  const orderedAnchorIds = projectAnchors.map((a) => a.id);
  // Also add any orphaned anchor refs from variables
  const usedAnchorIds = new Set(varsWithAnchors.map((v) => v.temporalAnchor));
  for (const id of usedAnchorIds) {
    if (!orderedAnchorIds.includes(id)) orderedAnchorIds.push(id);
  }

  const anchorCount = orderedAnchorIds.length;

  // Assign color index per anchor
  const anchorColorMap = new Map(
    orderedAnchorIds.map((id, i) => [id, i % ANCHOR_COLORS.length]),
  );

  // ── Layout constants ──
  const rowHeight = 28;
  const labelWidth = 220;
  const minAnchorSpacing = 200; // minimum px between anchors
  const baseChartWidth = 500;
  const topPadding = 24; // room for anchor labels at top
  const bottomPadding = 8;
  // Characters that fit at 11px (variable labels) and 10px bold (anchor names).
  const labelMaxChars = 34;

  // Dynamic chart width: grow when many anchors need space
  const chartWidth = Math.max(
    baseChartWidth,
    anchorCount <= 1 ? baseChartWidth : (anchorCount - 1) * minAnchorSpacing + 2 * (baseChartWidth * 0.15),
  );

  // ── Compute anchor X positions: evenly distributed (relative to chart, no label offset) ──
  const anchorPadding = chartWidth * 0.15;
  const usableWidth = chartWidth - 2 * anchorPadding;

  const anchorXPositions = new Map<string, number>();
  if (anchorCount === 1) {
    anchorXPositions.set(orderedAnchorIds[0], chartWidth / 2);
  } else {
    orderedAnchorIds.forEach((id, i) => {
      const fraction = i / (anchorCount - 1);
      anchorXPositions.set(id, anchorPadding + fraction * usableWidth);
    });
  }

  // ── For each variable, compute bar width using rank-based scaling ──
  const allExtents = varsWithAnchors.flatMap((v) => {
    const vals: number[] = [];
    if (v.timeWindowStart != null) vals.push(Math.abs(v.timeWindowStart));
    if (v.timeWindowEnd != null) vals.push(Math.abs(v.timeWindowEnd));
    return vals;
  });
  const sortedDistinct = [...new Set(allExtents)].filter((v) => v > 0).sort((a, b) => a - b);
  const rankMap = new Map(sortedDistinct.map((val, i) => [val, i + 1]));
  const maxRank = Math.max(1, sortedDistinct.length);

  const gapBetweenAnchors =
    anchorCount > 1 ? usableWidth / (anchorCount - 1) : usableWidth;
  const maxBarHalfWidth = gapBetweenAnchors * 0.3;
  const baseUnit = maxRank > 0 ? maxBarHalfWidth / maxRank : maxBarHalfWidth;
  const anchorMaxChars = anchorCount > 1 ? Math.max(12, Math.floor((gapBetweenAnchors - 12) / 6.2)) : 48;
  const clip = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + "…" : text);

  function rankScale(value: number): number {
    const absVal = Math.abs(value);
    if (absVal === 0) return 0;
    const rank = rankMap.get(absVal) ?? 1;
    return rank * baseUnit;
  }

  // Total height — ensure minimum height even with no variables
  const totalRows = varsWithAnchors.length;
  const chartHeight = Math.max(totalRows * rowHeight, 40);
  const svgHeight = topPadding + chartHeight + bottomPadding;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground mb-3">
        {t("sd.timeline.visualization")}
      </h3>

      <div className="flex">
        {/* Fixed left column: variable labels */}
        <div className="shrink-0" style={{ width: labelWidth }}>
          <svg
            width={labelWidth}
            height={svgHeight}
            className="text-xs"
          >
            {/* Empty top area matching anchor labels height */}
            {varsWithAnchors.map((v, i) => {
              const y = topPadding + i * rowHeight;
              const isHovered = hoveredId === v.id;
              return (
                <text
                  key={v.id}
                  x={labelWidth - 8}
                  y={y + rowHeight / 2 + 1}
                  textAnchor="end"
                  data-testid="timeline-variable-label"
                  onMouseEnter={(e) => {
                    setHoveredId(v.id);
                    setLabelTip({ text: localizedLabel(v, "name", locale), rect: e.currentTarget.getBoundingClientRect() });
                  }}
                  onMouseLeave={() => { setHoveredId(null); setLabelTip(null); }}
                  className={cn(
                    "text-[11px] cursor-default",
                    isHovered
                      ? "fill-foreground font-medium"
                      : "fill-muted-foreground",
                  )}
                >
                  {clip(localizedLabel(v, "name", locale), labelMaxChars)}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Scrollable right column: chart area */}
        {/* pb-4: room for the horizontal scrollbar, which would otherwise sit over the last row. */}
        <div className="flex-1 overflow-x-auto pb-4" ref={scrollRef}>
          <svg
            width={chartWidth + 20}
            height={svgHeight}
            className="text-xs"
            style={{ overflow: "visible" }}
          >
            {/* Anchor vertical dashed lines + labels */}
            {orderedAnchorIds.map((anchorId) => {
              const x = anchorXPositions.get(anchorId)!;
              const colors = ANCHOR_COLORS[anchorColorMap.get(anchorId)!];
              const anchor = anchorMap.get(anchorId);
              const name = (anchor && localizedLabel(anchor, "name", locale)) || anchorId;
              const anchorDescription = anchor ? localizedLabel(anchor, "description", locale) : "";

              return (
                <g key={anchorId}>
                  <text
                    x={x}
                    y={topPadding - 10}
                    textAnchor="middle"
                    data-testid="timeline-anchor-label"
                    onMouseEnter={(e) => setLabelTip({
                      text: anchorDescription ? `${name} — ${anchorDescription}` : name,
                      rect: e.currentTarget.getBoundingClientRect(),
                    })}
                    onMouseLeave={() => setLabelTip(null)}
                    className={cn("text-[10px] font-semibold cursor-default", colors.label)}
                  >
                    {clip(name, anchorMaxChars)}
                  </text>
                  <line
                    x1={x}
                    y1={topPadding - 4}
                    x2={x}
                    y2={topPadding + chartHeight}
                    stroke="currentColor"
                    strokeDasharray="4 2"
                    className={colors.line}
                  />
                </g>
              );
            })}

            {/* Variable rows — bars + tooltips */}
            {varsWithAnchors.map((v, i) => {
              const y = topPadding + i * rowHeight;
              const anchorId = v.temporalAnchor;
              const anchorCenterX = anchorXPositions.get(anchorId) || chartWidth / 2;
              const colorIdx = anchorColorMap.get(anchorId) ?? 0;
              const colors = ANCHOR_COLORS[colorIdx];

              const rawStartX = v.timeWindowStart != null
                ? anchorCenterX - Math.sign(v.timeWindowStart) * rankScale(v.timeWindowStart)
                : 0;
              const rawEndX = v.timeWindowEnd != null
                ? anchorCenterX + Math.sign(v.timeWindowEnd) * rankScale(v.timeWindowEnd)
                : chartWidth;
              const barX = Math.max(Math.min(rawStartX, rawEndX), 0);
              const barRight = Math.max(rawStartX, rawEndX);
              const barWidth = Math.max(barRight - barX, 12);
              const isHovered = hoveredId === v.id;

              return (
                <g
                  key={v.id}
                  onMouseEnter={(e) => {
                    setHoveredId(v.id);
                    setHoverRect(e.currentTarget.querySelector("[data-bar]")?.getBoundingClientRect() ?? null);
                  }}
                  onMouseLeave={() => { setHoveredId(null); setHoverRect(null); }}
                  className="cursor-pointer"
                >
                  {/* Invisible hit area for the full row */}
                  <rect x={0} y={y} width={chartWidth} height={rowHeight} fill="transparent" />

                  {/* Bar */}
                  <rect
                    data-bar
                    x={barX}
                    y={y + 5}
                    width={barWidth}
                    height={rowHeight - 14}
                    rx={3}
                    className={cn(
                      "transition-colors",
                      isHovered ? colors.barHover : colors.bar,
                    )}
                  />

                  {/* Hover tooltip — rich table */}
                  {isHovered && (() => {
                    const rows: [string, string][] = [
                      [t("sd.variables.name"), localizedLabel(v, "name", locale)],
                    ];
                    if (v.sqlId) rows.push([t("sd.variables.sqlId"), v.sqlId]);
                    if (v.variableType === "concept_set" && v.conceptSetName)
                      rows.push([t("sd.variables.conceptSet"), v.conceptSetName]);
                    if (v.variableType === "computed" && v.computedKind)
                      rows.push([t("sd.variables.computedKind"), t(`sd.variables.computedKind.${v.computedKind}` as any)]);
                    if (v.dataType)
                      rows.push([t("sd.variables.dataType"), t(`sd.dataType.${v.dataType}` as any)]);
                    rows.push([t("sd.variables.temporalAnchor"), anchorName(anchorId)]);
                    rows.push([t("sd.variables.timeWindow"), `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}` as any)}`]);
                    if (v.aggregateFunction)
                      rows.push([t("sd.variables.aggregateFunction"), t(`sd.agg.${v.aggregateFunction}` as any)]);

                    if (!hoverRect) return null;
                    const tooltipW = 280;
                    const tooltipH = rows.length * 20 + 16;
                    const right = hoverRect.right + 8;
                    const left = right + tooltipW > window.innerWidth - 8 ? Math.max(8, hoverRect.left - tooltipW - 8) : right;
                    const top = Math.min(
                      Math.max(8, hoverRect.top + hoverRect.height / 2 - tooltipH / 2),
                      window.innerHeight - tooltipH - 8,
                    );

                    return createPortal(
                      <div
                        role="tooltip"
                        className="pointer-events-none fixed z-50 rounded-md border border-border bg-popover px-2.5 py-1.5 text-[11px] text-popover-foreground shadow-lg"
                        style={{ left, top, width: tooltipW }}
                      >
                        <table className="w-full border-collapse">
                          <tbody>
                            {rows.map(([label, val]) => (
                              <tr key={label}>
                                <td className="pr-2 py-[1px] text-muted-foreground whitespace-nowrap align-top">{label}</td>
                                <td className="py-[1px] font-medium">{val}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>,
                      portalTarget,
                    );
                  })()}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      {labelTip && createPortal(
        <div
          role="tooltip"
          data-testid="timeline-label-tooltip"
          className="pointer-events-none fixed z-50 max-w-xs rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md"
          // Above the label, centred on it.
          style={{ left: labelTip.rect.left + labelTip.rect.width / 2, top: labelTip.rect.top - 6, transform: "translate(-50%, -100%)" }}
        >
          {labelTip.text}
        </div>,
        portalTarget,
      )}
    </div>
  );
}
