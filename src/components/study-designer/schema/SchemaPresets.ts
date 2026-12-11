import type { SchemaMapping, SchemaPresetId } from "@/lib/study-designer/types";

export interface SchemaPresetOption {
  id: SchemaPresetId;
  label: string;
}

export const SCHEMA_PRESETS: SchemaPresetOption[] = [
  { id: "omop-5.4", label: "OMOP CDM v5.4" },
  { id: "omop-5.3", label: "OMOP CDM v5.3" },
  { id: "mimic-iv", label: "MIMIC-IV" },
  { id: "mimic-iii", label: "MIMIC-III" },
];

export function getPresetMapping(presetId: SchemaPresetId): SchemaMapping {
  switch (presetId) {
    case "omop-5.4":
    case "omop-5.3":
      return {
        presetId,
        presetLabel: presetId === "omop-5.4" ? "OMOP CDM v5.4" : "OMOP CDM v5.3",
        patientTable: {
          table: "person",
          idColumn: "person_id",
          birthDateColumn: "birth_datetime",
          birthYearColumn: "year_of_birth",
          genderColumn: "gender_concept_id",
          deathDateColumn: "",
        },
        visitTable: {
          table: "visit_occurrence",
          idColumn: "visit_occurrence_id",
          patientIdColumn: "person_id",
          startDateColumn: "visit_start_date",
          endDateColumn: "visit_end_date",
          careSiteColumn: "care_site_id",
        },
        eventTables: {
          Measurements: {
            table: "measurement",
            conceptIdColumn: "measurement_concept_id",
            valueColumn: "value_as_number",
            valueStringColumn: "value_as_string",
            dateColumn: "measurement_datetime",
            patientIdColumn: "person_id",
            visitIdColumn: "visit_occurrence_id",
          },
          Conditions: {
            table: "condition_occurrence",
            conceptIdColumn: "condition_concept_id",
            valueColumn: "",
            valueStringColumn: "condition_source_value",
            dateColumn: "condition_start_datetime",
            patientIdColumn: "person_id",
            visitIdColumn: "visit_occurrence_id",
          },
          Drugs: {
            table: "drug_exposure",
            conceptIdColumn: "drug_concept_id",
            valueColumn: "quantity",
            valueStringColumn: "drug_source_value",
            dateColumn: "drug_exposure_start_datetime",
            patientIdColumn: "person_id",
            visitIdColumn: "visit_occurrence_id",
          },
          Procedures: {
            table: "procedure_occurrence",
            conceptIdColumn: "procedure_concept_id",
            valueColumn: "",
            valueStringColumn: "procedure_source_value",
            dateColumn: "procedure_datetime",
            patientIdColumn: "person_id",
            visitIdColumn: "visit_occurrence_id",
          },
          Observations: {
            table: "observation",
            conceptIdColumn: "observation_concept_id",
            valueColumn: "value_as_number",
            valueStringColumn: "value_as_string",
            dateColumn: "observation_datetime",
            patientIdColumn: "person_id",
            visitIdColumn: "visit_occurrence_id",
          },
        },
        conceptTables: [
          {
            key: "concept",
            table: "concept",
            idColumn: "concept_id",
            nameColumn: "concept_name",
            codeColumn: "concept_code",
            vocabularyColumn: "vocabulary_id",
          },
        ],
        genderValues: { male: "8507", female: "8532", unknown: "0" },
      };

    case "mimic-iv":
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
          Labevents: {
            table: "labevents",
            conceptIdColumn: "itemid",
            valueColumn: "valuenum",
            valueStringColumn: "value",
            dateColumn: "charttime",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
          Chartevents: {
            table: "chartevents",
            conceptIdColumn: "itemid",
            valueColumn: "valuenum",
            valueStringColumn: "value",
            dateColumn: "charttime",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
          Diagnoses: {
            table: "diagnoses_icd",
            conceptIdColumn: "icd_code",
            valueColumn: "",
            valueStringColumn: "icd_code",
            dateColumn: "",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
          Prescriptions: {
            table: "prescriptions",
            conceptIdColumn: "drug",
            valueColumn: "dose_val_rx",
            valueStringColumn: "drug",
            dateColumn: "starttime",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
        },
        conceptTables: [
          {
            key: "d_labitems",
            table: "d_labitems",
            idColumn: "itemid",
            nameColumn: "label",
            codeColumn: "loinc_code",
            vocabularyColumn: "",
          },
          {
            key: "d_items",
            table: "d_items",
            idColumn: "itemid",
            nameColumn: "label",
            codeColumn: "",
            vocabularyColumn: "category",
          },
        ],
        genderValues: { male: "M", female: "F", unknown: "" },
      };

    case "mimic-iii":
      return {
        presetId: "mimic-iii",
        presetLabel: "MIMIC-III",
        patientTable: {
          table: "patients",
          idColumn: "subject_id",
          birthDateColumn: "dob",
          birthYearColumn: "",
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
          Labevents: {
            table: "labevents",
            conceptIdColumn: "itemid",
            valueColumn: "valuenum",
            valueStringColumn: "value",
            dateColumn: "charttime",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
          Chartevents: {
            table: "chartevents",
            conceptIdColumn: "itemid",
            valueColumn: "valuenum",
            valueStringColumn: "value",
            dateColumn: "charttime",
            patientIdColumn: "subject_id",
            visitIdColumn: "hadm_id",
          },
        },
        conceptTables: [
          {
            key: "d_labitems",
            table: "d_labitems",
            idColumn: "itemid",
            nameColumn: "label",
            codeColumn: "loinc_code",
            vocabularyColumn: "",
          },
          {
            key: "d_items",
            table: "d_items",
            idColumn: "itemid",
            nameColumn: "label",
            codeColumn: "",
            vocabularyColumn: "category",
          },
        ],
        genderValues: { male: "M", female: "F", unknown: "" },
      };

    case "custom":
    default:
      return {
        presetId: "custom",
        presetLabel: "Custom",
        patientTable: {
          table: "",
          idColumn: "",
          birthDateColumn: "",
          birthYearColumn: "",
          genderColumn: "",
          deathDateColumn: "",
        },
        visitTable: {
          table: "",
          idColumn: "",
          patientIdColumn: "",
          startDateColumn: "",
          endDateColumn: "",
          careSiteColumn: "",
        },
        eventTables: {},
        conceptTables: [],
        genderValues: { male: "", female: "", unknown: "" },
      };
  }
}

/** A built-in data model by id (read-only, shipped with the app); null for any other id. */
export function builtInDataModel(id: string): { id: string; label: string; mapping: SchemaMapping } | null {
  const preset = SCHEMA_PRESETS.find((p) => p.id === id);
  return preset ? { id: preset.id, label: preset.label, mapping: getPresetMapping(preset.id) } : null;
}
