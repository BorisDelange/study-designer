import type { AggregateFunction, AnalysisItem, AnalysisType, TemporalAnchor, VariableDefinition } from "./types";
import { generateId } from "./defaults";

/**
 * The parts of a file of the previous Study Designer read item by item (`legacy-import.ts`): its
 * anchors, variables and analyses, and the helpers the whole reading shares.
 */

export type T = (key: string) => string;
export type Obj = Record<string, unknown>;

export function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === "" || v === false) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.every(isEmpty);
  if (isObj(v)) return Object.values(v).every(isEmpty);
  return false;
}

export function show(v: unknown): string {
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** The non-empty keys of `o` outside `known`, as "key: value" lines. */
export function leftovers(o: Obj, known: string[]): string[] {
  return Object.entries(o)
    .filter(([k, v]) => !known.includes(k) && !isEmpty(v))
    .map(([k, v]) => `${k}: ${show(v)}`);
}

export function joinParagraphs(...parts: (string | undefined)[]): string {
  return parts.filter((p) => p && p.trim()).join("\n\n");
}

export function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), template);
}

// ── Anchors ──

export function convertAnchors(items: unknown[]): { anchors: TemporalAnchor[]; oldIds: string[] } {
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

export function convertVariables(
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

export const LEGACY_ANALYSIS_TYPES = [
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

export function legacyLabel(t: T, prefix: string, known: string[], value: string): string {
  return known.includes(value) ? t(`${prefix}.${value}`) : value;
}

export interface OldAnalysis {
  type: string;
  name: string;
  outcome: number | null;
  time: number | null;
  group: number | null;
  features: number[];
  algorithms: string[];
  description: string;
}

export function readAnalysis(a: Obj): OldAnalysis {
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

export function convertAnalysis(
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

