/**
 * The placeholders a Word template may use, kept apart from the export itself so
 * screens can list them without loading docxtemplater.
 */

/** Placeholders are written `[[tag]]` in the document. */
export const TEMPLATE_DELIMITERS = { start: "[[", end: "]]" } as const;

export const TEMPLATE_PLACEHOLDERS = [
  { tag: "acronym", descKey: "sd.export.tpl.acronym" },
  { tag: "title", descKey: "sd.export.tpl.title" },
  { tag: "version", descKey: "sd.export.tpl.version" },
  { tag: "status", descKey: "sd.export.tpl.status" },
  { tag: "study_type", descKey: "sd.export.tpl.studyType" },
  { tag: "start_date", descKey: "sd.export.tpl.startDate" },
  { tag: "end_date", descKey: "sd.export.tpl.endDate" },
  { tag: "authors", descKey: "sd.export.tpl.authors" },
  { tag: "context", descKey: "sd.export.tpl.context" },
  { tag: "primary_objective", descKey: "sd.export.tpl.primaryObjective" },
  { tag: "primary_endpoint", descKey: "sd.export.tpl.primaryEndpoint" },
  { tag: "secondary_objectives", descKey: "sd.export.tpl.secondaryObjectives" },
  { tag: "secondary_endpoints", descKey: "sd.export.tpl.secondaryEndpoints" },
  { tag: "inclusion_criteria", descKey: "sd.export.tpl.inclusionCriteria" },
  { tag: "non_inclusion_criteria", descKey: "sd.export.tpl.nonInclusionCriteria" },
  { tag: "anchors", descKey: "sd.export.tpl.anchors" },
  { tag: "variables", descKey: "sd.export.tpl.variables" },
  { tag: "software", descKey: "sd.export.tpl.software" },
  { tag: "sample_size", descKey: "sd.export.tpl.sampleSize" },
  { tag: "missing_data", descKey: "sd.export.tpl.missingData" },
  { tag: "regulatory", descKey: "sd.export.tpl.regulatory" },
  { tag: "data_sources", descKey: "sd.export.tpl.dataSources" },
  { tag: "references", descKey: "sd.export.tpl.references" },
  { tag: "concept_sets", descKey: "sd.export.tpl.conceptSets" },
] as const;

export type TemplatePlaceholderTag = (typeof TEMPLATE_PLACEHOLDERS)[number]["tag"];
