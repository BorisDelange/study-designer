import { useState } from "react";
import { formatAmount } from "@/lib/study-designer/cost-references";
import type { Currency } from "@/lib/study-designer/cost-kinds";
import type { Widget, WidgetResult } from "@/lib/study-designer/portfolio-stats";
import { cn } from "@/lib/utils";

type T = (key: string) => string;

/** A measure's value as the page writes it: money in its currency, a count whole, a median to one decimal. */
export function formatValue(value: number, result: Pick<WidgetResult, "currency">, locale: string): string {
  if (result.currency) return formatAmount(value, result.currency as Currency, locale);
  return value.toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 });
}

/**
 * A widget's numbers: a hero number, horizontal bars, a line over time, or a table (the only
 * form of a split, and always the accessible view of the others). One series, one hue; the
 * values in the text inks; a tooltip on each mark.
 */
export function WidgetView({ widget, result, locale, t }: { widget: Widget; result: WidgetResult; locale: string; t: T }) {
  const fmt = (v: number) => formatValue(v, result, locale);
  if (widget.display === "number" || !widget.groupBy) {
    return (
      <div className="flex flex-1 flex-col justify-center py-2">
        <p className="text-4xl font-semibold tabular-nums" data-testid="widget-number">
          {fmt(result.total)}
        </p>
        {widget.measure.kind !== "count" && (
          <p className="mt-1 text-xs text-muted-foreground">{t("sd.stats.overCount").replace("{count}", String(result.count))}</p>
        )}
      </div>
    );
  }
  if (result.groups.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{t("sd.stats.empty")}</p>;
  if (widget.display === "table" || result.split) return <ResultTable result={result} fmt={fmt} t={t} showCount={widget.measure.kind !== "count"} />;
  if (widget.display === "line") return <LineChart result={result} fmt={fmt} />;
  return <BarList result={result} fmt={fmt} />;
}

function BarList({ result, fmt }: { result: WidgetResult; fmt: (v: number) => string }) {
  const max = Math.max(...result.groups.map((g) => g.value), 0) || 1;
  return (
    <ul className="space-y-1.5" role="list">
      {result.groups.map((g) => (
        <li key={g.key} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-xs" title={`${g.label}: ${fmt(g.value)}`}>
          <span className={cn("truncate", g.key === "" && "italic text-muted-foreground")}>{g.label}</span>
          <span className="h-3 rounded-r-[4px] bg-muted/60">
            <span
              className="block h-3 rounded-r-[4px] bg-blue-600 transition-opacity group-hover:opacity-80 dark:bg-blue-400"
              style={{ width: `${Math.max((g.value / max) * 100, g.value > 0 ? 1 : 0)}%` }}
            />
          </span>
          <span className="tabular-nums text-muted-foreground">{fmt(g.value)}</span>
        </li>
      ))}
    </ul>
  );
}

// About a card's width, so that the text keeps its size once the drawing fits the card.
const W = 340;
const H = 150;
const PAD = { top: 12, right: 10, bottom: 22, left: 34 };

function LineChart({ result, fmt }: { result: WidgetResult; fmt: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const groups = result.groups.filter((g) => g.key !== "");
  if (groups.length === 0) return null;
  const max = Math.max(...groups.map((g) => g.value), 0) || 1;
  const step = groups.length > 1 ? (W - PAD.left - PAD.right) / (groups.length - 1) : 0;
  const x = (i: number) => PAD.left + (groups.length > 1 ? i * step : (W - PAD.left - PAD.right) / 2);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const path = groups.map((g, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(g.value).toFixed(1)}`).join(" ");
  // A label every few periods, so that they never run into each other.
  const every = Math.max(1, Math.ceil(groups.length / 5));
  const shown = hover !== null ? groups[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={groups.map((g) => `${g.label}: ${fmt(g.value)}`).join(", ")} onMouseLeave={() => setHover(null)}>
        {[0, max].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {fmt(v)}
            </text>
          </g>
        ))}
        {groups.map((g, i) =>
          i % every === 0 || i === groups.length - 1 ? (
            <text key={g.key} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {g.label}
            </text>
          ) : null,
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-muted-foreground/40" strokeWidth={1} />}
        <path d={path} fill="none" className="stroke-blue-600 dark:stroke-blue-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {groups.map((g, i) => (
          <circle key={g.key} cx={x(i)} cy={y(g.value)} r={hover === i ? 5 : 4} className="fill-blue-600 stroke-card dark:fill-blue-400" strokeWidth={2} />
        ))}
        {/* Hit targets wider than the marks: a column per period. */}
        {groups.map((g, i) => (
          <rect key={g.key} x={x(i) - Math.max(step, 24) / 2} y={0} width={Math.max(step, 24)} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {shown && hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-xs shadow-sm"
          style={{ left: `${(x(hover) / W) * 100}%`, top: 0 }}
          role="status"
        >
          <span className="text-muted-foreground">{shown.label}</span> <span className="font-medium tabular-nums">{fmt(shown.value)}</span>
        </div>
      )}
    </div>
  );
}

function ResultTable({ result, fmt, t, showCount }: { result: WidgetResult; fmt: (v: number) => string; t: T; showCount: boolean }) {
  const split = result.split;
  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr className="border-b">
            <th className="py-1 pr-2 text-left font-medium" />
            {split ? split.columns.map((c) => <th key={c.key} className={cn("px-2 py-1 text-right font-medium", c.key === "" && "italic")}>{c.label}</th>) : showCount && <th className="px-2 py-1 text-right font-medium">{t("sd.stats.protocols")}</th>}
            <th className="py-1 pl-2 text-right font-medium">{t("sd.stats.total")}</th>
          </tr>
        </thead>
        <tbody>
          {result.groups.map((g) => (
            <tr key={g.key} className="border-b last:border-0">
              <td className={cn("py-1 pr-2", g.key === "" && "italic text-muted-foreground")}>{g.label}</td>
              {split ? (
                split.columns.map((c) => (
                  <td key={c.key} className="px-2 py-1 text-right tabular-nums">
                    {fmt(split.cells[g.key]?.[c.key] ?? 0)}
                  </td>
                ))
              ) : (
                showCount && <td className="px-2 py-1 text-right tabular-nums">{g.count}</td>
              )}
              <td className="py-1 pl-2 text-right font-medium tabular-nums">{fmt(g.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
