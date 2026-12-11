import {
  criterionGoal,
  fill,
  resultSummary,
  type Computation,
  type FieldValues,
} from "@/lib/study-designer/sample-size-methods";
import { cn } from "@/lib/utils";

interface CalculatorResultProps {
  computation: Computation;
  values: FieldValues;
  t: (key: string) => string;
  fmt: (x: number, digits?: number) => string;
}

/** The criteria of Riley et al.'s box 1, one row each, the one that sets the sample size highlighted. */
export function CalculatorResult({ computation, values, t, fmt }: CalculatorResultProps) {
  if (computation.kind !== "prediction") return null;
  const r = computation.result;
  return (
    <div className="space-y-3">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-1.5 pr-3 font-medium">{t("sd.sampleSize.col.criterion")}</th>
            <th className="py-1.5 pr-3 font-medium">{t("sd.sampleSize.col.goal")}</th>
            <th className="py-1.5 text-right font-medium">{t("sd.sampleSize.col.n")}</th>
          </tr>
        </thead>
        <tbody>
          {r.criteria.map((c) => (
            <tr key={c.id} className={cn("border-b border-border/60", c.id === r.driver && "bg-violet-500/10 font-medium")}>
              <td className="py-1.5 pr-3 pl-1">{c.id}</td>
              <td className="py-1.5 pr-3">{criterionGoal(c, values, t, fmt)}</td>
              <td className="py-1.5 pr-1 text-right tabular-nums">
                {c.n === null ? <span className="text-muted-foreground">{t("sd.sampleSize.crit.notApplicable")}</span> : fmt(c.n, 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.kind === "survival" && (
        <p className="text-xs text-muted-foreground">
          {fill(t("sd.sampleSize.result.riskInterval"), {
            personTime: fmt(Math.ceil(r.personTime), 0),
            t: fmt(values.timepoint),
            risk: fmt(r.riskInterval.risk),
            lower: fmt(r.riskInterval.lower),
            upper: fmt(r.riskInterval.upper),
          })}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t("sd.sampleSize.result.explain")}</p>
    </div>
  );
}

export function ResultHeadline({ computation, t, fmt }: Omit<CalculatorResultProps, "values">) {
  if (computation.kind === "error") {
    return <p role="alert" className="text-xs text-destructive">{t(`sd.sampleSize.error.${computation.error}`)}</p>;
  }
  return <p className="text-sm font-medium text-violet-700 dark:text-violet-300">{resultSummary(computation, t, fmt)}</p>;
}
