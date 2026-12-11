import type { SchemaMapping } from "./types";

/**
 * A data model as Linkr shows a schema preset, read-only: one relation per class
 * (patients, stays, concept dictionaries, events), each read from a table, its
 * columns named by Linkr's contract (`patient_id`, `start_datetime`…). The names
 * are the ones `toLinkrMapping` writes, so what this shows is what an export to
 * Linkr carries. Study Designer holds no unit stays, notes or drugs of their own
 * (Linkr's drugs are among its event tables), and no joins or SQL.
 */

export type RelationClass = "patient" | "visit" | "concept" | "event";

export interface RelationField {
  /** Linkr's contract column. */
  name: string;
  /** The warehouse's column. */
  column: string;
}

export interface RelationBlock {
  key: string;
  cls: RelationClass;
  /** An event table's label or a dictionary's key; empty for the patient and stay relations. */
  label: string;
  table: string;
  /** Only the mapped columns, in Linkr's contract order. */
  fields: RelationField[];
}

export interface MappingRelations {
  patient: RelationBlock | null;
  visit: RelationBlock | null;
  /** The first one is the default dictionary of event tables. */
  concepts: RelationBlock[];
  events: RelationBlock[];
}

function block(key: string, cls: RelationClass, label: string, table: string, columns: [string, string | undefined][]): RelationBlock | null {
  const fields = columns
    .map(([name, column]) => ({ name, column: column?.trim() ?? "" }))
    .filter((f) => f.column);
  if (!table.trim() && fields.length === 0) return null;
  return { key, cls, label, table: table.trim(), fields };
}

/** The mapping as Linkr's relations, an unmapped one left out. */
export function mappingRelations(m: SchemaMapping): MappingRelations {
  const pt = m.patientTable;
  const vt = m.visitTable;
  return {
    patient: block("patient", "patient", "", pt.table, [
      ["patient_id", pt.idColumn],
      ["birth_date", pt.birthDateColumn],
      ["birth_year", pt.birthYearColumn],
      ["gender_source_value", pt.genderColumn],
      ["death_datetime", pt.deathDateColumn],
    ]),
    visit: block("visit", "visit", "", vt.table, [
      ["visit_id", vt.idColumn],
      ["patient_id", vt.patientIdColumn],
      ["start_datetime", vt.startDateColumn],
      ["end_datetime", vt.endDateColumn],
      ["care_site_id", vt.careSiteColumn],
    ]),
    concepts: m.conceptTables.flatMap((c, i) => {
      const b = block(`concepts.${c.key || i}`, "concept", c.key, c.table, [
        ["concept_id", c.idColumn],
        ["concept_terminology", c.vocabularyColumn],
        ["concept_name", c.nameColumn],
        ["concept_code", c.codeColumn],
      ]);
      return b ? [b] : [];
    }),
    events: Object.entries(m.eventTables).flatMap(([label, e]) => {
      const b = block(`events.${label}`, "event", label, e.table, [
        ["patient_id", e.patientIdColumn],
        ["concept_id", e.conceptIdColumn],
        ["start_datetime", e.dateColumn],
        ["visit_id", e.visitIdColumn],
        ["value_number", e.valueColumn],
        ["value_string", e.valueStringColumn],
      ]);
      return b ? [b] : [];
    }),
  };
}

/** The distinct tables the mapping reads (case aside), as Linkr's "Mapped tables" counts them. */
export function mappedTables(m: SchemaMapping): string[] {
  const seen = new Map<string, string>();
  const tables = [m.patientTable.table, m.visitTable.table, ...m.conceptTables.map((c) => c.table), ...Object.values(m.eventTables).map((e) => e.table)];
  for (const raw of tables) {
    const t = raw?.trim();
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()];
}

/** How many tables a DDL creates (`CREATE TABLE`, comments aside). */
export function ddlTableCount(ddl: string | undefined): number {
  if (!ddl) return 0;
  const code = ddl.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\n]*/g, "");
  return code.match(/\bcreate\s+(?:(?:global\s+|local\s+)?(?:temporary|temp)\s+|unlogged\s+)?table\b/gi)?.length ?? 0;
}

/** Linkr's documentation on schemas (Study Designer's data models): where they are made and edited. */
export function linkrDataModelDocsUrl(lang: string): string {
  return lang === "en"
    ? "https://linkr.interhop.org/en/docs/warehouse/schemas/"
    : "https://linkr.interhop.org/docs/warehouse/schemas/";
}
