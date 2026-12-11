import type {
  ConceptDictionaryMapping,
  EventTableMapping,
  SchemaMapping,
  SchemaPresetId,
} from "./types";

/**
 * Converting a schema mapping between Study Designer and Linkr.
 *
 * Study Designer's mapping is one block per table (patient, visit, event tables,
 * concept dictionaries): a subset of Linkr's format v1. Linkr (2.4.3 and later)
 * writes format v2, one relation per class, each read from a table (`from`, an
 * alias, `fields` naming `alias.column`) or from SQL. Study Designer writes v2
 * and reads both. What it cannot show (notes, unit stays, joins, SQL expressions,
 * filters, a separate death table) is listed in `unsupported`; a schema imported
 * from Linkr keeps its original files, so nothing is lost on the way back.
 */

/**
 * Event tables Study Designer's default OMOP mapping, and the MIMIC models it once
 * shipped (still in older protocols), name differently from Linkr's published ones (the community catalog's OMOP CDM and MIMIC schemas), for the
 * same tables. A protocol's criteria refer to an event table by its label, so an
 * export to Linkr writes Linkr's.
 */
export const SD_TO_LINKR_EVENT_LABEL: Readonly<Record<string, string>> = {
  Measurements: "Measurement",
  Conditions: "Condition",
  Drugs: "Drug",
  Procedures: "Procedure",
  Observations: "Observation",
  Labevents: "Lab events",
  Chartevents: "Chart events",
};

/** The label Linkr knows an event table by; unchanged when the target is already taken. */
export function linkrEventLabel(label: string, schema: Pick<SchemaMapping, "eventTables">): string {
  const target = SD_TO_LINKR_EVENT_LABEL[label];
  if (!target || target in schema.eventTables) return label;
  return target;
}

/** The Study Designer label of a Linkr one, when Study Designer names it differently. */
export function studyDesignerEventLabel(label: string): string | undefined {
  return Object.entries(SD_TO_LINKR_EVENT_LABEL).find(([, linkr]) => linkr === label)?.[0];
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_$]*$/;

/** `hosp.patients` → `{ schema: "hosp", table: "patients" }`; anything else is a bare table. */
export function splitTable(qualified: string): { schema?: string; table: string } {
  const name = qualified.trim();
  const parts = name.split(".");
  if (parts.length === 2 && parts.every((p) => IDENT.test(p))) return { schema: parts[0], table: parts[1] };
  return { table: name };
}

/** The table name as Study Designer holds it: schema-qualified when Linkr names a schema. */
function joinTable(schema: unknown, table: unknown): string {
  const t = typeof table === "string" ? table : "";
  return typeof schema === "string" && schema && t ? `${schema}.${t}` : t;
}

/** The bare table name, for comparing tables across schemas. */
export function bareTable(qualified: string): string {
  return splitTable(qualified).table.toLowerCase();
}

// ── Study Designer → Linkr (format v2) ──

type FieldSpec = string | { expr: string };

function field(alias: string, column: string | undefined): FieldSpec | undefined {
  const col = column?.trim();
  if (!col) return undefined;
  // Linkr validates a field as `alias.column`; any other column name is quoted in an expression.
  return IDENT.test(col) ? `${alias}.${col}` : { expr: `${alias}."${col.replace(/"/g, '""')}"` };
}

function relation(table: string, alias: string, columns: Record<string, string | undefined>): Record<string, unknown> {
  const fields: Record<string, FieldSpec> = {};
  for (const [contract, column] of Object.entries(columns)) {
    const spec = field(alias, column);
    if (spec !== undefined) fields[contract] = spec;
  }
  return { from: { ...splitTable(table), alias }, fields };
}

/**
 * MIMIC event tables and the dictionary their `itemid` points into. Linkr reads an
 * event table's concepts from the first dictionary unless told otherwise, which
 * for MIMIC is right for one table only.
 */
const DICTIONARY_BY_TABLE: Readonly<Record<string, string>> = {
  chartevents: "d_items",
  datetimeevents: "d_items",
  inputevents: "d_items",
  outputevents: "d_items",
  procedureevents: "d_items",
  labevents: "d_labitems",
};

/** MIMIC tables that name their concepts inline (a drug name, an ICD code), with no dictionary. */
const INLINE_CONCEPT_TABLES = new Set(["prescriptions", "diagnoses_icd", "procedures_icd"]);

function dictionaryKeyFor(table: string, dictionaries: ConceptDictionaryMapping[]): string | undefined {
  if (dictionaries.length === 0) return undefined;
  const bare = bareTable(table);
  const key = DICTIONARY_BY_TABLE[bare];
  if (key && dictionaries.some((d) => d.key === key)) return key;
  if (INLINE_CONCEPT_TABLES.has(bare)) return "none";
  return undefined;
}

/**
 * A Study Designer mapping as Linkr's format v2, without `presetId`,
 * `presetLabel` and `description` (a preset's manifest carries those). Event
 * labels are Linkr's (`linkrEventLabel`). Not yet in canonical key order.
 */
export function toLinkrMapping(m: SchemaMapping): Record<string, unknown> {
  const out: Record<string, unknown> = { formatVersion: 2 };
  const pt = m.patientTable;
  const gender = m.genderValues;
  const hasGender = !!(gender?.male || gender?.female);
  const genderValues = hasGender
    ? { male: gender.male, female: gender.female, ...(gender.unknown ? { unknown: gender.unknown } : {}) }
    : undefined;
  if (pt?.table?.trim()) {
    out.patient = {
      ...(genderValues ? { genderValues } : {}),
      ...relation(pt.table, "p", {
        patient_id: pt.idColumn,
        birth_date: pt.birthDateColumn,
        birth_year: pt.birthYearColumn,
        gender_source_value: pt.genderColumn,
        death_datetime: pt.deathDateColumn,
      }),
    };
  } else if (genderValues) {
    out.patient = { genderValues };
  }

  const vt = m.visitTable;
  if (vt?.table?.trim()) {
    out.visit = relation(vt.table, "v", {
      visit_id: vt.idColumn,
      patient_id: vt.patientIdColumn,
      start_datetime: vt.startDateColumn,
      end_datetime: vt.endDateColumn,
      care_site_id: vt.careSiteColumn,
    });
  }

  const dictionaries = (m.conceptTables ?? []).filter((d) => d.table?.trim() && d.key?.trim());
  if (dictionaries.length > 0) {
    out.concepts = dictionaries.map((d) => ({
      key: d.key.trim(),
      ...relation(d.table, "d", {
        concept_id: d.idColumn || d.codeColumn,
        concept_terminology: d.vocabularyColumn,
        concept_name: d.nameColumn,
        concept_code: d.codeColumn,
        terminology_id: d.vocabularyColumn,
      }),
    }));
  }

  const events = Object.entries(m.eventTables ?? {}).filter(([, et]) => et?.table?.trim());
  if (events.length > 0) {
    out.events = events.map(([label, et]) => {
      const key = dictionaryKeyFor(et.table, dictionaries);
      return {
        label: linkrEventLabel(label, m),
        ...(key ? { conceptDictionaryKey: key } : {}),
        ...relation(et.table, "e", {
          patient_id: et.patientIdColumn || pt?.idColumn,
          concept_id: et.conceptIdColumn,
          start_datetime: et.dateColumn,
          visit_id: et.visitIdColumn,
          value_number: et.valueColumn,
          value_string: et.valueStringColumn,
        }),
      };
    });
  }
  return out;
}

// ── Linkr (format v1 or v2) → Study Designer ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export interface LinkrMappingRead {
  mapping: SchemaMapping;
  /** What the Linkr mapping holds that Study Designer cannot show, e.g. `note`, `patient.death_datetime`. */
  unsupported: string[];
}

function emptyMapping(presetId: string, presetLabel: string): SchemaMapping {
  return {
    presetId: presetId as SchemaPresetId,
    presetLabel,
    patientTable: { table: "", idColumn: "", birthDateColumn: "", birthYearColumn: "", genderColumn: "", deathDateColumn: "" },
    visitTable: { table: "", idColumn: "", patientIdColumn: "", startDateColumn: "", endDateColumn: "", careSiteColumn: "" },
    eventTables: {},
    conceptTables: [],
    genderValues: { male: "", female: "", unknown: "" },
  };
}

/** Whether a mapping is Linkr's format v2. */
export function isLinkrMappingV2(raw: unknown): boolean {
  return isObj(raw) && raw.formatVersion === 2;
}

/**
 * A Linkr mapping (v1 or v2), or a Study Designer one saved before this format
 * existed, as a Study Designer mapping under `presetId` / `presetLabel`.
 */
export function fromLinkrMapping(raw: Obj, presetId: string, presetLabel: string): LinkrMappingRead {
  return raw.formatVersion === 2 ? fromV2(raw, presetId, presetLabel) : fromV1(raw, presetId, presetLabel);
}

function fromV2(raw: Obj, presetId: string, presetLabel: string): LinkrMappingRead {
  const out = emptyMapping(presetId, presetLabel);
  const unsupported: string[] = [];

  /** The relation's table, and a reader of its columns that notes what it cannot read. */
  function reader(rel: Obj, where: string) {
    const from = isObj(rel.from) ? rel.from : undefined;
    if (typeof rel.customSql === "string" && rel.customSql.trim()) unsupported.push(`${where}.customSql`);
    if (Array.isArray(rel.joins) && rel.joins.length) unsupported.push(`${where}.joins`);
    if (typeof rel.where === "string" && rel.where.trim()) unsupported.push(`${where}.where`);
    const alias = str(from?.alias);
    const column = (contract: string): string => {
      const fields = isObj(rel.fields) ? rel.fields : {};
      const f = fields[contract];
      if (f == null) return "";
      if (typeof f === "string") {
        const dot = f.indexOf(".");
        if (dot > 0 && f.slice(0, dot) === alias) return f.slice(dot + 1);
      }
      unsupported.push(`${where}.${contract}`);
      return "";
    };
    return { table: joinTable(from?.schema, from?.table), column };
  }

  if (isObj(raw.patient)) {
    const p = raw.patient;
    if (isObj(p.from)) {
      const { table, column } = reader(p, "patient");
      out.patientTable = {
        table,
        idColumn: column("patient_id"),
        birthDateColumn: column("birth_date"),
        birthYearColumn: column("birth_year"),
        genderColumn: isObj(p.fields) && p.fields.gender_source_value != null ? column("gender_source_value") : column("gender"),
        deathDateColumn: column("death_datetime"),
      };
    }
    if (isObj(p.genderValues)) {
      out.genderValues = { male: str(p.genderValues.male), female: str(p.genderValues.female), unknown: str(p.genderValues.unknown) };
    }
  }

  if (isObj(raw.visit)) {
    const { table, column } = reader(raw.visit, "visit");
    out.visitTable = {
      table,
      idColumn: column("visit_id"),
      patientIdColumn: column("patient_id"),
      startDateColumn: column("start_datetime"),
      endDateColumn: column("end_datetime"),
      careSiteColumn: column("care_site_id"),
    };
  }

  for (const key of ["visitDetail", "note"]) if (raw[key] != null) unsupported.push(key);

  if (Array.isArray(raw.concepts)) {
    for (const c of raw.concepts) {
      if (!isObj(c)) continue;
      const key = str(c.key);
      const { table, column } = reader(c, `concepts.${key}`);
      out.conceptTables.push({
        key,
        table,
        idColumn: column("concept_id"),
        nameColumn: column("concept_name"),
        codeColumn: column("concept_code"),
        vocabularyColumn: column("concept_terminology"),
      });
    }
  }

  for (const group of ["events", "drugs"]) {
    const list = raw[group];
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      if (!isObj(e) || !str(e.label)) continue;
      const label = str(e.label);
      const { table, column } = reader(e, `${group}.${label}`);
      out.eventTables[label] = {
        table,
        conceptIdColumn: column("concept_id"),
        valueColumn: column("value_number"),
        valueStringColumn: column("value_string"),
        dateColumn: column("start_datetime"),
        patientIdColumn: column("patient_id"),
        visitIdColumn: column("visit_id"),
      };
    }
  }
  return { mapping: out, unsupported };
}

function fromV1(raw: Obj, presetId: string, presetLabel: string): LinkrMappingRead {
  const out = emptyMapping(presetId, presetLabel);
  const unsupported: string[] = [];

  const pt = isObj(raw.patientTable) ? raw.patientTable : undefined;
  if (pt) {
    out.patientTable = {
      table: joinTable(pt.schema, pt.table),
      idColumn: str(pt.idColumn),
      birthDateColumn: str(pt.birthDateColumn),
      birthYearColumn: str(pt.birthYearColumn),
      genderColumn: str(pt.genderColumn),
      deathDateColumn: str(pt.deathDateColumn),
    };
    // MIMIC-IV gives an anchor year and age rather than a birth year.
    if (!pt.birthYearColumn && pt.anchorYearColumn && pt.anchorAgeColumn) unsupported.push("patient.birth_year");
  }
  if (raw.deathTable != null && !pt?.deathDateColumn) unsupported.push("patient.death_datetime");

  const vt = isObj(raw.visitTable) ? raw.visitTable : undefined;
  if (vt) {
    out.visitTable = {
      table: joinTable(vt.schema, vt.table),
      idColumn: str(vt.idColumn),
      patientIdColumn: str(vt.patientIdColumn),
      startDateColumn: str(vt.startDateColumn),
      endDateColumn: str(vt.endDateColumn),
      careSiteColumn: str(vt.careSiteColumn),
    };
  }
  if (raw.visitDetailTable != null) unsupported.push("visitDetail");
  if (raw.noteTable != null) unsupported.push("note");

  if (Array.isArray(raw.conceptTables)) {
    for (const d of raw.conceptTables) {
      if (!isObj(d)) continue;
      out.conceptTables.push({
        key: str(d.key),
        table: joinTable(d.schema, d.table),
        idColumn: str(d.idColumn) || str(d.codeColumn),
        nameColumn: str(d.nameColumn),
        codeColumn: str(d.codeColumn),
        vocabularyColumn: str(d.vocabularyColumn) || str(d.terminologyIdColumn),
      });
    }
  }

  if (isObj(raw.eventTables)) {
    for (const [label, et] of Object.entries(raw.eventTables)) {
      if (!isObj(et)) continue;
      const table: EventTableMapping = {
        table: joinTable(et.schema, et.table),
        conceptIdColumn: str(et.conceptIdColumn),
        valueColumn: str(et.valueColumn),
        valueStringColumn: str(et.valueStringColumn),
        dateColumn: str(et.dateColumn),
        patientIdColumn: str(et.patientIdColumn) || str(pt?.idColumn),
        // Linkr's v1 names no visit column on an event table: by convention it is the
        // visit table's id column. Study Designer's own mappings name it.
        visitIdColumn: typeof et.visitIdColumn === "string" ? et.visitIdColumn : str(vt?.idColumn),
      };
      out.eventTables[label] = table;
    }
  }

  if (isObj(raw.genderValues)) {
    out.genderValues = { male: str(raw.genderValues.male), female: str(raw.genderValues.female), unknown: str(raw.genderValues.unknown) };
  }
  return { mapping: out, unsupported };
}
