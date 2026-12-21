import { describe, expect, it } from "vitest";
import { createDefaultSchema } from "./defaults";
import { emptyMapping, legacyMimicIv } from "./testing/legacy-mappings";
import { fromLinkrMapping, linkrEventLabel, splitTable, toLinkrMapping } from "./linkr-schema";
import type { SchemaMapping } from "./types";

type Obj = Record<string, unknown>;
const events = (m: Obj) => m.events as Obj[];
const byLabel = (m: Obj, label: string) => events(m).find((e) => e.label === label)!;

describe("toLinkrMapping", () => {
  it("writes the default OMOP mapping as format v2, under Linkr's event labels", () => {
    const out = toLinkrMapping(createDefaultSchema());
    expect(out.formatVersion).toBe(2);
    expect(out.patient).toEqual({
      genderValues: { male: "8507", female: "8532", unknown: "0" },
      from: { table: "person", alias: "p" },
      fields: {
        patient_id: "p.person_id",
        birth_date: "p.birth_datetime",
        birth_year: "p.year_of_birth",
        gender_source_value: "p.gender_concept_id",
      },
    });
    expect(out.visit).toEqual({
      from: { table: "visit_occurrence", alias: "v" },
      fields: {
        visit_id: "v.visit_occurrence_id",
        patient_id: "v.person_id",
        start_datetime: "v.visit_start_date",
        end_datetime: "v.visit_end_date",
        care_site_id: "v.care_site_id",
      },
    });
    expect(events(out).map((e) => e.label)).toEqual(["Measurement", "Condition", "Drug", "Procedure", "Observation"]);
    expect(byLabel(out, "Measurement")).toEqual({
      label: "Measurement",
      from: { table: "measurement", alias: "e" },
      fields: {
        patient_id: "e.person_id",
        concept_id: "e.measurement_concept_id",
        start_datetime: "e.measurement_datetime",
        visit_id: "e.visit_occurrence_id",
        value_number: "e.value_as_number",
        value_string: "e.value_as_string",
      },
    });
    expect(out.concepts).toEqual([{
      key: "concept",
      from: { table: "concept", alias: "d" },
      fields: {
        concept_id: "d.concept_id",
        concept_terminology: "d.vocabulary_id",
        concept_name: "d.concept_name",
        concept_code: "d.concept_code",
        terminology_id: "d.vocabulary_id",
      },
    }]);
  });

  it("points MIMIC event tables at their dictionary, or at none for inline concepts", () => {
    const out = toLinkrMapping(legacyMimicIv());
    expect(byLabel(out, "Lab events").conceptDictionaryKey).toBe("d_labitems");
    expect(byLabel(out, "Chart events").conceptDictionaryKey).toBe("d_items");
    expect(byLabel(out, "Prescriptions").conceptDictionaryKey).toBe("none");
    expect(byLabel(out, "Diagnoses").conceptDictionaryKey).toBe("none");
  });

  it("splits a schema-qualified table and quotes a column that is not an identifier", () => {
    const m = emptyMapping();
    m.patientTable = { ...m.patientTable, table: "hosp.patients", idColumn: "subject_id", genderColumn: "sex code" };
    const patient = toLinkrMapping(m).patient as Obj;
    expect(patient.from).toEqual({ schema: "hosp", table: "patients", alias: "p" });
    expect(patient.fields).toEqual({ patient_id: "p.subject_id", gender_source_value: { expr: 'p."sex code"' } });
  });

  it("leaves out empty relations", () => {
    expect(toLinkrMapping(emptyMapping())).toEqual({ formatVersion: 2 });
  });
});

describe("linkrEventLabel", () => {
  it("renames a Study Designer label unless the target is already taken", () => {
    const schema = createDefaultSchema();
    expect(linkrEventLabel("Measurements", schema)).toBe("Measurement");
    expect(linkrEventLabel("Labs", schema)).toBe("Labs");
    expect(linkrEventLabel("Measurements", { eventTables: { ...schema.eventTables, Measurement: schema.eventTables.Measurements } })).toBe("Measurements");
  });
});

describe("splitTable", () => {
  it("splits only schema.table", () => {
    expect(splitTable("icu.chartevents")).toEqual({ schema: "icu", table: "chartevents" });
    expect(splitTable("measurement")).toEqual({ table: "measurement" });
    expect(splitTable("a.b.c")).toEqual({ table: "a.b.c" });
  });
});

describe("fromLinkrMapping", () => {
  it("reads back what toLinkrMapping writes, under Linkr's labels", () => {
    const sd = createDefaultSchema();
    const { mapping, unsupported } = fromLinkrMapping(toLinkrMapping(sd), "p1", "OMOP");
    expect(unsupported).toEqual([]);
    expect(mapping.presetId).toBe("p1");
    expect(mapping.presetLabel).toBe("OMOP");
    expect(mapping.patientTable).toEqual(sd.patientTable);
    expect(mapping.visitTable).toEqual(sd.visitTable);
    expect(mapping.conceptTables).toEqual(sd.conceptTables);
    expect(mapping.genderValues).toEqual(sd.genderValues);
    expect(mapping.eventTables.Measurement).toEqual(sd.eventTables.Measurements);
    expect(Object.keys(mapping.eventTables)).toEqual(["Measurement", "Condition", "Drug", "Procedure", "Observation"]);
  });

  it("reads a Linkr v1 mapping as the catalog publishes it (MIMIC-IV)", () => {
    const v1 = {
      patientTable: { schema: "hosp", table: "patients", idColumn: "subject_id", genderColumn: "gender", deathDateColumn: "dod", anchorYearColumn: "anchor_year", anchorAgeColumn: "anchor_age" },
      visitTable: { schema: "hosp", table: "admissions", idColumn: "hadm_id", patientIdColumn: "subject_id", startDateColumn: "admittime", endDateColumn: "dischtime", typeColumn: "admission_type" },
      noteTable: { schema: "note", table: "discharge", idColumn: "note_id", patientIdColumn: "subject_id", dateColumn: "charttime", textColumn: "text" },
      visitDetailTable: { schema: "hosp", table: "transfers", idColumn: "transfer_id", visitIdColumn: "hadm_id", patientIdColumn: "subject_id", startDateColumn: "intime" },
      conceptTables: [{ schema: "icu", table: "d_items", key: "d_items", idColumn: "itemid", nameColumn: "label", categoryColumn: "category" }],
      eventTables: {
        "Chart events": { schema: "icu", table: "chartevents", conceptIdColumn: "itemid", conceptDictionaryKey: "d_items", patientIdColumn: "subject_id", dateColumn: "charttime", valueColumn: "valuenum", valueStringColumn: "value" },
      },
      genderValues: { male: "M", female: "F" },
    };
    const { mapping, unsupported } = fromLinkrMapping(v1, "id", "MIMIC-IV");
    expect(mapping.patientTable).toEqual({ table: "hosp.patients", idColumn: "subject_id", birthDateColumn: "", birthYearColumn: "", genderColumn: "gender", deathDateColumn: "dod" });
    expect(mapping.visitTable.table).toBe("hosp.admissions");
    expect(mapping.conceptTables).toEqual([{ key: "d_items", table: "icu.d_items", idColumn: "itemid", nameColumn: "label", codeColumn: "", vocabularyColumn: "" }]);
    // Linkr's v1 convention: an event table's visit column is the visit table's id.
    expect(mapping.eventTables["Chart events"]).toEqual({
      table: "icu.chartevents", conceptIdColumn: "itemid", valueColumn: "valuenum", valueStringColumn: "value",
      dateColumn: "charttime", patientIdColumn: "subject_id", visitIdColumn: "hadm_id",
    });
    expect(mapping.genderValues).toEqual({ male: "M", female: "F", unknown: "" });
    expect(unsupported).toEqual(["patient.birth_year", "visitDetail", "note"]);
  });

  it("notes a separate death table it cannot show", () => {
    const { unsupported } = fromLinkrMapping(
      { patientTable: { table: "person", idColumn: "person_id" }, deathTable: { table: "death", patientIdColumn: "person_id", dateColumn: "death_datetime" } },
      "id", "OMOP",
    );
    expect(unsupported).toContain("patient.death_datetime");
  });

  it("keeps a Study Designer mapping saved before this format as it was", () => {
    const sd: SchemaMapping = legacyMimicIv();
    const { mapping, unsupported } = fromLinkrMapping(sd as unknown as Obj, sd.presetId, sd.presetLabel);
    expect(mapping).toEqual(sd);
    expect(unsupported).toEqual([]);
  });

  it("reads columns from the main table only, and lists joins and expressions", () => {
    const v2 = {
      formatVersion: 2,
      visit: {
        from: { table: "visit_occurrence", alias: "v" },
        joins: [{ type: "left", table: "care_site", alias: "cs", on: [["v.care_site_id", "cs.care_site_id"]] }],
        fields: { visit_id: "v.visit_occurrence_id", care_site_id: "cs.care_site_name", start_datetime: { expr: "CAST(v.visit_start_date AS TIMESTAMP)" } },
      },
      drugs: [{ label: "Drug", drugKind: "administration", from: { table: "drug_exposure", alias: "d" }, fields: { concept_id: "d.drug_concept_id" } }],
      note: { from: { table: "note", alias: "n" } },
    };
    const { mapping, unsupported } = fromLinkrMapping(v2, "id", "x");
    expect(mapping.visitTable).toEqual({ table: "visit_occurrence", idColumn: "visit_occurrence_id", patientIdColumn: "", startDateColumn: "", endDateColumn: "", careSiteColumn: "" });
    expect(mapping.eventTables.Drug.conceptIdColumn).toBe("drug_concept_id");
    expect(unsupported).toEqual(["visit.joins", "visit.start_datetime", "visit.care_site_id", "note"]);
  });

  it("reads only names SQL can hold bare as tables and columns, and lists the others", () => {
    const v1 = {
      patientTable: { table: "person; DROP TABLE x", idColumn: "person_id" },
      visitTable: { schema: "cdm", table: "visit_occurrence", idColumn: 'id" OR 1=1', patientIdColumn: "person_id" },
      eventTables: { Measurement: { table: "measurement", conceptIdColumn: "measurement concept", dateColumn: "measurement_date", patientIdColumn: "person_id" } },
    };
    const { mapping, unsupported } = fromLinkrMapping(v1, "id", "x");
    expect(mapping.patientTable.table).toBe("");
    expect(mapping.visitTable.table).toBe("cdm.visit_occurrence");
    expect(mapping.visitTable.idColumn).toBe("");
    expect(mapping.eventTables.Measurement.conceptIdColumn).toBe("");
    expect(unsupported).toEqual(["patientTable.table", "visitTable.idColumn", "eventTables.Measurement.conceptIdColumn"]);
    const v2 = {
      formatVersion: 2,
      patient: { from: { table: "person", alias: "p" }, fields: { patient_id: "p.person id" } },
      events: [{ label: "Measurement", from: { schema: "cdm x", table: "measurement", alias: "e" }, fields: { concept_id: "e.measurement_concept_id" } }],
    };
    const read = fromLinkrMapping(v2, "id", "x");
    expect(read.mapping.patientTable.idColumn).toBe("");
    expect(read.mapping.eventTables.Measurement.table).toBe("");
    expect(read.unsupported).toEqual(["patient.patient_id", "events.Measurement.table"]);
  });

  it("reads no event table under a label that names an object's own machinery", () => {
    const v1 = JSON.parse('{"eventTables":{"__proto__":{"table":"measurement"},"constructor":{"table":"measurement"},"Drug":{"table":"drug_exposure"}}}');
    const { mapping, unsupported } = fromLinkrMapping(v1, "id", "x");
    expect(Object.keys(mapping.eventTables)).toEqual(["Drug"]);
    expect(Object.getPrototypeOf(mapping.eventTables)).toBe(Object.prototype);
    expect(unsupported).toEqual(["eventTables.__proto__", "eventTables.constructor"]);
    const v2 = JSON.parse('{"formatVersion":2,"events":[{"label":"__proto__","from":{"table":"measurement","alias":"e"}}]}');
    const read = fromLinkrMapping(v2, "id", "x");
    expect(Object.keys(read.mapping.eventTables)).toEqual([]);
    expect(Object.getPrototypeOf(read.mapping.eventTables)).toBe(Object.prototype);
  });
});
