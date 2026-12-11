import type { SchemaMapping } from "../types";

/**
 * The MIMIC-IV mapping Study Designer shipped as a built-in data model until the
 * built-ins gave way to Linkr's catalog. Protocols saved with it still hold it
 * (presetId `mimic-iv`), so the tests keep it as a fixture: exports and imports must
 * go on reading it. Not used by the app.
 */
export function legacyMimicIv(): SchemaMapping {
  const event = (table: string, conceptIdColumn: string, valueColumn: string, valueStringColumn: string, dateColumn: string) => ({
    table, conceptIdColumn, valueColumn, valueStringColumn, dateColumn, patientIdColumn: "subject_id", visitIdColumn: "hadm_id",
  });
  return {
    presetId: "mimic-iv",
    presetLabel: "MIMIC-IV",
    patientTable: {
      table: "patients",
      idColumn: "subject_id",
      birthDateColumn: "",
      birthYearColumn: "anchor_year",
      genderColumn: "gender",
      deathDateColumn: "dod",
    },
    visitTable: {
      table: "admissions",
      idColumn: "hadm_id",
      patientIdColumn: "subject_id",
      startDateColumn: "admittime",
      endDateColumn: "dischtime",
      careSiteColumn: "",
    },
    eventTables: {
      Labevents: event("labevents", "itemid", "valuenum", "value", "charttime"),
      Chartevents: event("chartevents", "itemid", "valuenum", "value", "charttime"),
      Diagnoses: event("diagnoses_icd", "icd_code", "", "icd_code", ""),
      Prescriptions: event("prescriptions", "drug", "dose_val_rx", "drug", "starttime"),
    },
    conceptTables: [
      { key: "d_labitems", table: "d_labitems", idColumn: "itemid", nameColumn: "label", codeColumn: "loinc_code", vocabularyColumn: "" },
      { key: "d_items", table: "d_items", idColumn: "itemid", nameColumn: "label", codeColumn: "", vocabularyColumn: "category" },
    ],
    genderValues: { male: "M", female: "F", unknown: "" },
  };
}

/** A mapping with no table, as a hand-written one starts. */
export function emptyMapping(): SchemaMapping {
  return {
    presetId: "custom",
    presetLabel: "Custom",
    patientTable: { table: "", idColumn: "", birthDateColumn: "", birthYearColumn: "", genderColumn: "", deathDateColumn: "" },
    visitTable: { table: "", idColumn: "", patientIdColumn: "", startDateColumn: "", endDateColumn: "", careSiteColumn: "" },
    eventTables: {},
    conceptTables: [],
    genderValues: { male: "", female: "", unknown: "" },
  };
}
