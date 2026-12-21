/**
 * The data collection table: the protocol's own columns (identifiers, dates), then one
 * column per variable. The Data collection page previews it and the Excel export writes it,
 * both from `dataCollectionTableColumns`, so the two always agree.
 */
import { localizedLabel } from "./localized-labels";
import { getConceptSetName } from "./concept-sets";
import { createDefaultDataCollection, generateId } from "./defaults";
import { windowText } from "./report/anchor-timeline";
import type {
  ConceptSet,
  DataCollectionBuiltIn,
  DataCollectionColumn,
  DataCollectionColumnKind,
  DataCollectionSection,
  StudyProtocol,
  TemporalAnchor,
  VariableDefinition,
} from "./types";
import { MAX_IDENTIFIER_LENGTH, isSqlReservedWord } from "./sql-text";

export const DATA_COLLECTION_KINDS: readonly DataCollectionColumnKind[] = [
  "patient_id",
  "visit_id",
  "visit_detail_id",
  "date",
  "datetime",
  "other",
];

const BUILT_INS: readonly DataCollectionBuiltIn[] = [
  "patientId",
  "visitId",
  "visitDetailId",
  "birthDate",
  "admissionDatetime",
  "dischargeDatetime",
  "unitAdmissionDatetime",
  "unitDischargeDatetime",
];

/** The kinds the example rows fill, coarsest first. */
export const IDENTIFIER_KINDS: readonly DataCollectionColumnKind[] = ["patient_id", "visit_id", "visit_detail_id"];

export function isIdentifierKind(kind: DataCollectionColumnKind | "variable"): boolean {
  return (IDENTIFIER_KINDS as readonly string[]).includes(kind);
}

/** A free name as a column identifier: "Fréquence cardiaque" → "frequence_cardiaque". */
export function toSqlId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/**
 * What is wrong with a variable's identifier, or null. It heads the variable's column in
 * the data collection table, so it follows `validateColumnName`, against the other
 * variables' identifiers (their own, or the one their name gives).
 */
export function variableIdError(id: string, variables: { id: string; sqlId?: string; name: string }[], selfId?: string): ColumnNameError | null {
  return validateColumnName(id, variables.filter((v) => v.id !== selfId).map((v) => v.sqlId || toSqlId(v.name)));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * The section as a protocol file holds it, made safe to use: a protocol saved before the
 * section (or a file without it) gets the default columns; a column missing a field gets an
 * empty one, an unknown kind becomes "other". An empty list stays empty: the user removed
 * every column.
 */
export function normalizeDataCollection(raw: unknown): DataCollectionSection {
  if (!isPlainObject(raw) || !Array.isArray(raw.columns)) return createDefaultDataCollection();
  const columns: DataCollectionColumn[] = [];
  for (const c of raw.columns) {
    if (!isPlainObject(c)) continue;
    const col: DataCollectionColumn = {
      id: typeof c.id === "string" && c.id ? c.id : generateId(),
      name: typeof c.name === "string" ? c.name : "",
      label: typeof c.label === "string" ? c.label : "",
      kind: (DATA_COLLECTION_KINDS as readonly unknown[]).includes(c.kind) ? (c.kind as DataCollectionColumnKind) : "other",
    };
    if ((BUILT_INS as readonly unknown[]).includes(c.builtIn)) col.builtIn = c.builtIn as DataCollectionBuiltIn;
    columns.push(col);
  }
  return { ...raw, columns };
}

/** The label shown for a column: the user's, else a built-in column's translated one, else its name. */
export function dataCollectionColumnLabel(col: DataCollectionColumn, t: (key: string) => string): string {
  const own = col.label.trim();
  if (own) return own;
  if (col.builtIn) return t(defaultLabelKey(col.builtIn));
  return col.name;
}

export function defaultLabelKey(builtIn: DataCollectionBuiltIn): string {
  return `sd.dataCollection.col.${builtIn}`;
}

export type ColumnNameError = "empty" | "invalid" | "reserved" | "tooLong" | "duplicate";

const SQL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Whether `name` can head a column: a plain SQL identifier (letters, digits, underscores, not
 * starting with a digit), not already used. Unquoted SQL identifiers ignore case, so neither
 * does the comparison. It also names the variable's part of the wide SQL, so not a reserved
 * word of PostgreSQL nor `cohort` (the cohort view), and at most 63 characters (PostgreSQL
 * cuts longer names).
 */
export function validateColumnName(name: string, takenNames: readonly string[]): ColumnNameError | null {
  const n = name.trim();
  if (!n) return "empty";
  if (!SQL_IDENTIFIER.test(n)) return "invalid";
  if (isSqlReservedWord(n) || n.toLowerCase() === "cohort") return "reserved";
  if (n.length > MAX_IDENTIFIER_LENGTH) return "tooLong";
  const lower = n.toLowerCase();
  if (takenNames.some((other) => other.trim().toLowerCase() === lower)) return "duplicate";
  return null;
}

/** One column of the data collection table, as the preview and the Excel sheet show it. */
export interface DataCollectionTableColumn {
  /** Unique within the table. */
  key: string;
  /** The header: an SQL-style identifier. */
  name: string;
  /** What the column holds, in words. */
  label: string;
  kind: DataCollectionColumnKind | "variable";
  /**
   * A variable's four dimensions, as the preview's header tooltip lists them: what is
   * measured (its concept set, or what it computes), its temporal anchor, its time window
   * and its aggregation. Absent for the protocol's own columns.
   */
  details?: { label: string; value: string }[];
}

/**
 * A variable's four dimensions, each "—" when not set. Its concept set is named in the page's
 * language when the protocol still holds it (`conceptSets`), else by the name kept with the variable.
 */
export function variableDimensions(
  v: VariableDefinition,
  anchors: TemporalAnchor[],
  t: (key: string) => string,
  locale = "fr",
  conceptSets: ConceptSet[] = [],
): { label: string; value: string }[] {
  const set = v.conceptSetId ? conceptSets.find((c) => c.id === v.conceptSetId) : undefined;
  const setName = (set && getConceptSetName(set, locale)) || v.conceptSetName;
  const what = v.variableType === "computed"
    ? { label: t("sd.variables.computedKind"), value: v.computedKind ? t(`sd.variables.computedKind.${v.computedKind}`) : "—" }
    : { label: t("sd.variables.conceptSet"), value: setName || "—" };
  const found = anchors.find((a) => a.id === v.temporalAnchor);
  const anchor = v.temporalAnchor ? (found && localizedLabel(found, "name", locale)) || v.temporalAnchor : "";
  return [
    what,
    { label: t("sd.variables.temporalAnchor"), value: anchor || "—" },
    { label: t("sd.variables.timeWindow"), value: windowText(v, t) || "—" },
    { label: t("sd.variables.aggregateFunction"), value: v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : "—" },
  ];
}

/**
 * The table's columns: the protocol's own columns in their order (those without a name are
 * left out), then one per variable in the variables' order, headed by its identifier.
 */
export function dataCollectionTableColumns(protocol: StudyProtocol, t: (key: string) => string, locale = "fr"): DataCollectionTableColumn[] {
  const own = (protocol.dataCollection?.columns ?? [])
    .filter((c) => c.name.trim())
    .map<DataCollectionTableColumn>((c) => ({
      key: `col:${c.id}`,
      name: c.name.trim(),
      label: dataCollectionColumnLabel(c, t),
      kind: c.kind,
    }));
  const vars = [...protocol.variables]
    .sort((a, b) => a.order - b.order)
    .map<DataCollectionTableColumn>((v) => ({
      key: `var:${v.id}`,
      name: (v.sqlId || toSqlId(v.name)).trim(),
      label: localizedLabel(v, "name", locale),
      kind: "variable",
      details: variableDimensions(v, protocol.anchors ?? [], t, locale, protocol.conceptSets),
    }))
    .filter((c) => c.name);
  return [...own, ...vars];
}

export const EXAMPLE_ROW_COUNT = 15;

/** The first id of each level in the example rows: 4, 5 and 6 digits, so the levels read apart. */
export const FIRST_EXAMPLE_IDS = { patient_id: 1001, visit_id: 20001, visit_detail_id: 300001 } as const;

/** Repeating patterns of hospitalizations per patient and unit stays per hospitalization. */
const VISITS_PER_PATIENT = [2, 1, 3, 1, 1, 2];
const STAYS_PER_VISIT = [1, 2, 1, 3, 1, 1, 2];

export interface ExampleRow {
  index: number;
  /** By column key; only identifier columns have a value. */
  values: Record<string, number | null>;
}

/**
 * Made-up rows to show what the table will look like: sequential ids in the identifier
 * columns, where a patient has one or several hospitalizations and a hospitalization one or
 * several unit stays; every other cell empty. One row per item of the finest identifier the
 * table has (a unit stay, else a hospitalization, else a patient). The same input always gives
 * the same rows.
 */
export function buildExampleRows(columns: readonly DataCollectionTableColumn[], count = EXAMPLE_ROW_COUNT): ExampleRow[] {
  const kinds = new Set(columns.map((c) => c.kind));
  const grain = [...IDENTIFIER_KINDS].reverse().find((k) => kinds.has(k));

  const ids: Array<Record<string, number>> = [];
  let visit = 0;
  let stay = 0;
  for (let p = 0; ids.length < count; p++) {
    const patientId = FIRST_EXAMPLE_IDS.patient_id + p;
    if (grain !== "visit_id" && grain !== "visit_detail_id") {
      ids.push({ patient_id: patientId });
      continue;
    }
    for (let v = 0; v < VISITS_PER_PATIENT[p % VISITS_PER_PATIENT.length] && ids.length < count; v++, visit++) {
      const visitId = FIRST_EXAMPLE_IDS.visit_id + visit;
      if (grain === "visit_id") {
        ids.push({ patient_id: patientId, visit_id: visitId });
        continue;
      }
      for (let d = 0; d < STAYS_PER_VISIT[visit % STAYS_PER_VISIT.length] && ids.length < count; d++, stay++) {
        ids.push({ patient_id: patientId, visit_id: visitId, visit_detail_id: FIRST_EXAMPLE_IDS.visit_detail_id + stay });
      }
    }
  }

  return ids.map((rowIds, index) => ({
    index,
    values: Object.fromEntries(columns.map((c) => [c.key, isIdentifierKind(c.kind) ? (rowIds[c.kind] ?? null) : null])),
  }));
}
