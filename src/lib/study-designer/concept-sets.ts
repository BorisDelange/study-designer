import type { ConceptSet, ConceptSetItem } from "./types";

// ── Dictionary Sources ──

const INDICATE_PAGES_URL =
  "https://indicate-eu.github.io/data-dictionary-content";

const INDICATE_RAW_URL =
  "https://raw.githubusercontent.com/indicate-eu/data-dictionary-content/main";

const INDICATE_CATALOG_URL = `${INDICATE_PAGES_URL}/data.json`;

export interface DictionarySource {
  id: string;
  nameKey: string;
  descKey: string;
  catalogUrl: string;
  baseUrl: string;
}

export const DICTIONARY_SOURCES: DictionarySource[] = [
  {
    id: "indicate",
    nameKey: "sd.dictionary.indicateName",
    descKey: "sd.dictionary.indicateDesc",
    catalogUrl: INDICATE_CATALOG_URL,
    baseUrl: INDICATE_RAW_URL,
  },
];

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

// ── Catalog fetching ──

let catalogCache: ConceptSet[] | null = null;

export async function fetchIndicateCatalog(): Promise<ConceptSet[]> {
  if (catalogCache) return catalogCache;

  const response = await fetch(INDICATE_CATALOG_URL);
  if (!response.ok) throw new Error(`Failed to fetch catalog: ${response.status}`);

  const data = await response.json();

  const rawSets = Array.isArray(data)
    ? data
    : data.conceptSets || data.concept_sets || [];

  const sets: ConceptSet[] = rawSets.map(normalizeConceptSet);

  catalogCache = sets;
  return sets;
}

export async function fetchDictionaryCatalog(source: DictionarySource): Promise<ConceptSet[]> {
  const response = await fetch(source.catalogUrl);
  if (!response.ok) throw new Error(`Failed to fetch catalog: ${response.status}`);

  const data = await response.json();
  const rawSets = Array.isArray(data)
    ? data
    : data.conceptSets || data.concept_sets || [];

  return rawSets.map(normalizeConceptSet);
}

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

export async function fetchResolvedConcepts(
  setId: string,
  baseUrl: string = INDICATE_RAW_URL,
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

export function clearCatalogCache(): void {
  catalogCache = null;
}
