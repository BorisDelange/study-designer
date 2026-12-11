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

// ── Fetching ──

export async function fetchConceptSetFromUrl(
  url: string,
): Promise<ConceptSet> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
  const raw = await response.json();
  return normalizeConceptSet(raw);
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
