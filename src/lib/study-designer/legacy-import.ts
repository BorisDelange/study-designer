/**
 * Reads the files of the previous Study Designer, the single page embedded in the
 * Linkr website from November 2025 to February 2026, into a current protocol.
 *
 * That page saved its whole state with `JSON.stringify(state)` ("Sauvegarder",
 * `<acronym>_definition_<date>.json`): `metadata`, `inclusion`, `exclusion`,
 * `anchors`, `variables`, `analyses`, `secondaryObjectives`, `secondaryEndpoints`,
 * `primaryAnalysisConfig`. It also exported a cleaner JSON ("JSON",
 * `<acronym>_study_<date>.json`: `format_version`, `study`, `selection_criteria`,
 * `time_anchors`…), which is read too. Earlier versions of the page stored
 * criteria as plain strings and secondary objectives as `{ objective, endpoints }`.
 *
 * Whatever has no field in the current model is not dropped: it goes into the
 * description of the variable, anchor or analysis it belongs to, or into a custom
 * section listing it.
 */
import type {
  AggregateFunction,
  AnalysisItem,
  AnalysisType,
  CriteriaGroupNode,
  CriterionNode,
  CriterionType,
  CriteriaConfig,
  StudyProtocol,
  TemporalAnchor,
  VariableDefinition,
} from "./types";
import { createDefaultProtocol, generateId } from "./defaults";
import { getStudyDesignerLabels } from "@/lib/i18n";
import {
  arr,
  convertAnalysis,
  convertAnchors,
  convertVariables,
  fill,
  isEmpty,
  isObj,
  joinParagraphs,
  LEGACY_ANALYSIS_TYPES,
  legacyLabel,
  leftovers,
  readAnalysis,
  show,
  str,
  type Obj,
  type T,
} from "./legacy-import-parts";

interface LegacyState {
  metadata: Obj;
  inclusion: unknown[];
  exclusion: unknown[];
  anchors: unknown[];
  variables: unknown[];
  analyses: unknown[];
  secondaryObjectives: unknown[];
  secondaryEndpoints: unknown[];
  primaryAnalysisConfig: Obj;
  /** Top-level keys the importer does not know, kept for the custom section. */
  extra: [string, unknown][];
}

const STATE_KEYS = [
  "metadata", "inclusion", "exclusion", "anchors", "variables", "analyses", "secondaryObjectives",
  "secondaryEndpoints", "primaryAnalysisConfig",
];

// ── Detection ──

function isStudyExport(data: Obj): boolean {
  return isObj(data.study) && (isObj(data.selection_criteria) || Array.isArray(data.time_anchors) || "format_version" in data);
}

/**
 * True for a file of the previous Study Designer: an object with its `metadata`, or
 * one of its lists, and neither a current backup's `projects` nor a protocol's
 * `generalInfo`. Structural, so a file with keys missing is still recognized.
 */
export function isLegacyStudyFile(data: unknown): boolean {
  if (!isObj(data) || Array.isArray(data.projects) || "generalInfo" in data) return false;
  if (isStudyExport(data)) return true;
  if (isObj(data.metadata) && ("title" in data.metadata || "acronym" in data.metadata)) return true;
  return ["inclusion", "exclusion", "anchors", "variables"].some((k) => Array.isArray(data[k])) &&
    ["inclusion", "exclusion", "anchors", "variables", "metadata"].filter((k) => k in data).length >= 2;
}

/** The study export's shape, brought back to the saved state's. */
function fromStudyExport(data: Obj): LegacyState {
  const criteria = isObj(data.selection_criteria) ? data.selection_criteria : {};
  const minusOne = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v - 1 : null);
  return {
    metadata: isObj(data.study) ? data.study : {},
    inclusion: arr(criteria.inclusion),
    exclusion: arr(criteria.exclusion),
    anchors: arr(data.time_anchors).map((a) =>
      isObj(a) ? { ...a, id: undefined, timeWindowBefore: a.time_window_before, timeWindowAfter: a.time_window_after, time_window_before: undefined, time_window_after: undefined } : a,
    ),
    variables: arr(data.variables).map((v) => {
      if (!isObj(v)) return v;
      const { id: _id, name, general_concept_id, general_concept_name, general_concept_category, anchor_id, ...rest } = v;
      const anchorIndex = minusOne(anchor_id);
      return {
        ...rest,
        variable_name: name,
        concept_id: general_concept_id,
        concept_name: general_concept_name,
        concept_category: general_concept_category,
        time_anchor: anchorIndex === null ? "" : String(anchorIndex),
      };
    }),
    analyses: arr(data.analyses).map((a) => {
      if (!isObj(a)) return a;
      const { id: _id, type_label: _label, outcome_variable_id, time_variable_id, group_by_variable_id, feature_variable_ids, description, ...rest } = a;
      return {
        ...rest,
        outcomeVariable: minusOne(outcome_variable_id),
        timeVariable: minusOne(time_variable_id),
        groupByVariable: minusOne(group_by_variable_id),
        featureVariables: arr(feature_variable_ids).map(minusOne).filter((i) => i !== null),
        customDescription: description,
      };
    }),
    secondaryObjectives: arr(data.secondary_objectives),
    secondaryEndpoints: arr(data.secondary_endpoints),
    primaryAnalysisConfig: {},
    extra: Object.entries(data).filter(
      ([k, v]) => !["format_version", "exported_at", "study", "selection_criteria", "time_anchors", "variables", "analyses", "secondary_objectives", "secondary_endpoints"].includes(k) && !isEmpty(v),
    ),
  };
}

function normalize(data: Obj): LegacyState {
  if (isStudyExport(data)) return fromStudyExport(data);
  return {
    metadata: isObj(data.metadata) ? data.metadata : {},
    inclusion: arr(data.inclusion),
    exclusion: arr(data.exclusion),
    anchors: arr(data.anchors),
    variables: arr(data.variables),
    analyses: arr(data.analyses),
    secondaryObjectives: arr(data.secondaryObjectives),
    secondaryEndpoints: arr(data.secondaryEndpoints),
    primaryAnalysisConfig: isObj(data.primaryAnalysisConfig) ? data.primaryAnalysisConfig : {},
    extra: Object.entries(data).filter(([k, v]) => !STATE_KEYS.includes(k) && !isEmpty(v)),
  };
}

// ── Criteria ──

const OPERATOR_SIGNS: Record<string, string> = { ">=": "≥", ">": ">", "=": "=", "<": "<", "<=": "≤", between: "entre" };

/** The old page's own sentence for a criterion (`getCriterionText`), kept as it wrote it. */
function legacyCriterionText(c: Obj): string {
  const op = str(c.operator);
  const unit = str(c.unit);
  const range = op === "between"
    ? `${str(c.valueMin) || 0} à ${str(c.valueMax) || 0} ${unit}`
    : `${OPERATOR_SIGNS[op] ?? op} ${str(c.value)} ${unit}`;
  switch (c.type) {
    case "age":
      return `Âge ${range}`.trim();
    case "los":
      return `Durée de séjour ${range}`.trim();
    case "unit":
      return `Admission en ${str(c.service)}`;
    case "custom":
      return str(c.text);
    default:
      return str(c.text_representation) || str(c.text) || leftovers(c, []).join(", ");
  }
}

function num(v: unknown): number | undefined {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

/**
 * Old comparison and value → inclusive bounds. `>` and `<` have no inclusive
 * equivalent, so they give null and the criterion stays as text.
 */
function bounds(c: Obj, factor = 1): { min?: number; max?: number } | null {
  const scale = (n: number | undefined) => (n === undefined ? undefined : n * factor);
  switch (c.operator) {
    case ">=": {
      const v = num(c.value);
      return v === undefined ? null : { min: scale(v) };
    }
    case "<=": {
      const v = num(c.value);
      return v === undefined ? null : { max: scale(v) };
    }
    case "=": {
      const v = num(c.value);
      return v === undefined ? null : { min: scale(v), max: scale(v) };
    }
    case "between":
      // The old page showed a missing bound as 0.
      return { min: scale(num(c.valueMin) ?? 0), max: scale(num(c.valueMax) ?? 0) };
    default:
      return null;
  }
}

function criterion(type: CriterionType, config: CriteriaConfig, operator: "AND" | "OR"): CriterionNode {
  return { kind: "criterion", id: generateId(), type, config, operator, exclude: false, enabled: true };
}

function textCriterion(description: string, operator: "AND" | "OR"): CriterionNode {
  return criterion("text", { description }, operator);
}

const AGE_YEARS = ["années", "annees", "ans", "an", "years", "year"];
const LOS_UNITS: Record<string, { unit: "hours" | "days"; factor: number }> = {
  heures: { unit: "hours", factor: 1 },
  hours: { unit: "hours", factor: 1 },
  jours: { unit: "days", factor: 1 },
  days: { unit: "days", factor: 1 },
  semaines: { unit: "days", factor: 7 },
  weeks: { unit: "days", factor: 7 },
};

function convertCriterion(c: unknown, operator: "AND" | "OR"): CriterionNode | null {
  if (typeof c === "string") return c.trim() ? textCriterion(c.trim(), operator) : null;
  if (!isObj(c)) return null;
  const unit = str(c.unit).trim().toLowerCase();
  switch (c.type) {
    case "age": {
      const b = AGE_YEARS.includes(unit) ? bounds(c) : null;
      return b ? criterion("age", { ageReference: "admission", ...b }, operator) : textCriterion(legacyCriterionText(c), operator);
    }
    case "los": {
      const u = LOS_UNITS[unit];
      const b = u ? bounds(c, u.factor) : null;
      return b && u
        ? criterion("duration", { durationLevel: "visit", durationUnit: u.unit, minDays: b.min, maxDays: b.max }, operator)
        : textCriterion(legacyCriterionText(c), operator);
    }
    case "unit": {
      const service = str(c.service).trim();
      if (!service) return null;
      // "Autre" was the old list's catch-all, not the name of a unit.
      if (service === "Autre") return textCriterion(legacyCriterionText(c), operator);
      return criterion("care_site", { careSiteLevel: "visit_detail", items: [{ id: generateId(), label: service }] }, operator);
    }
    case "custom": {
      const text = str(c.text).trim();
      return text ? textCriterion(text, operator) : null;
    }
    default: {
      const text = legacyCriterionText(c).trim();
      return text ? textCriterion(text, operator) : null;
    }
  }
}

function convertCriteria(legacy: LegacyState, t: T): CriteriaGroupNode {
  const group = (label: string, operator: "AND" | "OR", items: unknown[], exclude: boolean): CriteriaGroupNode | null => {
    const children = items.map((c) => convertCriterion(c, operator)).filter((c): c is CriterionNode => c !== null);
    if (children.length === 0) return null;
    return { kind: "group", id: generateId(), label, operator, children, exclude, enabled: true };
  };
  // Non-inclusion: excluded when any one applies, NOT (A OR B OR …).
  const children = [
    group(t("sd.criteria.inclusion"), "AND", legacy.inclusion, false),
    group(t("sd.criteria.nonInclusion"), "OR", legacy.exclusion, true),
  ].filter((g): g is CriteriaGroupNode => g !== null);
  return { kind: "group", id: generateId(), operator: "AND", children, exclude: false, enabled: true };
}

// ── Objectives ──

function convertObjectives(legacy: LegacyState, t: T, fallback: string[]): { secondaryObjectives: string[]; secondaryEndpoints: string[] } {
  const secondaryObjectives: string[] = [];
  const secondaryEndpoints: string[] = [];
  const endpointText = (e: unknown) => (isObj(e) ? str(e.description) || str(e.name) : str(e)).trim();
  for (const o of legacy.secondaryObjectives) {
    if (!isObj(o)) {
      if (str(o).trim()) secondaryObjectives.push(str(o).trim());
      continue;
    }
    const text = (str(o.objective) || str(o.name) || str(o.description)).trim();
    if (text) secondaryObjectives.push(text);
    // Earlier versions nested the endpoints, each with its planned analysis, under the objective.
    for (const e of arr(o.endpoints)) {
      const name = endpointText(e);
      if (name) secondaryEndpoints.push(name);
      if (isObj(e) && (!isEmpty(e.analysisType) || !isEmpty(e.analysisConfig))) {
        const type = legacyLabel(t, "sd.legacyImport.analysisType", LEGACY_ANALYSIS_TYPES, str(e.analysisType));
        const config = isEmpty(e.analysisConfig) ? "" : ` (${show(e.analysisConfig)})`;
        fallback.push(`${fill(t("sd.legacyImport.endpointAnalysis"), { name: name || "…" })}${t("sd.report.colon")}${type}${config}`);
      }
    }
  }
  for (const e of legacy.secondaryEndpoints) {
    const name = endpointText(e);
    if (name) secondaryEndpoints.push(name);
  }
  return { secondaryObjectives, secondaryEndpoints };
}

// ── Protocol ──

/** The language `t` writes in: English when it gives the English label, else French (the previous version's only language). */
function labelsLanguage(t: T): "fr" | "en" {
  const key = "sd.legacyImport.sectionTitle";
  return t(key) === getStudyDesignerLabels("en")[key] && t(key) !== getStudyDesignerLabels("fr")[key] ? "en" : "fr";
}

const METADATA_KEYS = [
  "title", "acronym", "description", "statistical_unit", "sample_size", "primary_objective",
  "primary_endpoint", "primary_analysis_type", "main_hypothesis",
];

/**
 * A protocol from a file of the previous Study Designer (`isLegacyStudyFile`): new
 * id and lineage, every section filled. `t` gives the labels of the structure it
 * adds (criteria group names, the README's part for what found no place, notes); the old file's own text
 * is kept as written.
 */
export function legacyToProtocol(data: unknown, t: T): StudyProtocol {
  const legacy = normalize(isObj(data) ? data : {});
  const meta = legacy.metadata;
  const colon = t("sd.report.colon");
  const fallback: string[] = [];

  const acronym = str(meta.acronym).trim();
  const title = str(meta.title).trim();
  const protocol = createDefaultProtocol(acronym || title);
  protocol.generalInfo.acronym = acronym;
  protocol.generalInfo.title = title;
  protocol.context.content = str(meta.description).trim();
  protocol.objectives.primaryObjective = str(meta.primary_objective).trim();
  protocol.objectives.primaryEndpoint = str(meta.primary_endpoint).trim();
  protocol.sampleSize.content = str(meta.sample_size).trim();

  // The old statistical unit was free text; only "patient" means the same thing here.
  const unit = str(meta.statistical_unit).trim();
  if (/^patients?$/i.test(unit)) protocol.statisticalUnit = "patient";
  else if (unit) fallback.push(`${t("sd.criteria.statisticalUnit")}${colon}${unit}`);
  const hypothesis = str(meta.main_hypothesis).trim();
  if (hypothesis) fallback.push(`${t("sd.legacyImport.mainHypothesis")}${colon}${hypothesis}`);

  protocol.criteria = convertCriteria(legacy, t);

  const { anchors, oldIds } = convertAnchors(legacy.anchors);
  protocol.anchors = anchors;
  const oldAnchorNames = (ref: string) => {
    const a = /^\d+$/.test(ref) ? legacy.anchors[Number(ref)] : undefined;
    return isObj(a) && str(a.name) ? str(a.name) : ref;
  };
  const { variables, toCheck } = convertVariables(legacy.variables, anchors, oldIds, oldAnchorNames, t);
  protocol.variables = variables.filter((v): v is VariableDefinition => v !== null).map((v, order) => ({ ...v, order }));
  if (toCheck.length) fallback.push(`${t("sd.legacyImport.variablesToCheck")}${colon}${toCheck.join(", ")}`);

  const analyses: AnalysisItem[] = [];
  const primaryType = str(meta.primary_analysis_type).trim();
  if (primaryType) {
    analyses.push(convertAnalysis(readAnalysis({ ...legacy.primaryAnalysisConfig, type: primaryType }), variables, 0, "primary", t));
  } else if (!isEmpty(legacy.primaryAnalysisConfig)) {
    fallback.push(`${t("sd.legacyImport.primaryAnalysis")}${colon}${show(legacy.primaryAnalysisConfig)}`);
  }
  for (const a of legacy.analyses) {
    if (isObj(a)) analyses.push(convertAnalysis(readAnalysis(a), variables, analyses.length, "", t));
  }
  protocol.analysis.analyses = analyses;

  const objectives = convertObjectives(legacy, t, fallback);
  protocol.objectives.secondaryObjectives = objectives.secondaryObjectives;
  protocol.objectives.secondaryEndpoints = objectives.secondaryEndpoints;

  fallback.push(...leftovers(meta, METADATA_KEYS));
  fallback.push(...legacy.extra.map(([k, v]) => `${k}${colon}${show(v)}`));
  // What found no place, in the README of the language it is written in (that of `t`).
  if (fallback.length) {
    protocol.readme = { [labelsLanguage(t)]: joinParagraphs(`## ${t("sd.legacyImport.sectionTitle")}`, t("sd.legacyImport.sectionIntro"), fallback.map((line) => `- ${line.replace(/\n+/g, " ")}`).join("\n")) };
  }
  return protocol;
}
