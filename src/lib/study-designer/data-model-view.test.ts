import { describe, expect, it } from "vitest";
import { createDefaultSchema } from "./defaults";
import { ddlTableCount, linkrDataModelDocsUrl, mappedTables, mappingRelations } from "./data-model-view";
import { toLinkrMapping } from "./linkr-schema";

describe("mappingRelations", () => {
  it("shows the default mapping as Linkr's relations, its columns named by Linkr's contract", () => {
    const r = mappingRelations(createDefaultSchema());
    expect(r.patient).toMatchObject({ cls: "patient", table: "person" });
    expect(r.patient?.fields).toEqual([
      { name: "patient_id", column: "person_id" },
      { name: "birth_date", column: "birth_datetime" },
      { name: "birth_year", column: "year_of_birth" },
      { name: "gender_source_value", column: "gender_concept_id" },
    ]);
    expect(r.visit?.fields.map((f) => f.name)).toEqual(["visit_id", "patient_id", "start_datetime", "end_datetime", "care_site_id"]);
    expect(r.concepts.map((c) => c.label)).toEqual(["concept"]);
    expect(r.events.map((e) => e.label)).toEqual(["Measurements", "Conditions", "Drugs", "Procedures", "Observations"]);
    expect(r.events[0].fields[0]).toEqual({ name: "patient_id", column: "person_id" });
  });

  it("names the columns as an export to Linkr writes them", () => {
    const m = createDefaultSchema();
    const linkr = toLinkrMapping(m) as { patient: { fields: Record<string, string> }; visit: { fields: Record<string, string> } };
    for (const f of mappingRelations(m).patient!.fields) expect(linkr.patient.fields[f.name]).toBe(`p.${f.column}`);
    for (const f of mappingRelations(m).visit!.fields) expect(linkr.visit.fields[f.name]).toBe(`v.${f.column}`);
  });

  it("leaves out an unmapped relation and empty columns", () => {
    const m = createDefaultSchema();
    m.visitTable = { table: "", idColumn: "", patientIdColumn: "", startDateColumn: "", endDateColumn: "", careSiteColumn: "" };
    m.eventTables = { Labs: { table: "lab", conceptIdColumn: "itemid", valueColumn: "", valueStringColumn: " ", dateColumn: "", patientIdColumn: "", visitIdColumn: "" } };
    const r = mappingRelations(m);
    expect(r.visit).toBeNull();
    expect(r.events).toEqual([{ key: "events.Labs", cls: "event", label: "Labs", table: "lab", fields: [{ name: "concept_id", column: "itemid" }] }]);
  });
});

describe("mappedTables", () => {
  it("counts each table once, case aside", () => {
    const m = createDefaultSchema();
    m.eventTables.Other = { ...m.eventTables.Measurements };
    m.eventTables.Upper = { ...m.eventTables.Measurements, table: "MEASUREMENT" };
    expect(mappedTables(m)).toEqual(["person", "visit_occurrence", "concept", "measurement", "condition_occurrence", "drug_exposure", "procedure_occurrence", "observation"]);
  });
});

describe("ddlTableCount", () => {
  it("counts the tables a DDL creates, comments aside", () => {
    const ddl = `-- CREATE TABLE commented (id int);
/* CREATE TABLE also_commented (id int); */
CREATE TABLE person (person_id int);
create table if not exists cdm.visit_occurrence (visit_occurrence_id int);
CREATE UNLOGGED TABLE scratch (id int);
CREATE INDEX idx ON person (person_id);`;
    expect(ddlTableCount(ddl)).toBe(3);
    expect(ddlTableCount(undefined)).toBe(0);
  });
});

describe("linkrDataModelDocsUrl", () => {
  it("points to Linkr's documentation in the page's language", () => {
    expect(linkrDataModelDocsUrl("fr")).toBe("https://linkr.interhop.org/docs/warehouse/schemas/");
    expect(linkrDataModelDocsUrl("en")).toBe("https://linkr.interhop.org/en/docs/warehouse/schemas/");
  });
});
