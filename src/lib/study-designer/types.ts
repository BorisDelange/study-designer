import type { LabelTranslations } from "./localized-labels";
import type { ProtocolTemplate } from "./protocol-template";
import type { Readme } from "./readme";
import type { ProtocolTexts } from "./protocol-texts";
import type { PersonAffiliation } from "./person";
import type { Authored, AuthorDetails } from "@/lib/user-profile";
// ── Section identifiers ──

export type SectionId =
  | "summary"
  | "general-info"
  | "context"
  | "objectives"
  | "schema"
  | "concept-sets"
  | "criteria"
  | "variables"
  | "analysis"
  | "timeline"
  | "data-sources"
  | "scripts"
  | "regulatory"
  | "sample-size"
  | "missing-data"
  | "references"
  | "attachments"
  | "data-collection"
  | "export";

import type { ProtocolBudget } from "./budget";

// ── Protocol data types ──

export type StudyType =
  | "retrospective_cohort"
  | "prospective_cohort"
  | "case_control"
  | "nested_case_control"
  | "cross_sectional"
  | "randomized_controlled_trial"
  | "other";

export type StudyObjective =
  | "descriptive"
  | "etiological"
  | "prognostic"
  | "diagnostic"
  | "therapeutic"
  | "predictive"
  | "other";

/** Linkr's preset badge colours. */
export type BadgeColor = "blue" | "red" | "green" | "violet" | "amber" | "rose" | "cyan" | "slate";

/** A tag on a protocol, Linkr's `ProjectBadge`: a free label and a colour. */
export interface ProtocolBadge {
  id: string;
  label: string;
  color: BadgeColor;
}

/**
 * A status's id, among the instance's statuses (`protocol-statuses.ts`); the defaults are
 * draft, submitted, approved and archived.
 */
export type StudyStatus = string;

/** One change of a protocol's status (`statusHistory`): to which, when (ISO; empty when unknown), by whom. */
export interface StatusChange {
  status: string;
  at: string;
  by?: string;
}

export interface Author {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  profession: string;
  email: string;
  orcid: string;
  /**
   * Added with the people directory's wider entry (`LIBRARY_AUTHOR_FIELDS`): absent on an
   * author saved before, read as empty. The profession typed for "other" and the specialty
   * are also written in each language (`translations`).
   */
  title?: string;
  professionOther?: string;
  specialty?: string;
  phone?: string;
  website?: string;
  scopusId?: string;
  translations?: LabelTranslations<"professionOther" | "specialty">;
  /**
   * Where the person works, one line each as an article gives it, in each language
   * (`person.ts`). An author saved before had one `institution`: `migrateProject` makes it
   * the first line.
   */
  affiliations?: PersonAffiliation[];
  /**
   * `lineageId` of the entry of the app's author directory this author was added from or
   * saved to (`author-library.ts`). Optional: absent for an author never linked, and in
   * protocols saved before the directory, which need no migration.
   */
  libraryLineageId?: string;
}

export interface GeneralInfo {
  acronym: string;
  title: string;
  /** A few lines on what the protocol is about; shown on its dashboard card and in reports. */
  description: string;
  authors: Author[];
  studyType: StudyType | "";
  studyTypeOther: string;
  studyObjective: StudyObjective | "";
  studyObjectiveOther: string;
  startDate: string;
  endDate: string;
  version: string;
  status: StudyStatus | "";
}

export interface ContextSection {
  content: string;
}

export interface ObjectivesSection {
  primaryObjective: string;
  secondaryObjectives: string[];
  primaryEndpoint: string;
  secondaryEndpoints: string[];
}

// ── Criteria (aligned with linkr-v2) ──

export type CriteriaOperator = "AND" | "OR";

export type CriterionType =
  | "age"
  | "sex"
  | "death"
  | "period"
  | "duration"
  | "care_site"
  | "concept"
  | "text";

export interface AgeCriteriaConfig {
  ageReference: "admission" | "current";
  min?: number;
  max?: number;
}

export interface SexCriteriaConfig {
  values: string[];
}

export interface DeathCriteriaConfig {
  isDead: boolean;
  deathReference: "visit" | "visit_detail";
}

export interface PeriodCriteriaConfig {
  startDate?: string;
  endDate?: string;
}

export type DurationUnit = "hours" | "days";

export interface DurationCriteriaConfig {
  durationLevel: "visit" | "visit_detail";
  durationUnit?: DurationUnit;
  minDays?: number;
  maxDays?: number;
}

export interface CareSiteItem {
  id: string;
  label: string;
}

export interface CareSiteCriteriaConfig {
  careSiteLevel: "visit" | "visit_detail";
  items: CareSiteItem[];
}

export type ValueOperator = "" | "gt" | "lt" | "eq" | "gte" | "lte" | "between";

export interface ConceptCriteriaConfig {
  eventTableLabel: string;
  conceptSetId?: string;
  conceptSetName?: string;
  conceptIds: string[];
  conceptNames: Record<string, string>;
  valueOperator?: ValueOperator;
  valueMin?: number;
  valueMax?: number;
  valueString?: string;
  minOccurrences?: number;
}

export interface TextCriteriaConfig {
  description: string;
}

export type CriteriaConfig =
  | AgeCriteriaConfig
  | SexCriteriaConfig
  | DeathCriteriaConfig
  | PeriodCriteriaConfig
  | DurationCriteriaConfig
  | CareSiteCriteriaConfig
  | ConceptCriteriaConfig
  | TextCriteriaConfig;

export interface CriterionNode {
  kind: "criterion";
  id: string;
  type: CriterionType;
  config: CriteriaConfig;
  operator: CriteriaOperator;
  exclude: boolean;
  enabled: boolean;
}

export interface CriteriaGroupNode {
  kind: "group";
  id: string;
  label?: string;
  operator: CriteriaOperator;
  children: CriteriaTreeNode[];
  exclude: boolean;
  enabled: boolean;
}

export type CriteriaTreeNode = CriterionNode | CriteriaGroupNode;

export type CriteriaData = CriteriaGroupNode;

// ── Variables ──

export type VariableRole =
  | "primary_outcome"
  | "secondary_outcome"
  | "exposure"
  | "covariate"
  | "confounder"
  | "descriptor";

export type VariableDataType =
  | "continuous"
  | "categorical"
  | "binary"
  | "ordinal"
  | "date"
  | "text";

export type AggregateFunction =
  | "first"
  | "last"
  | "max"
  | "min"
  | "mean"
  | "median"
  | "presence"
  | "duration"
  | "count"
  | "sum";

export type ComputedVariableKind = "age" | "sex" | "visit_duration" | "unit_duration";

export interface VariableDefinition {
  id: string;
  /** Shown where a language has no name of its own; see `translations`. */
  name: string;
  /** The name and description written in each language (localized-labels.ts). */
  translations?: LabelTranslations<"name" | "description">;
  sqlId?: string;
  description: string;
  role: VariableRole;
  dataType: VariableDataType | "";
  variableType: "concept_set" | "computed";
  conceptSetId?: string;
  conceptSetName?: string;
  excludedConceptIds: string[];
  customConceptName?: string;
  computedKind?: ComputedVariableKind;
  temporalAnchor: string;
  timeWindowStart?: number;
  timeWindowEnd?: number;
  timeWindowUnit: "hours" | "days" | "weeks" | "months" | "years";
  aggregateFunction: AggregateFunction | "";
  unit: string;
  order: number;
}

// ── Analysis ──

export type AnalysisType =
  | "table_1"
  | "logistic_regression"
  | "linear_regression"
  | "cox_regression"
  | "kaplan_meier"
  | "psm"
  | "random_forest"
  | "chi2_fisher"
  | "ttest_wilcoxon"
  | "anova"
  | "neural_network"
  | "xgboost"
  | "other";

export interface AnalysisItem {
  id: string;
  type: AnalysisType;
  name: string;
  description: string;
  /** Labels written in French and English; `name` and `description` are shown where a language has none (localized-labels.ts). */
  translations?: LabelTranslations<"name" | "description">;
  outcomeVariableId: string;
  exposureVariableIds: string[];
  covariateVariableIds: string[];
  groupVariableId?: string;
  timeVariableId?: string;
  variableIds?: string[];
  variable1Id?: string;
  variable2Id?: string;
  endpointType: "primary" | "secondary" | "other" | "";
  order: number;
}

export interface AnalysisSection {
  software: string;
  analyses: AnalysisItem[];
}

// ── Timeline ──

export interface TimelinePhase {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  description: string;
  /** Labels written in French and English; `name` and `description` are shown where a language has none (localized-labels.ts). */
  translations?: LabelTranslations<"name" | "description">;
  color: string;
  order: number;
}

export interface TimelineData {
  projectStartDate: string;
  projectEndDate: string;
  phases: TimelinePhase[];
}

// ── Data Sources ──

export interface DataSourcesSection {
  studyDesign: "monocentric" | "multicentric" | "";
  description: string;
}

// ── Schema Mapping (simplified from linkr-v2) ──

export interface PatientTableMapping {
  table: string;
  idColumn: string;
  birthDateColumn: string;
  birthYearColumn: string;
  genderColumn: string;
  deathDateColumn: string;
}

export interface VisitTableMapping {
  table: string;
  idColumn: string;
  patientIdColumn: string;
  startDateColumn: string;
  endDateColumn: string;
  careSiteColumn: string;
}

export interface EventTableMapping {
  table: string;
  conceptIdColumn: string;
  valueColumn: string;
  valueStringColumn: string;
  dateColumn: string;
  patientIdColumn: string;
  visitIdColumn: string;
}

export interface ConceptDictionaryMapping {
  key: string;
  table: string;
  idColumn: string;
  nameColumn: string;
  codeColumn: string;
  vocabularyColumn: string;
}

export interface GenderValues {
  male: string;
  female: string;
  unknown: string;
}

/**
 * Which model a protocol's mapping came from: `omop-5.4` (the default a new protocol
 * starts on), `custom`, or the id of a data model of the library (cast). `omop-5.3`,
 * `mimic-iv` and `mimic-iii` were built-in models until Study Designer left them to
 * Linkr's catalog; protocols saved with them keep their mapping and read them still.
 */
export type SchemaPresetId =
  | "omop-5.4"
  | "omop-5.3"
  | "mimic-iv"
  | "mimic-iii"
  | "custom";

export interface SchemaMapping {
  presetId: SchemaPresetId;
  presetLabel: string;
  patientTable: PatientTableMapping;
  visitTable: VisitTableMapping;
  eventTables: Record<string, EventTableMapping>;
  conceptTables: ConceptDictionaryMapping[];
  genderValues: GenderValues;
}

// ── Schema Presets (user-saved) ──

export interface SchemaPresetSaved {
  /** Local key. */
  id: string;
  label: string;
  mapping: SchemaMapping;
  /** Readable identifier, Linkr's `entityId`: the name of its exported file. */
  entityId: string;
  /**
   * Identity across browsers and with Linkr, as a protocol's `lineageId`: kept
   * through renames, exports and imports, so importing the same schema again is
   * recognized. A copy gets a new one.
   */
  lineageId: string;
  /** For a copy: the lineage of the schema it was copied from. */
  parentLineageId?: string | null;
  description?: string;
  /** Author-declared version, Linkr's `version` ("0.1.0"). */
  version?: string;
  createdAt?: string;
  /** Last change, from when models could be edited in Study Designer; Linkr's own when it carries one. */
  updatedAt?: string;
  /** Who saved or imported it (the profile), as on protocols; an imported schema keeps its author. */
  createdBy?: string;
  createdByDetails?: AuthorDetails;
  /**
   * The Linkr files this schema was imported from. Study Designer shows only part
   * of a Linkr mapping (no notes, unit stays, joins or SQL expressions), so an export
   * gives these back as they came. A model edited in Study Designer before data
   * models became read-only here has no `mapping` (it was dropped on the edit).
   */
  linkr?: LinkrPresetSource;
}

export interface LinkrPresetSource {
  /** `entity.json`, as read (identity and provenance). */
  manifest: Record<string, unknown>;
  /** `mapping.json`, as read: format v1 or v2. Absent when the mapping was edited in an older Study Designer. */
  mapping?: Record<string, unknown>;
  /** `schema.ddl`. */
  ddl?: string;
}

// ── Regulatory ──

export interface RegulatorySection {
  regulatoryProcedures: string;
}

// ── Sample Size ──

export interface SampleSizeSection {
  content: string;
}

// ── Missing Data ──

export interface MissingDataSection {
  content: string;
}

// ── References ──

export type ReferenceType = "article" | "book" | "chapter" | "conference" | "thesis" | "report" | "web" | "other";

export interface ReferenceItem {
  id: string;
  type: ReferenceType;
  authors: string;
  title: string;
  journal: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  text: string;
  order: number;
}

// ── Concept Set (OHDSI format) ──

export interface ConceptSetItem {
  concept: {
    conceptId: string;
    conceptName: string;
    domainId: string;
    vocabularyId: string;
    conceptClassId?: string;
    standardConcept?: string;
    conceptCode?: string;
  };
  isExcluded?: boolean;
  includeDescendants?: boolean;
  includeMapped?: boolean;
}

export interface ConceptSetCreatorDetails {
  firstName?: string;
  lastName?: string;
  affiliation?: string;
  profession?: string;
  orcid?: string;
}

export interface ConceptSetMetadata {
  description?: string;
  version?: string;
  createdBy?: string;
  createdDate?: string;
  modifiedBy?: string;
  modifiedDate?: string;
  reviewStatus?: string;
  tags?: string[];
  organization?: string | { name?: string; url?: string };
  translations?: {
    en?: ConceptSetTranslation;
    fr?: ConceptSetTranslation;
  };
  createdByDetails?: ConceptSetCreatorDetails;
  /** Stable id across copies of a dictionary (INDICATE `metadata.uniqueId`). */
  uniqueId?: string;
  /** The dictionary repository the set comes from. */
  sourceRepo?: string;
}

export interface ConceptSetTranslation {
  name: string;
  category: string;
  subcategory?: string;
  shortDescription?: string;
  longDescription?: string;
}

export interface ConceptSet {
  id: string;
  name: string;
  expression: { items: ConceptSetItem[] };
  metadata?: ConceptSetMetadata;
  /**
   * The name of the data dictionary the set was added from (Concept sets page), kept with the
   * protocol: dictionaries are installed per browser. Absent for a set written by hand.
   */
  dictionary?: string;
  retainedUnit?: string;
  retainedUnitLabel?: string;
  retainedValueMin?: number;
  retainedValueMax?: number;
}

// ── Temporal Anchors ──

export type TemporalAnchorType =
  | "admission"
  | "discharge"
  | "unit_admission"
  | "unit_discharge"
  | "variable_event"
  | "text";

export type AnchorOccurrence = "first" | "last" | "each";

export interface AnchorVisitConfig {
  occurrence: AnchorOccurrence;
  visitConceptId?: string;
  careSiteNames?: string[];
}

export interface AnchorVariableEventConfig {
  conceptSetId?: string;
  conceptSetName?: string;
  occurrence: AnchorOccurrence;
}

export interface TemporalAnchor {
  id: string;
  name: string;
  description: string;
  /** Labels written in French and English; `name` and `description` are shown where a language has none (localized-labels.ts). */
  translations?: LabelTranslations<"name" | "description">;
  type: TemporalAnchorType;
  visitConfig?: AnchorVisitConfig;
  variableEventConfig?: AnchorVariableEventConfig;
  order: number;
}

// ── Data collection ──

/**
 * What a data collection column holds. The three identifiers follow OMOP's levels:
 * the patient (`person`), the hospitalization (`visit_occurrence`) and the unit stay
 * (`visit_detail`).
 */
export type DataCollectionColumnKind = "patient_id" | "visit_id" | "visit_detail_id" | "date" | "datetime" | "other";

/** The columns Study Designer proposes by default; their label is translated until the user changes it. */
export type DataCollectionBuiltIn =
  | "patientId"
  | "visitId"
  | "visitDetailId"
  | "birthDate"
  | "admissionDatetime"
  | "dischargeDatetime"
  | "unitAdmissionDatetime"
  | "unitDischargeDatetime";

/** A column of the data collection table, before the variables' columns. */
export interface DataCollectionColumn {
  id: string;
  /** SQL-style identifier: the column's header in the Excel sheet. */
  name: string;
  /** The user's label. Empty: a built-in column shows its translated default label. */
  label: string;
  kind: DataCollectionColumnKind;
  builtIn?: DataCollectionBuiltIn;
}

export interface DataCollectionSection {
  columns: DataCollectionColumn[];
}

// ── Statistical Unit ──

export type StatisticalUnit = "patient" | "visit" | "visit_detail" | "event";

// ── Citation Style ──

export type CitationStyle = "vancouver" | "apa" | "harvard" | "ama" | "ieee" | "chicago" | "mla" | "nature";

// ── Main Protocol ──

export interface StudyProtocol {
  /** Local key: names the protocol in this browser and in its URLs. */
  id: string;
  /**
   * The protocol's identity across browsers, as Linkr's `lineageId`: minted once at
   * creation, kept through renames, backups and imports, so importing a backup on
   * another computer recognizes the same protocol. A duplicate gets a new one.
   */
  lineageId: string;
  /** For a duplicate: the lineage of the protocol it was copied from. */
  parentLineageId?: string;
  /** Who created the protocol, a snapshot of their profile (`src/lib/user-profile.ts`), as in Linkr. */
  createdBy?: string;
  createdByDetails?: AuthorDetails;
  /** Tags shown on the protocol's card and filtered on, as Linkr's badges. */
  badges?: ProtocolBadge[];
  /** Each change of its status, oldest first (`withStatusHistory`). */
  statusHistory?: StatusChange[];
  name: string;
  createdAt: string;
  updatedAt: string;
  generalInfo: GeneralInfo;
  context: ContextSection;
  objectives: ObjectivesSection;
  criteria: CriteriaData;
  variables: VariableDefinition[];
  analysis: AnalysisSection;
  timeline: TimelineData;
  dataSources: DataSourcesSection;
  schema: SchemaMapping;
  conceptSets: ConceptSet[];
  statisticalUnit: StatisticalUnit;
  eventDescription: string;
  regulatory: RegulatorySection;
  sampleSize: SampleSizeSection;
  missingData: MissingDataSection;
  anchors: TemporalAnchor[];
  references: ReferenceItem[];
  citationStyle: CitationStyle;
  /** The data collection table's own columns (identifiers, dates), in order. */
  dataCollection: DataCollectionSection;
  /**
   * The SQL files of the Scripts page, once the user added, renamed, deleted or edited
   * one; absent while they are the three the protocol generates (`scripts.ts`).
   */
  scripts?: ProtocolScript[];
  /**
   * Files attached to the protocol (figures, PDFs…): their details here, their bytes in
   * IndexedDB (`attachment-store.ts`). A Markdown text names one `attachments/<fileName>`.
   * Absent on a protocol saved before attachments: none.
   */
  attachments?: ProtocolAttachment[];
  /**
   * The protocol's structure: its sections, groups and their names
   * (`protocol-template.ts`). Absent: the default template, today's structure.
   */
  template?: ProtocolTemplate;
  /** The Summary's README in each language: what the protocol is for, how to read it (Markdown, with attachments; `readme.ts`). */
  readme?: Readme;
  /** Its free texts in each language (`protocol-texts.ts`); absent: one value each, for both. */
  texts?: ProtocolTexts;
  /** Under which terms the protocol may be reused; absent: none given (all rights reserved). */
  license?: ProtocolLicense;
  /**
   * The Summary's to-do list and notes: the protocol's working material, kept in its backup
   * but never in its documents or its Linkr project.
   */
  tasks?: ProtocolTask[];
  notes?: string;
  /**
   * The values of the fields of the template's own pages, by field id (`template-fields.ts`).
   * Kept as written: a field the template no longer has keeps its value. Absent until one is
   * written.
   */
  fields?: Record<string, unknown>;
  /** The budget's lines and rates, when its template has a Budget field (`budget.ts`). */
  budget?: ProtocolBudget;
}

/** A task of the protocol's to-do list. */
export interface ProtocolTask {
  id: string;
  text: string;
  done: boolean;
}

/**
 * A protocol's licence, in the shape of Linkr's `EntityLicense`, so that a protocol published
 * to a catalog carries it as Linkr's entities do. A standard licence is named by its SPDX id
 * and read at its official address; `custom` has a name and the text typed.
 */
export interface ProtocolLicense {
  id: "CC-BY-4.0" | "CC-BY-SA-4.0" | "CC0-1.0" | "custom";
  name?: string;
  text?: string;
}

/** A file attached to a protocol. */
export interface ProtocolAttachment {
  /**
   * Key of the file's bytes in IndexedDB. Kept by duplicates, backups and imports: two
   * protocols that hold the same id share the bytes, which are never changed.
   */
  id: string;
  /** Unique in the protocol, written as typed but safe in a link and a ZIP (`attachmentFileName`). */
  fileName: string;
  mimeType: string;
  /** In bytes. */
  size: number;
  description: string;
  translations?: LabelTranslations<"description">;
  createdAt: string;
}

/** One of the SQL files the protocol generates. */
export type GeneratedScriptKey = "cohort" | "filteredViews" | "wideFormat";

/** A file of the Scripts page. */
export interface ProtocolScript {
  id: string;
  /** The file name, with its extension (`0_cohort.sql`). */
  name: string;
  /** The generated file it is, if it is one. */
  generated?: GeneratedScriptKey;
  /**
   * The user's SQL. Absent on a generated file the user has not edited: its SQL is
   * then generated from the protocol each time.
   */
  sql?: string;
}

// ── App State ──

export interface StudyDesignerState {
  projects: StudyProtocol[];
  activeProjectId: string | null;
  /** A built-in page's `SectionId`, or the id of one of the protocol template's own pages. */
  activeSectionId: string;
  sidebarCollapsed: boolean;
  view: "dashboard" | "editor";
  editMode: boolean;
}

// ── Actions ──

export type StudyDesignerAction =
  | { type: "SET_ACTIVE_PROJECT"; projectId: string }
  | { type: "SET_ACTIVE_SECTION"; sectionId: string }
  | { type: "TOGGLE_SIDEBAR" }
  | { type: "CREATE_PROJECT"; project: StudyProtocol }
  | { type: "DELETE_PROJECT"; projectId: string }
  | { type: "RENAME_PROJECT"; projectId: string; name: string }
  | { type: "APPLY_ROUTE"; route: import("./routes").Route }
  | { type: "DUPLICATE_PROJECT"; projectId: string; copyLabel: string; open?: boolean; authored?: Authored }
  | { type: "UPDATE_SECTION"; projectId: string; section: keyof StudyProtocol; data: unknown }
  | { type: "IMPORT_PROJECTS"; projects: StudyProtocol[]; replace: boolean }
  /** `asStored`: the protocol as stored (an import), not as a page in one language changed it (`protocol-texts.ts`). */
  | { type: "REPLACE_PROJECT"; project: StudyProtocol; asStored?: boolean }
  | { type: "SET_VIEW"; view: "dashboard" | "editor" }
  | { type: "TOGGLE_EDIT_MODE" }
  | { type: "LOAD_STATE"; state: StudyDesignerState }
  /** Another tab saved `theirs`; `base`: the stored protocols as this tab last read or wrote them (`tab-sync.ts`). */
  | { type: "MERGE_STORED"; theirs: StudyProtocol[]; base: StudyProtocol[] };
