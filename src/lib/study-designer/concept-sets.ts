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

/**
 * The data dictionary a protocol's set comes from, or "" for a set written by hand: the name
 * kept when it was added, else, for a set added before that was kept, its repository's name.
 */
export function conceptSetDictionary(set: ConceptSet): string {
  if (set.dictionary?.trim()) return set.dictionary.trim();
  const repo = set.metadata?.sourceRepo?.trim();
  if (!repo) return "";
  return repo.replace(/\.git$/, "").replace(/\/+$/, "").split("/").pop() ?? "";
}

export function getConceptSetOrganization(set: ConceptSet): string {
  const org = set.metadata?.organization;
  if (!org) return "";
  return typeof org === "string" ? org : org.name ?? "";
}

/** The languages a set's labels are written in. */
export const CONCEPT_SET_LANGUAGES = ["fr", "en"] as const;
export type ConceptSetLanguage = (typeof CONCEPT_SET_LANGUAGES)[number];

/** The labels of a set that are written per language. */
export type ConceptSetLabelField = "name" | "category" | "subcategory" | "shortDescription";

/**
 * A label as written in one language, for its field in the set's page. A set
 * with no translation at all (made before labels had languages) shows its
 * `name` in every language; once a set has translations, a language not yet
 * written is empty.
 */
export function getConceptSetLabel(
  set: ConceptSet,
  lang: ConceptSetLanguage,
  field: ConceptSetLabelField,
): string {
  const translations = set.metadata?.translations;
  const current = translations?.[lang];
  if (field === "name") return current ? current.name : translations ? "" : set.name;
  return current?.[field] ?? "";
}

/**
 * A set with one of its labels changed in one language. Labels live in
 * `metadata.translations` (the data dictionary format). `name` stays the name
 * shown where a language has none: the English one, else the French one.
 */
export function setConceptSetLabel(
  set: ConceptSet,
  lang: ConceptSetLanguage,
  field: ConceptSetLabelField,
  value: string,
): ConceptSet {
  const translations = set.metadata?.translations;
  const previous = translations?.[lang];
  const translation = { ...(previous ?? { name: translations ? "" : set.name, category: "" }) };
  if (field === "subcategory" || field === "shortDescription") {
    if (value) translation[field] = value;
    else delete translation[field];
  } else {
    translation[field] = value;
  }
  const next = { ...translations, [lang]: translation };
  let name = set.name;
  if (field === "name") {
    // A name of its own (a set made before labels had languages) is kept until an English one is written.
    const follows = !set.name || set.name === translations?.fr?.name || set.name === translations?.en?.name;
    name = next.en?.name || (follows ? next.fr?.name ?? "" : set.name);
  }
  return { ...set, name, metadata: { ...set.metadata, translations: next } };
}

/** A new set written in the protocol, empty, its labels ready in every language. */
export function createConceptSet(id: string): ConceptSet {
  const translations = Object.fromEntries(CONCEPT_SET_LANGUAGES.map((lang) => [lang, { name: "", category: "" }]));
  return { id, name: "", expression: { items: [] }, metadata: { translations } };
}

/** Whether a set has no name in any language and no concept: what is left of one created then dropped. */
export function isBlankConceptSet(set: ConceptSet): boolean {
  return (
    set.expression.items.length === 0 &&
    !set.name.trim() &&
    CONCEPT_SET_LANGUAGES.every((lang) => !getConceptSetLabel(set, lang, "name").trim())
  );
}

/** Whether another set of the protocol already has this name in this language (case and spaces ignored). */
export function isConceptSetNameTaken(
  sets: ConceptSet[],
  setId: string,
  lang: ConceptSetLanguage,
  name: string,
): boolean {
  const key = name.trim().toLocaleLowerCase(lang);
  if (!key) return false;
  return sets.some((s) => s.id !== setId && getConceptSetName(s, lang).trim().toLocaleLowerCase(lang) === key);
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
  "items",
  "dictionary",
  "version",
  "status",
  "retainedUnit",
  "retainedRange",
  "organization",
] as const;

export type ConceptSetColumnId = (typeof CONCEPT_SET_COLUMN_IDS)[number];

const SET_COLUMNS_HIDDEN_BY_DEFAULT: ConceptSetColumnId[] = ["version", "status", "organization"];

export const DEFAULT_CONCEPT_SET_COLUMNS: Record<string, boolean> = Object.fromEntries(
  CONCEPT_SET_COLUMN_IDS.map((id) => [id, !SET_COLUMNS_HIDDEN_BY_DEFAULT.includes(id)]),
);
