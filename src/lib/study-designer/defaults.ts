import type {
  StudyProtocol,
  StudyDesignerState,
  GeneralInfo,
  ContextSection,
  ObjectivesSection,
  CriteriaData,
  CriteriaGroupNode,
  VariableDefinition,
  AnalysisSection,
  TimelineData,
  DataSourcesSection,
  SchemaMapping,
  RegulatorySection,
  SampleSizeSection,
  MissingDataSection,
  ReferenceItem,
  DataCollectionColumn,
  DataCollectionSection,
} from "./types";
import { createExampleProtocol } from "./example-study";

let counter = 0;
export function generateId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${++counter}`;
}

export function createDefaultGeneralInfo(): GeneralInfo {
  return {
    acronym: "",
    title: "",
    description: "",
    authors: [],
    studyType: "",
    studyTypeOther: "",
    studyObjective: "",
    studyObjectiveOther: "",
    startDate: "",
    endDate: "",
    version: "1.0.0",
    status: "draft",
  };
}

export function createDefaultContext(): ContextSection {
  return {
    content: "",
  };
}

export function createDefaultObjectives(): ObjectivesSection {
  return {
    primaryObjective: "",
    secondaryObjectives: [],
    primaryEndpoint: "",
    secondaryEndpoints: [],
  };
}

export function createDefaultCriteriaGroup(): CriteriaGroupNode {
  return {
    id: generateId(),
    kind: "group",
    operator: "AND",
    children: [],
    exclude: false,
    enabled: true,
  };
}

export function createDefaultCriteria(): CriteriaData {
  return createDefaultCriteriaGroup();
}

export function createDefaultAnalysis(): AnalysisSection {
  return {
    software: "",
    analyses: [],
  };
}

export function createDefaultTimeline(): TimelineData {
  const today = new Date().toISOString().split("T")[0];
  const oneYearLater = new Date(Date.now() + 365 * 86400000).toISOString().split("T")[0];
  return { projectStartDate: today, projectEndDate: oneYearLater, phases: [] };
}

export function createDefaultDataSources(): DataSourcesSection {
  return {
    studyDesign: "",
    description: "",
  };
}

export function createDefaultSchema(): SchemaMapping {
  return {
    presetId: "omop-5.4",
    presetLabel: "OMOP CDM v5.4",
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
}

export function createDefaultRegulatory(): RegulatorySection {
  return {
    regulatoryProcedures: "",
  };
}

export function createDefaultSampleSize(): SampleSizeSection {
  return {
    content: "",
  };
}

export function createDefaultMissingData(): MissingDataSection {
  return {
    content: "",
  };
}

export function createDefaultReference(): ReferenceItem {
  return {
    id: generateId(),
    type: "article",
    authors: "",
    title: "",
    journal: "",
    year: "",
    volume: "",
    issue: "",
    pages: "",
    doi: "",
    url: "",
    text: "",
    order: 0,
  };
}

/**
 * The columns a data collection table usually starts with: the three identifiers, then the
 * dates that place each row. Labels are left empty so they follow the interface's language.
 */
export function createDefaultDataCollectionColumns(): DataCollectionColumn[] {
  const col = (
    name: string,
    kind: DataCollectionColumn["kind"],
    builtIn: DataCollectionColumn["builtIn"],
  ): DataCollectionColumn => ({ id: generateId(), name, label: "", kind, builtIn });
  return [
    col("patient_id", "patient_id", "patientId"),
    col("hospitalization_id", "visit_id", "visitId"),
    col("unit_stay_id", "visit_detail_id", "visitDetailId"),
    col("birth_date", "date", "birthDate"),
    col("hosp_admission_dt", "datetime", "admissionDatetime"),
    col("hosp_discharge_dt", "datetime", "dischargeDatetime"),
    col("unit_admission_dt", "datetime", "unitAdmissionDatetime"),
    col("unit_discharge_dt", "datetime", "unitDischargeDatetime"),
  ];
}

export function createDefaultDataCollection(): DataCollectionSection {
  return { columns: createDefaultDataCollectionColumns() };
}

export function createDefaultProtocol(name?: string): StudyProtocol {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    lineageId: generateId(),
    name: name || "",
    createdAt: now,
    updatedAt: now,
    generalInfo: createDefaultGeneralInfo(),
    context: createDefaultContext(),
    objectives: createDefaultObjectives(),
    criteria: createDefaultCriteria(),
    variables: [],
    analysis: createDefaultAnalysis(),
    timeline: createDefaultTimeline(),
    dataSources: createDefaultDataSources(),
    schema: createDefaultSchema(),
    conceptSets: [],
    statisticalUnit: "patient",
    eventDescription: "",
    regulatory: createDefaultRegulatory(),
    sampleSize: createDefaultSampleSize(),
    missingData: createDefaultMissingData(),
    anchors: [],
    references: [],
    citationStyle: "vancouver",
    dataCollection: createDefaultDataCollection(),
  };
}

/** A browser's first state: the protocols given (the default content's, `persistence.ts`), IMPACT when none. */
export function createInitialState(projects: StudyProtocol[] = [createExampleProtocol()]): StudyDesignerState {
  return {
    projects,
    activeProjectId: projects[0]?.id ?? null,
    activeSectionId: "summary",
    sidebarCollapsed: false,
    view: "dashboard",
    editMode: true,
  };
}
