import type { ColumnVisibility } from "@/lib/data-table";
import type { ConceptSet, ConceptSetItem } from "./types";
import type { AthenaConcept } from "./vocabularies/athena";

/** Where the concept table remembers which columns are shown, for every set. */
export const CONCEPT_COLUMNS_STORAGE_KEY = "linkr-sd-concept-columns";

export const CONCEPT_COLUMN_IDS = [
  "conceptId",
  "conceptName",
  "domainId",
  "vocabularyId",
  "conceptClassId",
  "conceptCode",
  "standardConcept",
  "isExcluded",
  "includeDescendants",
  "includeMapped",
] as const;

export type ConceptColumnId = (typeof CONCEPT_COLUMN_IDS)[number];

const HIDDEN_BY_DEFAULT: ConceptColumnId[] = ["conceptClassId", "includeMapped"];

export const DEFAULT_CONCEPT_COLUMNS: ColumnVisibility = Object.fromEntries(
  CONCEPT_COLUMN_IDS.map((id) => [id, !HIDDEN_BY_DEFAULT.includes(id)]),
);

/**
 * The `domain_id` values of the OMOP vocabularies' DOMAIN table that a concept
 * set's concepts usually belong to (OMOP CDM v5.4).
 */
export const OMOP_DOMAINS = [
  "Condition",
  "Device",
  "Drug",
  "Ethnicity",
  "Gender",
  "Meas Value",
  "Measurement",
  "Observation",
  "Procedure",
  "Race",
  "Spec Anatomic Site",
  "Specimen",
  "Unit",
  "Visit",
] as const;

/** The domains a concept can be given: the OMOP list, plus its own if it is another one. */
export function domainOptions(current: string): string[] {
  const list: string[] = [...OMOP_DOMAINS];
  if (current && !list.includes(current)) list.push(current);
  return list;
}

/** OMOP `standard_concept`: S standard, C classification, empty for a non-standard concept. */
export const STANDARD_CONCEPT_VALUES = ["S", "C", ""] as const;

export function createEmptyConceptItem(): ConceptSetItem {
  return {
    concept: { conceptId: "", conceptName: "", domainId: "", vocabularyId: "", conceptCode: "" },
    isExcluded: false,
    includeDescendants: false,
    includeMapped: false,
  };
}

/**
 * A concept found in the imported OHDSI vocabularies, as a set's item: its
 * CONCEPT row as stored (id, name, domain, vocabulary, class, code, standard
 * flag), with the set's flags.
 */
export function conceptItemFromVocabulary(
  concept: AthenaConcept,
  flags: Pick<ConceptSetItem, "isExcluded" | "includeDescendants" | "includeMapped"> = {},
): ConceptSetItem {
  return cleanConceptItem({
    concept: {
      conceptId: String(concept.conceptId),
      conceptName: concept.conceptName,
      domainId: concept.domainId,
      vocabularyId: concept.vocabularyId,
      conceptClassId: concept.conceptClassId,
      standardConcept: concept.standardConcept,
      conceptCode: concept.conceptCode,
    },
    ...flags,
  });
}

/** A new local concept, with the id proposed for it (empty when none is free). */
export function createCustomConceptItem(id: number | null): ConceptSetItem {
  const item = createEmptyConceptItem();
  item.concept.conceptId = id === null ? "" : String(id);
  return item;
}

/**
 * A local concept as saved: its id written without spaces, and none of what an
 * OHDSI concept has and a local one has not. It is in no hierarchy and maps to
 * nothing, so descendants, mapped concepts and an exclusion would select nothing
 * more; it carries no standard flag or class (`standard_concept` stays empty, as
 * for the local codes Linkr writes).
 */
export function cleanCustomConceptItem(item: ConceptSetItem): ConceptSetItem {
  const clean = cleanConceptItem(item);
  const { conceptClassId: _class, standardConcept: _standard, ...concept } = clean.concept;
  return {
    concept: { ...concept, conceptId: concept.conceptId.replace(/[\s\u00a0\u202f\u2009]/g, "") },
    isExcluded: false,
    includeDescendants: false,
    includeMapped: false,
  };
}

function mapItems(sets: ConceptSet[], setId: string, fn: (items: ConceptSetItem[]) => ConceptSetItem[]): ConceptSet[] {
  return sets.map((s) => (s.id === setId ? { ...s, expression: { ...s.expression, items: fn(s.expression.items) } } : s));
}

/** Replaces the concept at `index` of a set, or appends it when `index` is null. */
export function saveConceptItem(sets: ConceptSet[], setId: string, index: number | null, item: ConceptSetItem): ConceptSet[] {
  return mapItems(sets, setId, (items) =>
    index === null ? [...items, item] : items.map((it, i) => (i === index ? item : it)),
  );
}

export function removeConceptItem(sets: ConceptSet[], setId: string, index: number): ConceptSet[] {
  return mapItems(sets, setId, (items) => items.filter((_, i) => i !== index));
}

/** A concept with its text fields trimmed, and empty optional fields dropped. */
export function cleanConceptItem(item: ConceptSetItem): ConceptSetItem {
  const c = item.concept;
  const concept: ConceptSetItem["concept"] = {
    conceptId: c.conceptId.trim(),
    conceptName: c.conceptName.trim(),
    domainId: c.domainId.trim(),
    vocabularyId: c.vocabularyId.trim(),
  };
  if (c.conceptClassId?.trim()) concept.conceptClassId = c.conceptClassId.trim();
  if (c.standardConcept?.trim()) concept.standardConcept = c.standardConcept.trim();
  if (c.conceptCode?.trim()) concept.conceptCode = c.conceptCode.trim();
  return {
    ...item,
    concept,
    isExcluded: !!item.isExcluded,
    includeDescendants: !!item.includeDescendants,
    includeMapped: !!item.includeMapped,
  };
}
