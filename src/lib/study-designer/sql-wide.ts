import type { StatisticalUnit, TemporalAnchor, VariableDefinition, ConceptSet, SchemaMapping } from "./types";
import { bareTable } from "./linkr-schema";
import { toSqlId } from "./data-collection";
import { sqlIdent, sqlInt, sqlLineComment, sqlString, sqlTable, uniqueSqlName } from "./sql-text";
import type { SqlMeta, Ctx } from "./sql-context";
import { buildHeaderComment, nest, makeCtx, atVisitLevel, atStayLevel, unitKeys, col, timeOf, dayOf, ageExpr } from "./sql-context";

/**
 * The wide script: one row per cohort row (patient, hospitalization or unit stay), one column
 * per variable, each computed in its CTE grouped by the cohort's keys. Contract and OMOP
 * assumptions: `sql-builder.ts`.
 */

// ── Wide-format SQL from variables ──

const INTERVAL_UNITS = new Set(["hours", "days", "weeks", "months", "years"]);

interface AnchorSql {
  joins: string[];
  /** The anchor's time (a timestamp). */
  at: string;
  /** One anchor per cohort row (else one per hospitalization, stay or event, aggregated). */
  single: boolean;
}

/** The cohort row's scope: the patient, or its hospitalization at a visit level or finer. */
function scopeConds(ctx: Ctx, patient: string, visit: string | null): string[] {
  const conds = [`${patient} = cohort.patient_id`];
  if (atVisitLevel(ctx.unit) && visit) conds.push(`${visit} = cohort.visit_id`);
  return conds;
}

function lateral(fn: "MIN" | "MAX", at: string, from: string, conds: string[]): string[] {
  return [
    `LEFT JOIN LATERAL (`,
    `    SELECT ${fn}(${at}) AS anchor_datetime`,
    `    FROM ${from}`,
    `    WHERE ${conds.join("\n        AND ")}`,
    `) a ON TRUE`,
  ];
}

/**
 * The anchor, within the cohort row: in a cohort of hospitalizations (or finer) a
 * hospitalization anchor is the row's own; first, last or each choose among the patient's
 * hospitalizations, the row's unit stays, or the events of the row's scope.
 */
function resolveAnchor(anchor: TemporalAnchor | undefined, ctx: Ctx, notes: string[], forceSingle = false): AnchorSql | null {
  if (!anchor) return null;
  const { schema } = ctx;
  const vt = schema.visitTable;
  const name = anchor.name || anchor.type;
  let occ = anchor.type === "variable_event" ? anchor.variableEventConfig?.occurrence : anchor.visitConfig?.occurrence;
  occ = occ || "first";
  const vc = anchor.visitConfig;
  const visitFilters = (alias: string, conceptColumn: string, careSite: string | null): string[] => {
    const out: string[] = [];
    if (vc?.visitConceptId) {
      const id = sqlInt(vc.visitConceptId);
      if (!id) notes.push(`anchor "${name}": visit concept "${vc.visitConceptId}" left out (invalid id)`);
      else if (!ctx.omop) notes.push(`anchor "${name}": the visit concept filter needs OMOP's tables, not applied`);
      else out.push(`${alias}.${conceptColumn} = ${id}`);
    }
    const sites = (vc?.careSiteNames ?? []).map((s) => s.trim()).filter(Boolean);
    if (sites.length > 0) {
      if (!ctx.omop || !careSite) notes.push(`anchor "${name}": the care site filter needs OMOP's care_site table and a care site column, not applied`);
      else out.push(`${careSite} IN (\n    SELECT cs.care_site_id\n    FROM ${ctx.cdm}care_site cs\n    WHERE cs.care_site_name IN (${sites.map(sqlString).join(", ")})\n)`);
    }
    return out;
  };
  if (forceSingle && occ === "each") occ = "first";

  switch (anchor.type) {
    case "admission":
    case "discharge": {
      if (!vt.table || !vt.idColumn || !vt.patientIdColumn || !vt.startDateColumn) {
        notes.push(`anchor "${name}": no visit table mapped`);
        return null;
      }
      const dateCol = anchor.type === "admission" ? vt.startDateColumn : vt.endDateColumn || vt.startDateColumn;
      const at = timeOf("a_v", vt.table, dateCol);
      const filters = visitFilters("a_v", "visit_concept_id", vt.careSiteColumn ? col("a_v", vt.careSiteColumn) : null);
      if (atVisitLevel(ctx.unit)) {
        const on = [`${col("a_v", vt.idColumn)} = cohort.visit_id`, ...filters];
        return { joins: [`INNER JOIN ${sqlTable(vt.table)} a_v`, `    ON ${on.map((c) => nest(c, "    ")).join("\n    AND ")}`], at, single: true };
      }
      const conds = [`${col("a_v", vt.patientIdColumn)} = cohort.patient_id`, ...filters].map((c) => nest(c, "        "));
      if (occ === "each") {
        return { joins: [`INNER JOIN ${sqlTable(vt.table)} a_v`, `    ON ${conds.map((c) => nest(c, "    ")).join("\n    AND ")}`], at, single: false };
      }
      return { joins: lateral(occ === "last" ? "MAX" : "MIN", at, `${sqlTable(vt.table)} a_v`, conds), at: "a.anchor_datetime", single: true };
    }

    case "unit_admission":
    case "unit_discharge": {
      if (!ctx.omop) {
        notes.push(`anchor "${name}": unit stays need OMOP's visit_detail table`);
        return null;
      }
      const at = timeOf("a_vd", "visit_detail", anchor.type === "unit_admission" ? "visit_detail_start_date" : "visit_detail_end_date");
      const filters = visitFilters("a_vd", "visit_detail_concept_id", "a_vd.care_site_id");
      const from = `${ctx.cdm}visit_detail a_vd`;
      if (atStayLevel(ctx.unit)) {
        const on = ["a_vd.visit_detail_id = cohort.visit_detail_id", ...filters];
        return { joins: [`INNER JOIN ${from}`, `    ON ${on.map((c) => nest(c, "    ")).join("\n    AND ")}`], at, single: true };
      }
      const conds = [...scopeConds(ctx, "a_vd.person_id", "a_vd.visit_occurrence_id"), ...filters].map((c) => nest(c, "        "));
      if (occ === "each") {
        return { joins: [`INNER JOIN ${from}`, `    ON ${conds.map((c) => nest(c, "    ")).join("\n    AND ")}`], at, single: false };
      }
      return { joins: lateral(occ === "last" ? "MAX" : "MIN", at, from, conds), at: "a.anchor_datetime", single: true };
    }

    case "variable_event": {
      const setId = anchor.variableEventConfig?.conceptSetId;
      const view = setId ? ctx.plans.get(String(setId))?.view : null;
      if (!view) {
        notes.push(`anchor "${name}": ${setId ? "its concept set has no filtered view (missing, or no concept the data model reads)" : "no concept set chosen"}`);
        return null;
      }
      const conds = scopeConds(ctx, "fa.patient_id", "fa.visit_id");
      if (occ === "each") {
        return { joins: [`INNER JOIN ${view} fa`, `    ON ${conds.join("\n    AND ")}`], at: "fa.event_datetime", single: false };
      }
      return { joins: lateral(occ === "last" ? "MAX" : "MIN", "fa.event_datetime", `${view} fa`, conds), at: "a.anchor_datetime", single: true };
    }

    case "text":
      notes.push(`anchor "${name}" is free text, to write by hand: ${anchor.description ?? ""}`);
      return null;

    default:
      notes.push(`anchor "${name}": unknown type`);
      return null;
  }
}

/** `expr ± n unit`, the sign of `offset` saying which way. */
function shifted(expr: string, offset: number, unit: string): string {
  if (offset === 0) return expr;
  return `${expr} ${offset > 0 ? "+" : "-"} INTERVAL '${Math.abs(offset)} ${unit}'`;
}

/**
 * The time window's bounds: from `start` before the anchor to `end` after it (a negative
 * value goes the other way). In hours, times are compared; in days or longer, calendar days.
 */
function windowConds(v: VariableDefinition, at: string, eventAt: string, notes: string[]): string[] {
  const where = `variable "${v.name}"`;
  const read = (value: number | undefined, label: string): number | undefined => {
    if (value == null) return undefined;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      notes.push(`${where}: window ${label} "${String(value)}" is not a number, not applied`);
      return undefined;
    }
    return value;
  };
  const start = read(v.timeWindowStart, "start");
  const end = read(v.timeWindowEnd, "end");
  if (start == null && end == null) return [];
  let unit = v.timeWindowUnit as string;
  if (!INTERVAL_UNITS.has(unit)) {
    notes.push(`${where}: window unit "${String(unit)}" unknown, read as days`);
    unit = "days";
  }
  if (start != null && end != null && -start > end) notes.push(`${where}: the window ends before it starts, it holds no event`);
  const hours = unit === "hours";
  const evt = hours ? eventAt : `CAST(${eventAt} AS DATE)`;
  const anchor = hours ? at : `CAST(${at} AS DATE)`;
  const conds: string[] = [];
  if (start != null) conds.push(`${evt} >= ${nest(shifted(anchor, -start, unit), "    ")}`);
  if (end != null) conds.push(`${evt} <= ${nest(shifted(anchor, end, unit), "    ")}`);
  return conds;
}

function aggregate(agg: string, value: string, at: string): string {
  switch (agg) {
    case "first":
      return `(ARRAY_AGG(${value} ORDER BY ${at} ASC) FILTER (WHERE ${value} IS NOT NULL))[1]`;
    case "last":
      return `(ARRAY_AGG(${value} ORDER BY ${at} DESC) FILTER (WHERE ${value} IS NOT NULL))[1]`;
    case "max":
      return `MAX(${value})`;
    case "min":
      return `MIN(${value})`;
    case "mean":
      return `AVG(${value})`;
    case "median":
      return `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ${value})`;
    case "sum":
      return `SUM(${value})`;
    case "count":
      return `COUNT(*)`;
    case "presence":
      return `CASE WHEN COUNT(*) > 0 THEN 1 ELSE 0 END`;
    case "duration":
      return `EXTRACT(EPOCH FROM (MAX(${at}) - MIN(${at}))) / 86400.0`;
    default:
      return `(ARRAY_AGG(${value} ORDER BY ${at} DESC) FILTER (WHERE ${value} IS NOT NULL))[1]`;
  }
}

const AGGREGATE_NOTES: Record<string, string> = {
  duration: "days between the first and the last event of the window",
  count: "number of events",
  presence: "1 when an event is found, else 0",
};

interface Cte {
  body: string[];
}

function cteText(alias: string, notes: string[], body: string[]): string {
  return [`${alias} AS (`, ...notes.map((n) => `    -- TODO(sql): ${sqlLineComment(n)}`), ...body.map((l) => `    ${nest(l, "    ")}`), `)`].join("\n");
}

function selectKeys(ctx: Ctx, valueExpr: string): string[] {
  return [`SELECT`, ...unitKeys(ctx.unit).map((k, i) => `    ${i === 0 ? "" : ", "}cohort.${k}`), `    , ${nest(valueExpr, "    ")} AS value`];
}

function conceptSetCte(v: VariableDefinition, view: string, ctx: Ctx, anchor: TemporalAnchor | undefined, notes: string[]): Cte {
  const agg = v.aggregateFunction || "last";
  const body = [...selectKeys(ctx, aggregate(agg, "fv.value_as_number", "fv.event_datetime"))];
  if (AGGREGATE_NOTES[agg]) body[body.length - 1] += ` -- ${AGGREGATE_NOTES[agg]}`;
  body.push(`FROM cohort`, `INNER JOIN ${view} fv`, `    ON ${scopeConds(ctx, "fv.patient_id", "fv.visit_id").join("\n    AND ")}`);
  const conds: string[] = [];
  const excluded = (v.excludedConceptIds ?? []).flatMap((id) => {
    const n = sqlInt(id);
    if (!n) notes.push(`variable "${v.name}": excluded concept "${id}" left out (invalid id)`);
    return n ? [n] : [];
  });
  if (excluded.length > 0) conds.push(`fv.concept_id NOT IN (${excluded.join(", ")})`);
  const hasWindow = v.timeWindowStart != null || v.timeWindowEnd != null;
  if (hasWindow) {
    const a = resolveAnchor(anchor, ctx, notes);
    if (!a) notes.push(`variable "${v.name}": no anchor to place its time window on, the window is not applied`);
    else {
      body.push(...a.joins);
      conds.push(...windowConds(v, a.at, "fv.event_datetime", notes));
    }
  }
  if (conds.length > 0) body.push(`WHERE ${conds.join("\n    AND ")}`);
  body.push(`GROUP BY ${unitKeys(ctx.unit).map((k) => `cohort.${k}`).join(", ")}`);
  return { body };
}

const DEFAULT_ADMISSION: TemporalAnchor = { id: "", name: "admission", description: "", type: "admission", visitConfig: { occurrence: "first" }, order: 0 };

/** The row's hospitalization (visit level) or the patient's first or last one, and its alias `d_v`. */
function visitOfRow(ctx: Ctx, last: boolean, value: string, filters: string[]): string[] {
  const vt = ctx.schema.visitTable;
  if (atVisitLevel(ctx.unit)) {
    return [`INNER JOIN ${sqlTable(vt.table)} d_v`, `    ON ${[`${col("d_v", vt.idColumn)} = cohort.visit_id`, ...filters].join("\n    AND ")}`];
  }
  return [
    `LEFT JOIN LATERAL (`,
    `    SELECT ${value} AS value`,
    `    FROM ${sqlTable(vt.table)} d_v`,
    `    WHERE ${[`${col("d_v", vt.patientIdColumn)} = cohort.patient_id`, ...filters].join("\n        AND ")}`,
    `    ORDER BY ${col("d_v", vt.startDateColumn)} ${last ? "DESC" : "ASC"}`,
    `    LIMIT 1`,
    `) d ON TRUE`,
  ];
}

function computedCte(v: VariableDefinition, ctx: Ctx, anchor: TemporalAnchor | undefined, notes: string[]): Cte | string {
  const { schema } = ctx;
  const pt = schema.patientTable;
  const vt = schema.visitTable;
  const personJoin = [`INNER JOIN ${sqlTable(pt.table)} p`, `    ON ${col("p", pt.idColumn)} = cohort.patient_id`];
  const last = (anchor?.type === "variable_event" ? anchor.variableEventConfig?.occurrence : anchor?.visitConfig?.occurrence) === "last";

  switch (v.computedKind) {
    case "age": {
      let a = resolveAnchor(anchor ?? DEFAULT_ADMISSION, ctx, notes);
      if (a && !a.single) {
        notes.push(`variable "${v.name}": its anchor gives several dates per row, the first is taken`);
        a = resolveAnchor(anchor, ctx, [], true);
      }
      if (!a) return "no anchor date to compute the age at";
      const age = ageExpr(a.at, ctx);
      if (!age) return "no birth column mapped";
      return { body: [...selectKeys(ctx, age), `FROM cohort`, ...personJoin, ...a.joins] };
    }

    case "sex":
      if (!pt.genderColumn) return "no gender column mapped";
      return { body: [...selectKeys(ctx, col("p", pt.genderColumn)), `FROM cohort`, ...personJoin] };

    case "visit_duration": {
      if (!vt.table || !vt.idColumn || !vt.patientIdColumn || !vt.startDateColumn || !vt.endDateColumn) return "no visit start and end mapped";
      const length = `${dayOf("d_v", vt.table, vt.endDateColumn)} - ${dayOf("d_v", vt.table, vt.startDateColumn)}`;
      const joins = visitOfRow(ctx, last, length, []);
      return { body: [...selectKeys(ctx, atVisitLevel(ctx.unit) ? length : "d.value"), `FROM cohort`, ...joins].map((l, i) => (i === unitKeys(ctx.unit).length + 1 ? `${l} -- in days` : l)) };
    }

    case "unit_duration": {
      if (!ctx.omop) return "unit stays need OMOP's visit_detail table";
      const length = "s.visit_detail_end_date - s.visit_detail_start_date";
      if (atStayLevel(ctx.unit)) {
        return {
          body: [...selectKeys(ctx, length), `FROM cohort`, `INNER JOIN ${ctx.cdm}visit_detail s`, `    ON s.visit_detail_id = cohort.visit_detail_id`].map((l, i) =>
            i === unitKeys(ctx.unit).length + 1 ? `${l} -- in days` : l,
          ),
        };
      }
      const conds = scopeConds(ctx, "s.person_id", "s.visit_occurrence_id");
      return {
        body: [
          ...selectKeys(ctx, "d.value"),
          `FROM cohort`,
          `LEFT JOIN LATERAL (`,
          `    SELECT ${length} AS value -- in days, the ${last ? "last" : "first"} unit stay`,
          `    FROM ${ctx.cdm}visit_detail s`,
          `    WHERE ${conds.join("\n        AND ")}`,
          `    ORDER BY s.visit_detail_start_date ${last ? "DESC" : "ASC"}`,
          `    LIMIT 1`,
          `) d ON TRUE`,
        ],
      };
    }

    default:
      return "a computed variable with no kind: nothing to compute";
  }
}

export function buildWideSql(
  variables: VariableDefinition[],
  schema: SchemaMapping,
  statisticalUnit: StatisticalUnit = "patient",
  anchors?: TemporalAnchor[],
  meta?: SqlMeta,
  conceptSets?: ConceptSet[],
): string {
  const pt = schema.patientTable;
  if (!pt.table || !pt.idColumn) return "-- Configure patient table mapping to generate SQL";
  if (variables.length === 0) return "-- Add variables to generate wide-format SQL";
  const ctx = makeCtx(schema, statisticalUnit, conceptSets ?? []);

  const lines: string[] = [];
  lines.push(...buildHeaderComment("Wide-format SQL", meta));
  lines.push(`-- One row per ${statisticalUnit === "patient" ? "patient" : statisticalUnit === "visit" ? "hospitalization" : "unit stay"} of the cohort, one column per variable`);
  lines.push("-- Requires the cohort view from the Cohort SQL script");
  lines.push("-- Requires the filtered views from the Filtered views script");
  lines.push("");

  const keys = unitKeys(statisticalUnit);
  const selectCols = keys.map((k, i) => `    ${i === 0 ? "" : ", "}cohort.${k}`);
  const ctes: string[] = [];
  const joins: string[] = [];
  // CTE names must not hide the tables and views the script reads.
  const taken = new Set<string>(["cohort", "a", "d", "s", "p", "fv", "fa", "a_v", "a_vd", "d_v"]);
  for (const plan of ctx.plans.values()) if (plan.view) taken.add(plan.view);
  for (const t of [pt.table, schema.visitTable.table, ...Object.values(schema.eventTables ?? {}).map((e) => e.table)]) if (t) taken.add(bareTable(t));
  for (const t of ["visit_detail", "death", "care_site", "concept", "concept_ancestor", "concept_relationship"]) taken.add(t);

  variables.forEach((v, idx) => {
    const notes: string[] = [];
    const anchor = anchors?.find((a) => a.id === v.temporalAnchor);
    const column = sqlIdent(v.name || v.sqlId || `var_${idx + 1}`);
    let cte: Cte | string;
    if (v.variableType === "computed") {
      cte = computedCte(v, ctx, anchor, notes);
    } else {
      const plan = v.conceptSetId ? ctx.plans.get(String(v.conceptSetId)) : undefined;
      if (!plan) cte = v.conceptSetId ? "concept set not found" : "no concept set chosen";
      else if (!plan.view) cte = `concept set "${plan.set.name}" has no concept the data model reads`;
      else cte = conceptSetCte(v, plan.view, ctx, anchor, notes);
    }
    if (typeof cte === "string") {
      selectCols.push(`    , NULL AS ${column} -- ${sqlLineComment(cte)}`);
      return;
    }
    const alias = uniqueSqlName(toSqlId(v.sqlId || v.name).replace(/^(?=\d)/, "v_") || `var_${idx + 1}`, taken);
    ctes.push(cteText(alias, notes, cte.body));
    const value = v.aggregateFunction === "presence" || v.aggregateFunction === "count" ? `COALESCE(${alias}.value, 0)` : `${alias}.value`;
    selectCols.push(`    , ${value} AS ${column}`);
    joins.push(`LEFT JOIN ${alias}\n    ON ${keys.map((k) => `${alias}.${k} = cohort.${k}`).join("\n    AND ")}`);
  });

  if (ctes.length > 0) lines.push(`WITH\n${ctes.join(",\n")}`);
  lines.push(`SELECT`);
  lines.push(selectCols.join("\n"));
  lines.push(`FROM cohort`);
  lines.push(...joins);
  lines.push(";");
  return lines.join("\n");
}

