import { useState } from "react";
import type { VariableDefinition } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

interface TimelineVisualizationProps {
  variables: VariableDefinition[];
  t: (key: string) => string;
}

export default function TimelineVisualization({
  variables,
  t,
}: TimelineVisualizationProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const varsWithAnchors = variables.filter((v) => v.temporalAnchor);

  const anchors = [...new Set(varsWithAnchors.map((v) => v.temporalAnchor))];

  if (varsWithAnchors.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic py-4">
        {t("sd.timeline.noVariables")}
      </p>
    );
  }

  const allStarts = varsWithAnchors.map((v) => v.timeWindowStart ?? 0);
  const allEnds = varsWithAnchors.map((v) => v.timeWindowEnd ?? 0);
  const minVal = Math.min(...allStarts, 0);
  const maxVal = Math.max(...allEnds, 1);
  const range = maxVal - minVal || 1;

  const labelW = 150;
  const chartW = 500;
  const rowH = 36;
  const headerH = 40;
  const anchorX = ((0 - minVal) / range) * chartW;

  const totalH = headerH + varsWithAnchors.length * rowH + 20;

  return (
    <div className="overflow-x-auto">
      <svg width={labelW + chartW + 40} height={totalH} className="text-xs">
        {/* Anchor labels */}
        {anchors.map((anchor, i) => (
          <text
            key={anchor}
            x={labelW + anchorX}
            y={14 + i * 12}
            textAnchor="middle"
            className="fill-violet-600 dark:fill-violet-400 text-[10px] font-semibold"
          >
            {anchor}
          </text>
        ))}

        {/* Anchor line */}
        <line
          x1={labelW + anchorX}
          y1={headerH - 10}
          x2={labelW + anchorX}
          y2={totalH - 10}
          stroke="currentColor"
          strokeDasharray="4 2"
          className="text-violet-300 dark:text-violet-700"
          strokeWidth={1.5}
        />

        {/* Scale markers */}
        {[minVal, 0, maxVal].map((val) => {
          const x = labelW + ((val - minVal) / range) * chartW;
          return (
            <text
              key={val}
              x={x}
              y={headerH - 2}
              textAnchor="middle"
              className="fill-muted-foreground text-[9px]"
            >
              {val}
            </text>
          );
        })}

        {/* Variable rows */}
        {varsWithAnchors.map((v, i) => {
          const y = headerH + i * rowH;
          const barStart =
            labelW + (((v.timeWindowStart ?? minVal) - minVal) / range) * chartW;
          const barEnd =
            labelW + (((v.timeWindowEnd ?? maxVal) - minVal) / range) * chartW;
          const barWidth = Math.max(barEnd - barStart, 4);
          const isHovered = hoveredId === v.id;

          return (
            <g
              key={v.id}
              onMouseEnter={() => setHoveredId(v.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="cursor-pointer"
            >
              {i % 2 === 0 && (
                <rect
                  x={0}
                  y={y}
                  width={labelW + chartW + 40}
                  height={rowH}
                  className="fill-muted/20"
                />
              )}

              <text
                x={labelW - 10}
                y={y + rowH / 2 + 3}
                textAnchor="end"
                className={cn(
                  "text-[11px]",
                  isHovered
                    ? "fill-foreground font-semibold"
                    : "fill-muted-foreground",
                )}
              >
                {v.name.length > 20 ? v.name.slice(0, 20) + "…" : v.name}
              </text>

              <rect
                x={barStart}
                y={y + 8}
                width={barWidth}
                height={rowH - 18}
                rx={4}
                className={cn(
                  "transition-all duration-150",
                  isHovered
                    ? "fill-violet-500 dark:fill-violet-400"
                    : "fill-violet-200 dark:fill-violet-800",
                )}
              />

              {barWidth > 30 && v.aggregateFunction && (
                <text
                  x={barStart + barWidth / 2}
                  y={y + rowH / 2 + 2}
                  textAnchor="middle"
                  className={cn(
                    "text-[9px]",
                    isHovered
                      ? "fill-white"
                      : "fill-violet-600 dark:fill-violet-300",
                  )}
                >
                  {v.aggregateFunction}
                </text>
              )}

              {isHovered && (
                <foreignObject
                  x={barStart}
                  y={y - 32}
                  width={280}
                  height={30}
                >
                  <div className="rounded-md bg-popover border border-border shadow-md px-2.5 py-1 text-[10px] text-foreground whitespace-nowrap">
                    <strong>{v.name}</strong>
                    {" · "}
                    {v.temporalAnchor}: {v.timeWindowStart ?? "∞"} →{" "}
                    {v.timeWindowEnd ?? "∞"} {t(`sd.timeUnit.${v.timeWindowUnit}`)}
                    {v.aggregateFunction &&
                      ` · ${t(`sd.agg.${v.aggregateFunction}`)}`}
                    {v.unit && ` (${v.unit})`}
                  </div>
                </foreignObject>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
