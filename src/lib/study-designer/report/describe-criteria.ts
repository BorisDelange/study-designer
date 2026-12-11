import type {
  AgeCriteriaConfig,
  CareSiteCriteriaConfig,
  ConceptCriteriaConfig,
  CriterionNode,
  DeathCriteriaConfig,
  DurationCriteriaConfig,
  PeriodCriteriaConfig,
  SexCriteriaConfig,
  TextCriteriaConfig,
} from "../types";

type T = (key: string) => string;

/** OMOP gender concepts, as the sex criterion stores them. */
const SEX_LABELS: Record<string, string> = { "8507": "sd.criteria.sexMale", "8532": "sd.criteria.sexFemale", "0": "sd.criteria.sexUnknown" };

const OPS: Record<string, string> = { gt: ">", lt: "<", eq: "=", gte: "≥", lte: "≤" };

function range(min: number | undefined, max: number | undefined, unit: string): string {
  if (min != null && max != null) return `${min}–${max} ${unit}`;
  if (min != null) return `≥ ${min} ${unit}`;
  if (max != null) return `≤ ${max} ${unit}`;
  return "";
}

/**
 * One criterion as a short sentence, "Age: ≥ 18 years (at admission)", for the
 * report. Built from the same labels as the criteria editor, so the two read
 * alike. An empty criterion gives its type alone.
 */
export function describeCriterion(c: CriterionNode, t: T): string {
  const type = t(`sd.criteria.type.${c.type}`);
  const detail = (() => {
    switch (c.type) {
      case "age": {
        const a = c.config as AgeCriteriaConfig;
        const r = range(a.min, a.max, t("sd.report.years"));
        const ref = a.ageReference === "current" ? t("sd.criteria.ageCurrent") : t("sd.criteria.ageAdmission");
        return r ? `${r} (${ref.toLowerCase()})` : "";
      }
      case "sex": {
        const s = c.config as SexCriteriaConfig;
        return (s.values ?? [])
          .map((v) => t(SEX_LABELS[v] ?? "sd.criteria.sexUnknown"))
          .join(", ");
      }
      case "death": {
        const d = c.config as DeathCriteriaConfig;
        const when = d.deathReference === "visit_detail" ? t("sd.criteria.deathVisitDetail") : t("sd.criteria.deathVisit");
        return `${d.isDead ? t("sd.criteria.deathDeceased") : t("sd.criteria.deathAlive")} (${when.toLowerCase()})`;
      }
      case "period": {
        const p = c.config as PeriodCriteriaConfig;
        if (!p.startDate && !p.endDate) return "";
        return `${p.startDate || "…"} → ${p.endDate || "…"}`;
      }
      case "duration": {
        const d = c.config as DurationCriteriaConfig;
        const unit = t(d.durationUnit === "hours" ? "sd.timeUnit.hours" : "sd.timeUnit.days");
        const level = d.durationLevel === "visit_detail" ? t("sd.criteria.durationVisitDetail") : t("sd.criteria.durationVisit");
        const r = range(d.minDays, d.maxDays, unit);
        return r ? `${r} (${level.toLowerCase()})` : "";
      }
      case "care_site": {
        const s = c.config as CareSiteCriteriaConfig;
        return (s.items ?? []).map((i) => i.label).filter(Boolean).join(", ");
      }
      case "concept": {
        const k = c.config as ConceptCriteriaConfig;
        const what = k.conceptSetName || Object.values(k.conceptNames ?? {}).filter(Boolean).join(", ") || (k.conceptIds ?? []).join(", ");
        const parts = [what];
        if (k.eventTableLabel) parts.push(`(${k.eventTableLabel})`);
        if (k.valueOperator === "between" && k.valueMin != null && k.valueMax != null) parts.push(`${k.valueMin}–${k.valueMax}`);
        else if (k.valueOperator && OPS[k.valueOperator] && k.valueMin != null) parts.push(`${OPS[k.valueOperator]} ${k.valueMin}`);
        if (k.valueString) parts.push(`= ${k.valueString}`);
        if (k.minOccurrences && k.minOccurrences > 1) parts.push(`× ${k.minOccurrences}`);
        return parts.filter(Boolean).join(" ");
      }
      case "text":
        return (c.config as TextCriteriaConfig).description ?? "";
      default:
        return "";
    }
  })();
  return detail ? `${type}${t("sd.report.colon")}${detail}` : type;
}
