import type { ConceptSet, ConceptSetItem } from "./types";

// ── Normalization ──

export function normalizeConceptSet(raw: any): ConceptSet {
  const items = (raw.expression?.items ?? []).map((item: any) => ({
    ...item,
    concept: {
      ...item.concept,
      conceptId: String(item.concept?.conceptId ?? ""),
    },
  }));
  return {
    ...raw,
    id: String(raw.id),
    expression: { items },
  };
}

// ── Resolved concepts ──

const resolvedCache = new Map<string, ConceptSetItem[]>();

/**
 * A set's resolved concepts, as INDICATE publishes them next to its concept sets
 * (`<baseUrl>/concept_sets_resolved/<setId>.json`). `baseUrl` comes from the
 * installed dictionary (`resolvedBaseUrl`).
 */
export async function fetchResolvedConcepts(
  setId: string,
  baseUrl: string,
): Promise<ConceptSetItem[]> {
  const cacheKey = `${baseUrl}:${setId}`;
  const cached = resolvedCache.get(cacheKey);
  if (cached) return cached;

  const url = `${baseUrl}/concept_sets_resolved/${setId}.json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch resolved concepts: ${response.status}`);

  const data = await response.json();

  // The INDICATE format is { conceptSetId, resolvedConcepts: [...] }
  // where each entry is a flat concept object (not wrapped in { concept: ... })
  let rawItems: any[];
  if (Array.isArray(data)) {
    rawItems = data;
  } else if (Array.isArray(data.resolvedConcepts)) {
    rawItems = data.resolvedConcepts;
  } else if (Array.isArray(data.items)) {
    rawItems = data.items;
  } else {
    rawItems = [];
  }

  const items: ConceptSetItem[] = rawItems.map((item: any) => {
    // If item already has a `concept` wrapper, use it
    if (item.concept) {
      return {
        ...item,
        concept: {
          ...item.concept,
          conceptId: String(item.concept.conceptId ?? ""),
        },
      };
    }
    // Otherwise, the item IS the concept (flat format from resolvedConcepts)
    return {
      concept: {
        conceptId: String(item.conceptId ?? ""),
        conceptName: item.conceptName ?? "",
        domainId: item.domainId ?? "",
        vocabularyId: item.vocabularyId ?? "",
        conceptClassId: item.conceptClassId,
        standardConcept: item.standardConcept,
        conceptCode: item.conceptCode,
      },
      isExcluded: false,
      includeDescendants: false,
      includeMapped: false,
    };
  });

  resolvedCache.set(cacheKey, items);
  return items;
}

// ── Helpers ──

export function getConceptSetName(
  set: ConceptSet,
  locale: string,
): string {
  const trans = set.metadata?.translations;
  if (trans) {
    const localized = locale === "fr" ? trans.fr : trans.en;
    if (localized?.name) return localized.name;
  }
  return set.name;
}

export function getConceptSetCategory(
  set: ConceptSet,
  locale: string,
): string {
  const trans = set.metadata?.translations;
  if (trans) {
    const localized = locale === "fr" ? trans.fr : trans.en;
    if (localized?.category) return localized.category;
  }
  return "";
}

export function getConceptSetSubcategory(
  set: ConceptSet,
  locale: string,
): string {
  const trans = set.metadata?.translations;
  if (trans) {
    const localized = locale === "fr" ? trans.fr : trans.en;
    if (localized?.subcategory) return localized.subcategory;
  }
  return "";
}

export function getConceptSetOrganization(set: ConceptSet): string {
  const org = set.metadata?.organization;
  if (!org) return "";
  return typeof org === "string" ? org : org.name ?? "";
}

/** The labels of a set that are written per language. */
export type ConceptSetLabelField = "name" | "category" | "subcategory";

/**
 * A set with one of its labels changed, in the page's language. Labels live in
 * `metadata.translations` (the data dictionary format); a set with no
 * translation in this language keeps its name in `name`, and gets a
 * translation the first time a category or subcategory is given to it.
 */
export function setConceptSetLabel(
  set: ConceptSet,
  locale: string,
  field: ConceptSetLabelField,
  value: string,
): ConceptSet {
  const lang = locale === "fr" ? "fr" : "en";
  const current = set.metadata?.translations?.[lang];
  if (field === "name" && !current) return { ...set, name: value };
  const translation = { ...(current ?? { name: set.name, category: "" }) };
  if (field === "subcategory") {
    if (value) translation.subcategory = value;
    else delete translation.subcategory;
  } else {
    translation[field] = value;
  }
  return {
    ...set,
    metadata: {
      ...set.metadata,
      translations: { ...set.metadata?.translations, [lang]: translation },
    },
  };
}

/** The categories the sets carry in this language, sorted, each once. */
export function conceptSetCategories(sets: ConceptSet[], locale: string): string[] {
  return [...new Set(sets.map((s) => getConceptSetCategory(s, locale)).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, locale),
  );
}

/** A set's retained values: "0 – 300", "≥ 0", "≤ 300", or empty. */
export function formatRetainedRange(min: number | undefined, max: number | undefined): string {
  const hasMin = typeof min === "number" && Number.isFinite(min);
  const hasMax = typeof max === "number" && Number.isFinite(max);
  if (hasMin && hasMax) return `${min} – ${max}`;
  if (hasMin) return `≥ ${min}`;
  if (hasMax) return `≤ ${max}`;
  return "";
}

// ── The protocol's table of sets ──

/** Where the table of concept sets remembers which columns are shown. */
export const CONCEPT_SET_COLUMNS_STORAGE_KEY = "linkr-sd-concept-set-columns";

export const CONCEPT_SET_COLUMN_IDS = [
  "category",
  "subcategory",
  "name",
  "conceptCount",
  "retainedUnit",
  "retainedRange",
  "version",
  "reviewStatus",
  "organization",
] as const;

export type ConceptSetColumnId = (typeof CONCEPT_SET_COLUMN_IDS)[number];

const SET_COLUMNS_HIDDEN_BY_DEFAULT: ConceptSetColumnId[] = ["version", "reviewStatus", "organization"];

export const DEFAULT_CONCEPT_SET_COLUMNS: Record<string, boolean> = Object.fromEntries(
  CONCEPT_SET_COLUMN_IDS.map((id) => [id, !SET_COLUMNS_HIDDEN_BY_DEFAULT.includes(id)]),
);
