import type {
  AgeCriteriaConfig,
  CriteriaGroupNode,
  CriteriaTreeNode,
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

/** How a group combines its criteria, as a phrase: "all of the following", "at least one of the following". */
export function groupHow(node: CriteriaGroupNode, t: T): string {
  return t(node.operator === "OR" ? "sd.report.anyOf" : "sd.report.allOf");
}

/** A group as a sentence: "NOT Name — all of the following", or "At least one of the following". */
export function describeGroup(node: CriteriaGroupNode, t: T): string {
  const how = groupHow(node, t);
  const text = node.label ? `${node.label} — ${how}` : how.charAt(0).toUpperCase() + how.slice(1);
  return node.exclude ? `${t("sd.criteria.operatorNot")} ${text}` : text;
}

/** One line of the criteria written as text: its depth in the tree, its sentence. */
export interface CriteriaLine {
  depth: number;
  text: string;
  group: boolean;
  /** Turned off in the editor: written, marked as such, or left out (`skipDisabled`). */
  enabled: boolean;
}

/**
 * The criteria as lines of text, the documents' (Word, Markdown, the templates' tags): each group
 * as its sentence (`describeGroup`) with its criteria one level deeper, each criterion as the
 * report writes it (`describeCriterion`), NOT before an excluded one, "(disabled)" after one
 * turned off. `skipDisabled` leaves out what is turned off; `plainTop` writes the first level
 * without its NOT (a list already titled as the exclusions).
 */
export function criteriaLines(nodes: CriteriaTreeNode[], t: T, opts: { skipDisabled?: boolean; plainTop?: boolean } = {}): CriteriaLine[] {
  const lines: CriteriaLine[] = [];
  const off = ` (${t("sd.report.criterionDisabled")})`;
  const walk = (node: CriteriaTreeNode, depth: number) => {
    if (opts.skipDisabled && !node.enabled) return;
    const not = node.exclude && !(opts.plainTop && depth === 0);
    if (node.kind === "group") {
      if (!node.children.length) return;
      const text = describeGroup({ ...node, exclude: not }, t);
      lines.push({ depth, text: `${text}${node.enabled ? "" : off}`, group: true, enabled: node.enabled });
      node.children.forEach((c) => walk(c, depth + 1));
      return;
    }
    const text = `${not ? `${t("sd.criteria.operatorNot")} ` : ""}${describeCriterion(node, t)}`;
    lines.push({ depth, text: `${text}${node.enabled ? "" : off}`, group: false, enabled: node.enabled });
  };
  nodes.forEach((n) => walk(n, 0));
  return lines;
}
