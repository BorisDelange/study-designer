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

type T = (key: string) => string;
type Obj = Record<string, unknown>;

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

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === "" || v === false) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.every(isEmpty);
  if (isObj(v)) return Object.values(v).every(isEmpty);
  return false;
}

function show(v: unknown): string {
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** The non-empty keys of `o` outside `known`, as "key: value" lines. */
function leftovers(o: Obj, known: string[]): string[] {
  return Object.entries(o)
    .filter(([k, v]) => !known.includes(k) && !isEmpty(v))
    .map(([k, v]) => `${k}: ${show(v)}`);
}

function joinParagraphs(...parts: (string | undefined)[]): string {
  return parts.filter((p) => p && p.trim()).join("\n\n");
}

function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), template);
}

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

// ── Anchors ──

function convertAnchors(items: unknown[]): { anchors: TemporalAnchor[]; oldIds: string[] } {
  const anchors: TemporalAnchor[] = [];
  const oldIds: string[] = [];
  items.forEach((a) => {
    const o = isObj(a) ? a : { name: str(a) };
    const name = str(o.name).trim();
    const description = joinParagraphs(str(o.description), leftovers(o, ["name", "description", "id"]).join("\n"));
    if (!name && !description) return;
    anchors.push({ id: generateId(), name, description, type: "text", order: anchors.length });
    oldIds.push(str(o.id));
  });
  return { anchors, oldIds };
}

// ── Variables ──

type WindowUnit = VariableDefinition["timeWindowUnit"];
const WINDOW_UNITS: WindowUnit[] = ["hours", "days", "weeks", "months", "years"];
const TO_HOURS: Record<string, number> = { seconds: 1 / 3600, minutes: 1 / 60, hours: 1, days: 24 };

type Side = { value: number; unit: string } | "unbounded" | null;

/** "-24 hours", "+0 days", "-∞" (no limit). Start values count back from the anchor. */
function parseSide(s: string, isStart: boolean): Side | "invalid" {
  const text = s.trim();
  if (!text) return null;
  if (/^[+-]?\s*(∞|inf(inity)?)$/i.test(text)) return "unbounded";
  const m = text.match(/^([+-]?)\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)$/);
  if (!m) return "invalid";
  const magnitude = Number(m[2].replace(",", "."));
  const unit = m[3].toLowerCase().replace(/^(second|minute|hour|day|week|month|year)$/, "$1s");
  // The window's start is stored as a length before the anchor, its end as a length after it.
  const sign = isStart ? (m[1] === "+" ? -1 : 1) : (m[1] === "-" ? -1 : 1);
  return { value: sign * magnitude || 0, unit };
}

interface WindowResult {
  start?: number;
  end?: number;
  unit: WindowUnit;
  /** True when the window could not be expressed in one supported unit. */
  lost: boolean;
  converted: boolean;
}

function convertWindow(startText: string, endText: string): WindowResult {
  const start = parseSide(startText, true);
  const end = parseSide(endText, false);
  if (start === "invalid" || end === "invalid") return { unit: "hours", lost: true, converted: false };
  const finite = [start, end].filter((s): s is { value: number; unit: string } => s !== null && s !== "unbounded");
  const units = [...new Set(finite.map((s) => s.unit))];
  const value = (s: Side, f: (x: { value: number; unit: string }) => number) => (s === null || s === "unbounded" ? undefined : f(s));
  if (units.length === 0) return { unit: "hours", lost: false, converted: false };
  if (units.length === 1 && (WINDOW_UNITS as string[]).includes(units[0])) {
    return { start: value(start, (s) => s.value), end: value(end, (s) => s.value), unit: units[0] as WindowUnit, lost: false, converted: false };
  }
  if (units.every((u) => u in TO_HOURS)) {
    const toHours = (s: { value: number; unit: string }) => Math.round(s.value * TO_HOURS[s.unit] * 1e6) / 1e6;
    return { start: value(start, toHours), end: value(end, toHours), unit: "hours", lost: false, converted: true };
  }
  if (units.every((u) => u === "months" || u === "years")) {
    const toMonths = (s: { value: number; unit: string }) => (s.unit === "years" ? s.value * 12 : s.value);
    return { start: value(start, toMonths), end: value(end, toMonths), unit: "months", lost: false, converted: true };
  }
  return { unit: "hours", lost: true, converted: false };
}

const AGGREGATES: Record<string, AggregateFunction> = {
  first: "first", last: "last", min: "min", max: "max", mean: "mean", median: "median",
  count: "count", sum: "sum", any: "presence",
};

function toSqlId(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

const VARIABLE_KEYS = [
  "variable_name", "description", "concept_id", "concept_name", "concept_category",
  "time_window_start", "time_window_end", "time_anchor", "aggregate_function", "unit_concept_name",
];

function resolveAnchor(ref: string, anchors: TemporalAnchor[], oldIds: string[]): string | undefined {
  if (/^\d+$/.test(ref) && anchors[Number(ref)]) return anchors[Number(ref)].id;
  const byId = oldIds.indexOf(ref);
  if (ref && byId >= 0) return anchors[byId].id;
  return anchors.find((a) => ref && a.name === ref)?.id;
}

function convertVariables(
  items: unknown[],
  anchors: TemporalAnchor[],
  oldIds: string[],
  oldAnchorNames: (ref: string) => string,
  t: T,
): { variables: (VariableDefinition | null)[]; toCheck: string[] } {
  const toCheck: string[] = [];
  const variables = items.map((item, order): VariableDefinition | null => {
    if (!isObj(item)) return null;
    const name = str(item.variable_name).trim();
    const notes: string[] = [];

    const conceptName = str(item.concept_name).trim();
    const conceptCategory = str(item.concept_category).trim();
    const conceptId = str(item.concept_id).trim();
    if (conceptName || conceptId) {
      const what = [conceptName, conceptCategory && `(${conceptCategory})`].filter(Boolean).join(" ");
      const id = conceptId ? fill(t("sd.legacyImport.conceptId"), { id: conceptId }) : "";
      notes.push(`${t("sd.legacyImport.concept")}${t("sd.report.colon")}${[what, id].filter(Boolean).join(", ")}.`);
    }

    const startText = str(item.time_window_start);
    const endText = str(item.time_window_end);
    const w = convertWindow(startText, endText);
    if (w.lost || w.converted) {
      notes.push(fill(t(w.lost ? "sd.legacyImport.windowLost" : "sd.legacyImport.window"), { start: startText || "…", end: endText || "…" }));
    }

    const anchorRef = str(item.time_anchor).trim();
    const temporalAnchor = anchorRef ? resolveAnchor(anchorRef, anchors, oldIds) : undefined;
    if (anchorRef && !temporalAnchor) notes.push(fill(t("sd.legacyImport.anchorMissing"), { anchor: oldAnchorNames(anchorRef) }));

    const aggText = str(item.aggregate_function).trim();
    const aggregateFunction = AGGREGATES[aggText.toLowerCase()] ?? "";
    if (aggText && !aggregateFunction) notes.push(fill(t("sd.legacyImport.aggregate"), { value: aggText }));

    notes.push(...leftovers(item, VARIABLE_KEYS));
    if (w.lost || (anchorRef && !temporalAnchor) || (aggText && !aggregateFunction)) toCheck.push(name || `#${order + 1}`);

    return {
      id: generateId(),
      name,
      sqlId: toSqlId(name) || undefined,
      description: joinParagraphs(str(item.description).trim(), notes.join("\n")),
      role: "descriptor",
      dataType: "",
      variableType: "concept_set",
      excludedConceptIds: [],
      temporalAnchor: temporalAnchor ?? "",
      timeWindowStart: w.start,
      timeWindowEnd: w.end,
      timeWindowUnit: w.unit,
      aggregateFunction,
      unit: str(item.unit_concept_name).trim(),
      order,
    };
  });
  return { variables, toCheck };
}

// ── Analyses ──

const LEGACY_ANALYSIS_TYPES = [
  "descriptive", "correlation", "prediction_classification", "prediction_regression",
  "survival_km", "survival_cox", "comparison_continuous", "comparison_categorical",
  "regression_linear", "regression_logistic", "other",
];
const LEGACY_ALGORITHMS = [
  "logistic_regression", "random_forest", "xgboost", "lightgbm", "neural_network", "svm", "knn",
  "linear_regression", "random_forest_reg", "xgboost_reg", "lightgbm_reg", "neural_network_reg",
];

/** Old types whose variables fit the current type's fields one for one. */
const DIRECT_TYPES: Record<string, AnalysisType> = {
  descriptive: "table_1", regression_linear: "linear_regression",
  regression_logistic: "logistic_regression", survival_km: "kaplan_meier",
  survival_cox: "cox_regression",
};
/** A prediction model with a single algorithm is that algorithm's analysis. */
const ALGORITHM_TYPES: Record<string, AnalysisType> = {
  logistic_regression: "logistic_regression", linear_regression: "linear_regression",
  random_forest: "random_forest", random_forest_reg: "random_forest", xgboost: "xgboost",
  xgboost_reg: "xgboost", neural_network: "neural_network", neural_network_reg: "neural_network",
};

function legacyLabel(t: T, prefix: string, known: string[], value: string): string {
  return known.includes(value) ? t(`${prefix}.${value}`) : value;
}

interface OldAnalysis {
  type: string;
  name: string;
  outcome: number | null;
  time: number | null;
  group: number | null;
  features: number[];
  algorithms: string[];
  description: string;
}

function readAnalysis(a: Obj): OldAnalysis {
  const index = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  return {
    type: str(a.type),
    name: str(a.name).trim(),
    outcome: index(a.outcomeVariable),
    time: index(a.timeVariable),
    group: index(a.groupByVariable),
    features: arr(a.featureVariables ?? a.selectedVariables).map(index).filter((i): i is number => i !== null),
    algorithms: arr(a.algorithms ?? a.selectedAlgorithms).map(str).filter(Boolean),
    description: str(a.customDescription).trim(),
  };
}

function convertAnalysis(
  old: OldAnalysis,
  variables: (VariableDefinition | null)[],
  order: number,
  endpointType: AnalysisItem["endpointType"],
  t: T,
): AnalysisItem {
  const typeLabel = legacyLabel(t, "sd.legacyImport.analysisType", LEGACY_ANALYSIS_TYPES, old.type);
  const single = old.algorithms.length === 1 ? ALGORITHM_TYPES[old.algorithms[0]] : undefined;
  const type: AnalysisType = DIRECT_TYPES[old.type] ?? (old.type.startsWith("prediction_") && single ? single : "other");
  const id = (i: number | null) => (i === null ? undefined : variables[i]?.id);
  const ids = (list: number[]) => list.map((i) => variables[i]?.id).filter((v): v is string => !!v);
  const names = (list: (number | null)[]) =>
    list.filter((i): i is number => i !== null).map((i) => variables[i]?.name || `#${i + 1}`).join(", ");

  const item: AnalysisItem = {
    id: generateId(),
    type,
    name: old.name || typeLabel,
    description: "",
    outcomeVariableId: "",
    exposureVariableIds: [],
    covariateVariableIds: [],
    endpointType,
    order,
  };
  const placed = new Set<string>();
  if (type === "table_1") {
    item.variableIds = ids(old.features);
    item.groupVariableId = id(old.group);
    placed.add("features").add("group");
  } else if (type !== "other") {
    item.outcomeVariableId = id(old.outcome) ?? "";
    placed.add("outcome");
    if (type === "kaplan_meier") {
      item.groupVariableId = id(old.group);
      placed.add("group");
    } else {
      item.covariateVariableIds = ids(old.features);
      placed.add("features");
    }
    if (type === "cox_regression") {
      item.timeVariableId = id(old.time);
      placed.add("time");
    }
    if (single) placed.add("algorithms");
  }

  const lines = [`${t("sd.legacyImport.analysisTypeLabel")}${t("sd.report.colon")}${typeLabel}`];
  const unplaced: [string, string, string][] = [
    ["outcome", "sd.analysis.outcome", names([old.outcome])],
    ["time", "sd.analysis.timeVariable", names([old.time])],
    ["group", "sd.analysis.groupVariable", names([old.group])],
    ["features", "sd.legacyImport.features", names(old.features)],
    ["algorithms", "sd.legacyImport.algorithms", old.algorithms.map((a) => legacyLabel(t, "sd.legacyImport.algorithm", LEGACY_ALGORITHMS, a)).join(", ")],
  ];
  for (const [key, label, value] of unplaced) {
    if (!placed.has(key) && value) lines.push(`${t(label)}${t("sd.report.colon")}${value}`);
  }
  item.description = joinParagraphs(old.description, lines.join("\n"));
  return item;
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

const METADATA_KEYS = [
  "title", "acronym", "description", "statistical_unit", "sample_size", "primary_objective",
  "primary_endpoint", "primary_analysis_type", "main_hypothesis",
];

/**
 * A protocol from a file of the previous Study Designer (`isLegacyStudyFile`): new
 * id and lineage, every section filled. `t` gives the labels of the structure it
 * adds (criteria group names, the custom section, notes); the old file's own text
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
  if (fallback.length) {
    protocol.customSections = [
      {
        id: generateId(),
        title: t("sd.legacyImport.sectionTitle"),
        content: joinParagraphs(t("sd.legacyImport.sectionIntro"), fallback.map((line) => `- ${line.replace(/\n+/g, " ")}`).join("\n")),
        order: 0,
      },
    ];
  }
  return protocol;
}
