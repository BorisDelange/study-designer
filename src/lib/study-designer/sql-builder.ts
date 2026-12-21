/**
 * The protocol's three SQL scripts (PostgreSQL): the `cohort` view from the criteria, one
 * filtered view per concept set, and the wide table, one column per variable. The SQL is shown
 * to the user and never run by the app.
 *
 * Escaping contract (`sql-text.ts`): what comes from the protocol or an imported data model
 * never ends the construct it is written in. Table and column names are bare only when
 * PostgreSQL reads them so, else quoted; names of the builder's own (CTEs, views) are plain
 * identifiers made unique, at most 63 characters, never a reserved word. Free text goes into
 * comments, on one line, with nothing that opens or closes one. Concept ids and other ids are
 * written only when they are whole numbers (an item that is not is left out, and said so);
 * other numbers only when finite; dates only as real `yyyy-mm-dd` days (`DATE '…'`); names
 * matched in data (care sites, a value as text) as string literals.
 *
 * OMOP CDM v5.4 assumptions, besides the tables the mapping names:
 * - concepts are routed to their domain's table (`DOMAIN_TABLES`), found in the mapping by
 *   its table (else its label); a domain the mapping has no table for is said in a comment;
 * - descendants and mapped concepts come from `concept_ancestor` and `concept_relationship`
 *   ('Maps to'), beside the mapping's concept table; excluded items are taken out with theirs;
 * - unit stays are `visit_detail`, deaths `death` (unless the patient table maps a death
 *   column), care sites `care_site`: read only when the patient and visit tables are OMOP's
 *   `person` and `visit_occurrence`, in the same schema; otherwise the criterion or the
 *   variable is left out with a `-- TODO` line;
 * - an OMOP `…_date` column has its `…_datetime` twin: times read both (the datetime, else the
 *   day), so windows in hours do not fall on midnight.
 */
import type {
  CriterionNode,
  CriteriaGroupNode,
  CriteriaTreeNode,
  AgeCriteriaConfig,
  SexCriteriaConfig,
  PeriodCriteriaConfig,
  ConceptCriteriaConfig,
  TextCriteriaConfig,
  DeathCriteriaConfig,
  DurationCriteriaConfig,
  CareSiteCriteriaConfig,
  SchemaMapping,
  EventTableMapping,
  StatisticalUnit,
  ConceptSet,
  ConceptSetItem,
} from "./types";
import { bareTable } from "./linkr-schema";
import { sqlDate, sqlInt, sqlLineComment, sqlName, sqlNum, sqlString, sqlTable } from "./sql-text";
import type { SqlMeta, Ctx, ConceptRef, Branch, SetPlan } from "./sql-context";
import { buildHeaderComment, nest, TABLES_WITH_UNIT, makeCtx, atVisitLevel, atStayLevel, col, timeOf, dayOf, refsOf, conceptPredicate, routeConcepts, ageExpr } from "./sql-context";

export type { SqlMeta } from "./sql-context";
export { DOMAIN_TABLES } from "./sql-context";
export { buildWideSql } from "./sql-wide";

/** Whether the event's row belongs to the cohort, at the statistical unit's level. */
function inCohort(alias: string, et: EventTableMapping, ctx: Ctx): string {
  const pid = col(alias, et.patientIdColumn || ctx.schema.patientTable.idColumn);
  const conds = [`cohort.patient_id = ${pid}`];
  if (atVisitLevel(ctx.unit) && et.visitIdColumn) conds.push(`cohort.visit_id = ${col(alias, et.visitIdColumn)}`);
  return `EXISTS (\n    SELECT 1\n    FROM cohort\n    WHERE ${conds.join("\n        AND ")}\n)`;
}

function conceptTableRef(ctx: Ctx): { table: string; id: string; code: string; vocabulary: string } {
  const c = ctx.schema.conceptTables?.find((d) => bareTable(d.table) === "concept");
  return {
    table: c?.table ? sqlTable(c.table) : `${ctx.vocab}concept`,
    id: sqlName(c?.idColumn || "concept_id"),
    code: sqlName(c?.codeColumn || "concept_code"),
    vocabulary: sqlName(c?.vocabularyColumn || "vocabulary_id"),
  };
}

function filteredViewBranch(plan: SetPlan, b: Branch, ctx: Ctx, notes: string[]): string {
  const et = b.et;
  const pid = et.patientIdColumn || ctx.schema.patientTable.idColumn;
  const cs = plan.set;
  const lines = [
    `SELECT`,
    `    ${col("e", pid)} AS patient_id`,
    `    , ${et.visitIdColumn ? col("e", et.visitIdColumn) : "CAST(NULL AS BIGINT)"} AS visit_id`,
    `    , ${col("e", et.conceptIdColumn)} AS concept_id`,
    `    , ${timeOf("e", et.table, et.dateColumn)} AS event_datetime`,
    `    , ${et.valueColumn ? col("e", et.valueColumn) : "CAST(NULL AS NUMERIC)"} AS value_as_number`,
    `    , ${et.valueStringColumn ? col("e", et.valueStringColumn) : "CAST(NULL AS TEXT)"} AS value_as_string`,
    `FROM ${sqlTable(et.table)} e`,
  ];
  const conds = [conceptPredicate(col("e", et.conceptIdColumn), b.include, plan.exclude, ctx.vocab)];
  const where = `concept set "${cs.name}", ${b.label}`;
  for (const [bound, op] of [[cs.retainedValueMin, ">="], [cs.retainedValueMax, "<="]] as const) {
    if (bound == null) continue;
    const n = sqlNum(bound);
    if (!n) notes.push(`${where}: retained value "${String(bound)}" is not a number, not applied`);
    else if (!et.valueColumn) notes.push(`${where}: retained values not applied, the table maps no value column`);
    else conds.push(`${col("e", et.valueColumn)} ${op} ${n}`);
  }
  if (cs.retainedUnit?.trim()) {
    if (TABLES_WITH_UNIT.has(bareTable(et.table))) {
      const c = conceptTableRef(ctx);
      conds.push(
        `e.unit_concept_id IN (\n    SELECT c.${c.id}\n    FROM ${c.table} c\n    WHERE c.${c.vocabulary} = 'UCUM'\n        AND c.${c.code} = ${sqlString(cs.retainedUnit.trim())}\n)`,
      );
      notes.push(`${where}: values in a unit other than ${sqlLineComment(cs.retainedUnit)} are left out (no conversion)`);
    } else {
      notes.push(`${where}: no unit column, values may be in mixed units (retained unit ${sqlLineComment(cs.retainedUnit)} not applied)`);
    }
  }
  if (atVisitLevel(ctx.unit) && !et.visitIdColumn) {
    notes.push(`${where}: the table maps no visit column, its events cannot be tied to a hospitalization`);
  }
  conds.push(inCohort("e", et, ctx));
  lines.push(`WHERE ${conds.map((c) => nest(c, "    ")).join("\n    AND ")}`);
  return lines.join("\n");
}

export function buildFilteredViewsSql(
  conceptSets: ConceptSet[],
  schema: SchemaMapping,
  statisticalUnit: StatisticalUnit = "patient",
  meta?: SqlMeta,
): string {
  if (Object.keys(schema.eventTables ?? {}).length === 0) {
    return "-- Configure at least one event table to generate filtered views";
  }
  if (conceptSets.length === 0) {
    return "-- No concept sets defined\n-- Add concept sets to generate filtered views";
  }
  const ctx = makeCtx(schema, statisticalUnit, conceptSets);
  const lines: string[] = [];
  lines.push(...buildHeaderComment("Filtered views SQL", meta));
  lines.push("-- One view per concept set: its events (every domain's table, in common columns), for the cohort");
  lines.push("-- Requires the cohort view from the Cohort SQL script");
  lines.push("");

  for (const plan of ctx.plans.values()) {
    const notes = [...plan.notes];
    if (!plan.view) {
      lines.push(`-- Concept set: ${sqlLineComment(plan.set.name)}: no view, no concept the data model reads`);
      for (const n of notes) lines.push(`-- TODO(sql): ${sqlLineComment(n)}`);
      lines.push("");
      continue;
    }
    const branches = plan.branches.map((b) => filteredViewBranch(plan, b, ctx, notes));
    lines.push(`-- Concept set: ${sqlLineComment(plan.set.name)}`);
    for (const n of notes) lines.push(`-- TODO(sql): ${sqlLineComment(n)}`);
    lines.push(`CREATE OR REPLACE VIEW ${plan.view} AS`);
    lines.push(branches.join("\nUNION ALL\n"));
    lines.push(";");
    lines.push("");
  }
  return lines.join("\n");
}

// ── Cohort SQL from the criteria tree ──

/** A criterion as a condition on the cohort query's rows (`p`, `v`, `vd`), or null (with a note). */
function criterionToSql(criterion: CriterionNode, ctx: Ctx): string | null {
  if (!criterion.enabled) return null;
  const { schema } = ctx;
  const pt = schema.patientTable;
  const vt = schema.visitTable;
  const hasVisit = !!(vt.table && vt.idColumn && vt.patientIdColumn);
  const todo = (what: string) => {
    ctx.notes.push(`${criterion.type} criterion left out: ${what}`);
    return null;
  };

  switch (criterion.type) {
    case "age": {
      const cfg = criterion.config as AgeCriteriaConfig;
      const ref = cfg.ageReference === "current" || !hasVisit || !vt.startDateColumn ? "CURRENT_DATE" : dayOf("v", vt.table, vt.startDateColumn);
      const age = ageExpr(ref, ctx);
      if (!age) return todo("no birth column mapped");
      const parts: string[] = [];
      for (const [bound, op] of [[cfg.min, ">="], [cfg.max, "<="]] as const) {
        if (bound == null) continue;
        const n = sqlNum(bound);
        if (n) parts.push(`${age} ${op} ${n}`);
        else ctx.notes.push(`age criterion: "${String(bound)}" is not a number, not applied`);
      }
      return parts.length > 1 ? `(${parts.join("\n    AND ")})` : parts[0] ?? null;
    }

    case "sex": {
      const cfg = criterion.config as SexCriteriaConfig;
      if (!pt.genderColumn) return todo("no gender column mapped");
      const labels: Record<string, string> = { male: "Male", female: "Female", unknown: "Unknown" };
      const values = (cfg.values ?? []).map((v) => {
        const mapped = Object.hasOwn(schema.genderValues ?? {}, v) ? schema.genderValues[v as keyof typeof schema.genderValues] : "";
        const raw = String(mapped || v);
        return { literal: sqlInt(raw) ?? sqlString(raw), label: labels[v] ?? v };
      });
      if (values.length === 0) return null;
      const lines = values.map((x, i) => `${i === 0 ? "      " : "    , "}${x.literal} -- ${sqlLineComment(x.label)}`);
      return `${col("p", pt.genderColumn)} IN (\n${lines.join("\n")}\n    )`;
    }

    case "period": {
      const cfg = criterion.config as PeriodCriteriaConfig;
      if (!hasVisit || !vt.startDateColumn) return todo("no visit date mapped");
      const parts: string[] = [];
      if (cfg.startDate) {
        const d = sqlDate(cfg.startDate);
        if (d) parts.push(`${dayOf("v", vt.table, vt.startDateColumn)} >= ${d}`);
        else ctx.notes.push(`period criterion: "${cfg.startDate}" is not a date, not applied`);
      }
      if (cfg.endDate) {
        const d = sqlDate(cfg.endDate);
        if (d) parts.push(`${dayOf("v", vt.table, vt.endDateColumn || vt.startDateColumn)} <= ${d}`);
        else ctx.notes.push(`period criterion: "${cfg.endDate}" is not a date, not applied`);
      }
      return parts.length > 1 ? `(${parts.join("\n    AND ")})` : parts[0] ?? null;
    }

    case "concept":
      return conceptCriterion(criterion.config as ConceptCriteriaConfig, ctx);

    case "death": {
      const cfg = criterion.config as DeathCriteriaConfig;
      const dead = deathCondition(cfg, ctx);
      if (!dead) return todo(pt.deathDateColumn || ctx.omop ? "the unit stays need the OMOP visit_detail table" : "no death column mapped, and the data model is not OMOP's (no death table)");
      return cfg.isDead === false ? `NOT ${dead}` : dead;
    }

    case "duration": {
      const cfg = criterion.config as DurationCriteriaConfig;
      const hours = cfg.durationUnit === "hours";
      const bounds: [string, string][] = [];
      for (const [bound, op] of [[cfg.minDays, ">="], [cfg.maxDays, "<="]] as const) {
        if (bound == null) continue;
        const n = sqlNum(bound);
        if (n) bounds.push([op, n]);
        else ctx.notes.push(`duration criterion: "${String(bound)}" is not a number, not applied`);
      }
      if (bounds.length === 0) return null;
      const test = (alias: string, table: string, start: string, end: string) => {
        const length = hours
          ? `EXTRACT(EPOCH FROM (${timeOf(alias, table, end)} - ${timeOf(alias, table, start)})) / 3600`
          : `(${dayOf(alias, table, end)} - ${dayOf(alias, table, start)})`;
        const tests = bounds.map(([op, n]) => `${length} ${op} ${n}`);
        return tests.length > 1 ? `(${tests.join("\n    AND ")})` : tests[0];
      };
      if (cfg.durationLevel === "visit_detail") {
        return stayCondition(ctx, (vd) => test(vd, "visit_detail", "visit_detail_start_date", "visit_detail_end_date")) ?? todo("unit stays need the OMOP visit_detail table");
      }
      if (!hasVisit || !vt.startDateColumn || !vt.endDateColumn) return todo("no visit start and end mapped");
      return test("v", vt.table, vt.startDateColumn, vt.endDateColumn);
    }

    case "care_site": {
      const cfg = criterion.config as CareSiteCriteriaConfig;
      const names = (cfg.items ?? []).map((i) => i.label.trim()).filter(Boolean);
      if (names.length === 0) return null;
      if (!ctx.omop) return todo("care sites need the OMOP care_site table");
      const inSites = (expr: string) =>
        `${expr} IN (\n    SELECT cs.care_site_id\n    FROM ${ctx.cdm}care_site cs\n    WHERE cs.care_site_name IN (${names.map(sqlString).join(", ")})\n)`;
      if (cfg.careSiteLevel === "visit_detail") {
        return stayCondition(ctx, (vd) => inSites(`${vd}.care_site_id`)) ?? todo("unit stays need the OMOP visit_detail table");
      }
      if (!vt.careSiteColumn) return todo("no care site column mapped on the visit table");
      return inSites(col("v", vt.careSiteColumn));
    }

    case "text": {
      const cfg = criterion.config as TextCriteriaConfig;
      return todo(`free text, to write by hand: ${cfg.description ?? ""}`);
    }

    default:
      return todo("unknown type");
  }
}


/**
 * A condition on the row's unit stay: on `vd` when the cohort is per stay, else on one of
 * the visit's stays. Null when unit stays cannot be read (not OMOP).
 */
function stayCondition(ctx: Ctx, test: (alias: string) => string): string | null {
  if (!ctx.omop) return null;
  if (atStayLevel(ctx.unit)) return test("vd");
  const vt = ctx.schema.visitTable;
  return `EXISTS (\n    SELECT 1\n    FROM ${ctx.cdm}visit_detail vd_c\n    WHERE vd_c.visit_occurrence_id = ${col("v", vt.idColumn)}\n        AND ${nest(test("vd_c"), "        ")}\n)`;
}

function deathCondition(cfg: DeathCriteriaConfig, ctx: Ctx): string | null {
  const pt = ctx.schema.patientTable;
  const vt = ctx.schema.visitTable;
  const hasVisit = !!(vt.table && vt.idColumn && vt.startDateColumn);
  const during = (death: string): string | null => {
    if (cfg.deathReference === "visit_detail") {
      return stayCondition(ctx, (vd) => `${death} BETWEEN ${vd}.visit_detail_start_date AND ${vd}.visit_detail_end_date`);
    }
    if (!hasVisit) return "TRUE";
    return `${death} BETWEEN ${dayOf("v", vt.table, vt.startDateColumn)} AND ${dayOf("v", vt.table, vt.endDateColumn || vt.startDateColumn)}`;
  };
  if (pt.deathDateColumn) {
    const when = during(`CAST(${col("p", pt.deathDateColumn)} AS DATE)`);
    return when ? `(${col("p", pt.deathDateColumn)} IS NOT NULL\n    AND ${nest(when, "    ")})` : null;
  }
  if (!ctx.omop) return null;
  const when = during("d.death_date");
  if (!when) return null;
  return `EXISTS (\n    SELECT 1\n    FROM ${ctx.cdm}death d\n    WHERE d.person_id = ${col("p", pt.idColumn)}\n        AND ${nest(when, "        ")}\n)`;
}

const VALUE_OPS: Record<string, string> = { gt: ">", gte: ">=", lt: "<", lte: "<=", eq: "=" };

/** The concepts a concept criterion names: its set's, read now, else the ids it kept. */
function criterionConcepts(cfg: ConceptCriteriaConfig, ctx: Ctx, where: string): { include: ConceptRef[]; exclude: ConceptRef[] } {
  const set = cfg.conceptSetId ? ctx.sets.get(String(cfg.conceptSetId)) : undefined;
  if (set) return refsOf(set.expression?.items ?? [], ctx.notes, where);
  const items: ConceptSetItem[] = (cfg.conceptIds ?? []).map((id) => ({
    concept: { conceptId: String(id), conceptName: cfg.conceptNames?.[id] ?? "", domainId: "", vocabularyId: "" },
  }));
  return refsOf(items, ctx.notes, where);
}

function conceptCriterion(cfg: ConceptCriteriaConfig, ctx: Ctx): string | null {
  const where = `concept criterion "${cfg.conceptSetName || "concepts"}"`;
  const { include, exclude } = criterionConcepts(cfg, ctx, where);
  if (include.length === 0) {
    if (exclude.length > 0 || (cfg.conceptIds ?? []).length > 0 || cfg.conceptSetId) ctx.notes.push(`${where} left out: no concept to look for`);
    return null;
  }
  const branches = routeConcepts(include, ctx.schema, ctx.notes, where, cfg.eventTableLabel);
  const pt = ctx.schema.patientTable;
  const vt = ctx.schema.visitTable;
  const op = cfg.valueOperator || "";
  const min = sqlNum(cfg.valueMin);
  const max = sqlNum(cfg.valueMax);
  const valueTest = (value: string): string | null => {
    if (!op) return null;
    if (op === "between") {
      if (min && max) return `${value} BETWEEN ${min} AND ${max}`;
      if (min) return `${value} >= ${min}`;
      if (max) return `${value} <= ${max}`;
      return null;
    }
    return min && VALUE_OPS[op] ? `${value} ${VALUE_OPS[op]} ${min}` : null;
  };
  if (op && !valueTest("x")) ctx.notes.push(`${where}: the value filter has no number, not applied`);

  const subqueries: string[] = [];
  for (const b of branches) {
    const et = b.et;
    const conds = [
      `${col("e", et.patientIdColumn || pt.idColumn)} = ${col("p", pt.idColumn)}`,
    ];
    if (atVisitLevel(ctx.unit)) {
      if (et.visitIdColumn && vt.idColumn) conds.push(`${col("e", et.visitIdColumn)} = ${col("v", vt.idColumn)}`);
      else ctx.notes.push(`${where}, ${b.label}: no visit column, read for the whole patient`);
    }
    conds.push(conceptPredicate(col("e", et.conceptIdColumn), b.include, exclude, ctx.vocab));
    const test = valueTest(et.valueColumn ? col("e", et.valueColumn) : "");
    if (test) {
      if (!et.valueColumn) {
        ctx.notes.push(`${where}, ${b.label}: the table maps no value column, its events cannot pass the value filter`);
        continue;
      }
      conds.push(test);
    }
    if (cfg.valueString?.trim()) {
      if (!et.valueStringColumn) {
        ctx.notes.push(`${where}, ${b.label}: the table maps no text value column, its events cannot pass the text filter`);
        continue;
      }
      conds.push(`${col("e", et.valueStringColumn)} = ${sqlString(cfg.valueString.trim())}`);
    }
    subqueries.push(`SELECT 1\nFROM ${sqlTable(et.table)} e\nWHERE ${conds.map((c) => nest(c, "    ")).join("\n    AND ")}`);
  }
  if (subqueries.length === 0) {
    ctx.notes.push(`${where} left out: none of its concepts can be read`);
    return null;
  }
  const n = sqlInt(cfg.minOccurrences);
  if (n && Number(n) > 1) {
    return `(\n    SELECT COUNT(*)\n    FROM (\n        ${subqueries.map((s) => nest(s, "        ")).join("\n        UNION ALL\n        ")}\n    ) occurrences\n) >= ${n}`;
  }
  const exists = subqueries.map((s) => `EXISTS (\n    ${nest(s, "    ")}\n)`);
  return exists.length === 1 ? exists[0] : `(${exists.join("\n    OR ")})`;
}

function nodeToSql(node: CriteriaTreeNode, ctx: Ctx): string | null {
  if (node.kind === "criterion") {
    const sql = criterionToSql(node, ctx);
    if (!sql) return null;
    return node.exclude ? `NOT (${sql})` : sql;
  }
  const group = node as CriteriaGroupNode;
  if (!group.enabled) return null;
  const childSqls = (group.children ?? []).map((c) => nodeToSql(c, ctx)).filter((s): s is string => !!s);
  if (childSqls.length === 0) return null;
  if (childSqls.length === 1) return group.exclude ? `NOT (${childSqls[0]})` : childSqls[0];
  const op = group.operator === "OR" ? "OR" : "AND";
  const combined = `(\n    ${childSqls.map((c) => nest(c, "    ")).join(`\n    ${op} `)}\n)`;
  return group.exclude ? `NOT ${combined}` : combined;
}

export function buildCohortSql(
  criteria: CriteriaGroupNode,
  schema: SchemaMapping,
  statisticalUnit: StatisticalUnit = "patient",
  meta?: SqlMeta,
  conceptSets: ConceptSet[] = [],
): string {
  const pt = schema.patientTable;
  const vt = schema.visitTable;
  if (!pt.table || !pt.idColumn) return "-- Configure patient table mapping to generate SQL";
  const hasVisit = !!(vt.table && vt.idColumn && vt.patientIdColumn);
  if (atVisitLevel(statisticalUnit) && !hasVisit) {
    return "-- Configure the visit table mapping to generate SQL for this statistical unit";
  }
  const ctx = makeCtx(schema, statisticalUnit, conceptSets);
  if (atStayLevel(statisticalUnit) && !ctx.omop) {
    return "-- Unit stays are read from OMOP's visit_detail table: this data model's patient and visit tables are not OMOP's";
  }

  const criteriaSql = nodeToSql(criteria, ctx);
  const lines: string[] = [];
  lines.push(...buildHeaderComment("Cohort SQL", meta));
  if (statisticalUnit === "event") lines.push("-- Statistical unit: event, written here per unit stay; add the event's own identifier as needed");
  for (const n of ctx.notes) lines.push(`-- TODO(sql): ${sqlLineComment(n)}`);
  lines.push("");
  lines.push(`CREATE OR REPLACE VIEW cohort AS`);
  lines.push(`SELECT DISTINCT`);
  lines.push(`    ${col("p", pt.idColumn)} AS patient_id`);
  if (atVisitLevel(statisticalUnit)) lines.push(`    , ${col("v", vt.idColumn)} AS visit_id`);
  if (atStayLevel(statisticalUnit)) lines.push(`    , vd.visit_detail_id`);
  lines.push(`FROM ${sqlTable(pt.table)} p`);
  if (hasVisit) {
    lines.push(`${atVisitLevel(statisticalUnit) ? "INNER" : "LEFT"} JOIN ${sqlTable(vt.table)} v`);
    lines.push(`    ON ${col("v", vt.patientIdColumn)} = ${col("p", pt.idColumn)}`);
  }
  if (atStayLevel(statisticalUnit)) {
    lines.push(`INNER JOIN ${ctx.cdm}visit_detail vd`);
    lines.push(`    ON vd.visit_occurrence_id = ${col("v", vt.idColumn)}`);
  }
  if (criteriaSql) {
    lines.push(`WHERE`);
    lines.push(`    ${nest(criteriaSql, "    ")}`);
  }
  lines.push(";");
  return lines.join("\n");
}

