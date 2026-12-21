import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONCEPT_SET_COLUMN_IDS,
  DEFAULT_CONCEPT_SET_COLUMNS,
  conceptSetCategories,
  conceptSetDictionary,
  formatRetainedRange,
  getConceptSetCategory,
  getConceptSetName,
  getConceptSetOrganization,
  getConceptSetSubcategory,
  normalizeConceptSet,
  setConceptSetLabel,
  createConceptSet,
  getConceptSetLabel,
  isBlankConceptSet,
  isConceptSetNameTaken,
  fetchResolvedConcepts,
} from "./concept-sets";
import type { ConceptSet } from "./types";

describe("normalizeConceptSet", () => {
  it("turns numeric ids into strings", () => {
    const set = normalizeConceptSet({
      id: 42,
      name: "Heart rate",
      expression: { items: [{ concept: { conceptId: 3027018, conceptName: "Heart rate" } }] },
    });
    expect(set.id).toBe("42");
    expect(set.expression.items[0].concept.conceptId).toBe("3027018");
  });

  it("tolerates a set without expression", () => {
    expect(normalizeConceptSet({ id: "a", name: "Empty" }).expression.items).toEqual([]);
  });
});

describe("concept set metadata", () => {
  const base: ConceptSet = { id: "1", name: "Heart rate", expression: { items: [] } };

  it("prefers the localized name", () => {
    const set = { ...base, metadata: { translations: { fr: { name: "Fréquence cardiaque", category: "Signes vitaux" } } } };
    expect(getConceptSetName(set, "fr")).toBe("Fréquence cardiaque");
    expect(getConceptSetName(set, "en")).toBe("Heart rate");
  });

  it("reads the organization as text or as an object", () => {
    expect(getConceptSetOrganization({ ...base, metadata: { organization: "INDICATE" } })).toBe("INDICATE");
    expect(getConceptSetOrganization({ ...base, metadata: { organization: { name: "INDICATE", url: "https://x" } } })).toBe("INDICATE");
    expect(getConceptSetOrganization(base)).toBe("");
  });
});

describe("setConceptSetLabel", () => {
  const base: ConceptSet = { id: "1", name: "Heart rate", expression: { items: [] } };
  const translated: ConceptSet = {
    ...base,
    metadata: {
      version: "1.0.0",
      translations: {
        en: { name: "Heart rate", category: "Vitals", subcategory: "Haemodynamics" },
        fr: { name: "Fréquence cardiaque", category: "Paramètres vitaux" },
      },
    },
  };

  it("renames a set without translation in the language written, keeping its own name for the other", () => {
    const renamed = setConceptSetLabel(base, "fr", "name", "FC");
    expect(getConceptSetName(renamed, "fr")).toBe("FC");
    expect(getConceptSetName(renamed, "en")).toBe("Heart rate");
    expect(renamed.name).toBe("Heart rate");
    expect(getConceptSetLabel(renamed, "en", "name")).toBe("");
  });

  it("shows a set without translation under its own name in every language", () => {
    expect(getConceptSetLabel(base, "fr", "name")).toBe("Heart rate");
    expect(getConceptSetLabel(base, "en", "name")).toBe("Heart rate");
    expect(getConceptSetLabel(base, "en", "category")).toBe("");
  });

  it("writes a description per language, and clears it", () => {
    const set = setConceptSetLabel(translated, "en", "shortDescription", "Beats per minute");
    expect(getConceptSetLabel(set, "en", "shortDescription")).toBe("Beats per minute");
    expect(getConceptSetLabel(set, "fr", "shortDescription")).toBe("");
    const cleared = setConceptSetLabel(set, "en", "shortDescription", "");
    expect(cleared.metadata?.translations?.en).toEqual({ name: "Heart rate", category: "Vitals", subcategory: "Haemodynamics" });
  });

  it("renames the translation of the page's language, the other one untouched", () => {
    const renamed = setConceptSetLabel(translated, "fr", "name", "FC");
    expect(getConceptSetName(renamed, "fr")).toBe("FC");
    expect(getConceptSetName(renamed, "en")).toBe("Heart rate");
    expect(renamed.name).toBe("Heart rate");
  });

  it("gives a set its first category in a new translation that keeps its name", () => {
    const set = setConceptSetLabel(base, "fr", "category", "Paramètres vitaux");
    expect(set.metadata?.translations?.fr).toEqual({ name: "Heart rate", category: "Paramètres vitaux" });
    expect(getConceptSetName(set, "fr")).toBe("Heart rate");
    expect(getConceptSetCategory(set, "fr")).toBe("Paramètres vitaux");
    expect(getConceptSetCategory(set, "en")).toBe("");
  });

  it("sets and clears a subcategory, keeping the rest of the metadata", () => {
    const withSub = setConceptSetLabel(translated, "fr", "subcategory", "Hémodynamique");
    expect(getConceptSetSubcategory(withSub, "fr")).toBe("Hémodynamique");
    expect(withSub.metadata?.version).toBe("1.0.0");
    const cleared = setConceptSetLabel(withSub, "en", "subcategory", "");
    expect(cleared.metadata?.translations?.en).toEqual({ name: "Heart rate", category: "Vitals" });
    expect(getConceptSetSubcategory(cleared, "fr")).toBe("Hémodynamique");
  });
});

describe("a set created in the protocol", () => {
  it("starts empty in every language and is blank until named or filled", () => {
    const set = createConceptSet("new");
    expect(set.name).toBe("");
    expect(getConceptSetLabel(set, "fr", "name")).toBe("");
    expect(isBlankConceptSet(set)).toBe(true);
    expect(isBlankConceptSet(setConceptSetLabel(set, "en", "name", "Sedation"))).toBe(false);
  });

  it("takes its fallback name from French while English is empty, then from English", () => {
    let set = createConceptSet("new");
    for (const name of ["S", "Sé", "Sédation"]) set = setConceptSetLabel(set, "fr", "name", name);
    expect(set.name).toBe("Sédation");
    expect(getConceptSetName(set, "en")).toBe("Sédation");
    set = setConceptSetLabel(set, "en", "name", "Sedation");
    expect(set.name).toBe("Sedation");
    expect(getConceptSetName(set, "fr")).toBe("Sédation");
    set = setConceptSetLabel(set, "en", "name", "");
    expect(set.name).toBe("Sédation");
  });
});

describe("isConceptSetNameTaken", () => {
  const sets: ConceptSet[] = [
    setConceptSetLabel({ id: "1", name: "Heart rate", expression: { items: [] } }, "fr", "name", "Fréquence cardiaque"),
    { id: "2", name: "Lactate", expression: { items: [] } },
  ];

  it("finds another set's name in the same language, case and spaces ignored", () => {
    expect(isConceptSetNameTaken(sets, "3", "fr", "  fréquence CARDIAQUE ")).toBe(true);
    expect(isConceptSetNameTaken(sets, "3", "en", "heart rate")).toBe(true);
    expect(isConceptSetNameTaken(sets, "3", "fr", "lactate")).toBe(true);
    expect(isConceptSetNameTaken(sets, "3", "en", "Fréquence cardiaque")).toBe(false);
  });

  it("ignores the set itself and an empty name", () => {
    expect(isConceptSetNameTaken(sets, "1", "fr", "Fréquence cardiaque")).toBe(false);
    expect(isConceptSetNameTaken(sets, "3", "fr", "  ")).toBe(false);
  });
});

describe("conceptSetCategories", () => {
  it("lists each category of the language once, sorted", () => {
    const sets: ConceptSet[] = [
      setConceptSetLabel({ id: "1", name: "A", expression: { items: [] } }, "en", "category", "Vitals"),
      setConceptSetLabel({ id: "2", name: "B", expression: { items: [] } }, "en", "category", "Laboratory"),
      setConceptSetLabel({ id: "3", name: "C", expression: { items: [] } }, "en", "category", "Vitals"),
      { id: "4", name: "D", expression: { items: [] } },
    ];
    expect(conceptSetCategories(sets, "en")).toEqual(["Laboratory", "Vitals"]);
    expect(conceptSetCategories(sets, "fr")).toEqual([]);
  });
});

describe("formatRetainedRange", () => {
  it("reads both bounds, one, or none", () => {
    expect(formatRetainedRange(0, 300)).toBe("0 – 300");
    expect(formatRetainedRange(0, undefined)).toBe("≥ 0");
    expect(formatRetainedRange(undefined, 300)).toBe("≤ 300");
    expect(formatRetainedRange(undefined, undefined)).toBe("");
  });
});

describe("concept set table columns", () => {
  it("has a default for every column, category and subcategory shown", () => {
    expect(Object.keys(DEFAULT_CONCEPT_SET_COLUMNS)).toEqual([...CONCEPT_SET_COLUMN_IDS]);
    expect(DEFAULT_CONCEPT_SET_COLUMNS.category).toBe(true);
    expect(DEFAULT_CONCEPT_SET_COLUMNS.subcategory).toBe(true);
    expect(DEFAULT_CONCEPT_SET_COLUMNS.version).toBe(false);
    expect(DEFAULT_CONCEPT_SET_COLUMNS.dictionary).toBe(true);
  });
});

describe("conceptSetDictionary", () => {
  const base: ConceptSet = { id: "1", name: "Heart rate", expression: { items: [] } };

  it("is the dictionary the set was added from, or nothing for a set written by hand", () => {
    expect(conceptSetDictionary({ ...base, dictionary: "INDICATE Data Dictionary" })).toBe("INDICATE Data Dictionary");
    expect(conceptSetDictionary(base)).toBe("");
    expect(conceptSetDictionary({ ...base, dictionary: "  " })).toBe("");
  });

  it("falls back on the repository's name for a set added before the name was kept", () => {
    expect(conceptSetDictionary({ ...base, metadata: { sourceRepo: "https://github.com/indicate-eu/data-dictionary.git" } })).toBe("data-dictionary");
    expect(conceptSetDictionary({ ...base, metadata: { sourceRepo: "https://example.org/dicts/icu/" } })).toBe("icu");
  });
});

describe("fetchResolvedConcepts", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: unknown, ok = true) =>
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok, status: ok ? 200 : 404, json: async () => body })));
  const flat = { conceptId: 3027018, conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC" };

  it("reads a list, INDICATE's resolvedConcepts and a list of items", async () => {
    answer([]);
    expect(await fetchResolvedConcepts("a", "https://x.test/1")).toEqual([]);
    answer({ conceptSetId: 1, resolvedConcepts: [flat] });
    const [item] = await fetchResolvedConcepts("b", "https://x.test/1");
    expect(item).toEqual({
      concept: { conceptId: "3027018", conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", conceptClassId: undefined, standardConcept: undefined, conceptCode: undefined },
      isExcluded: false,
      includeDescendants: false,
      includeMapped: false,
    });
    answer({ items: [{ concept: { ...flat }, includeDescendants: true }] });
    const [wrapped] = await fetchResolvedConcepts("c", "https://x.test/1");
    expect(wrapped.concept.conceptId).toBe("3027018");
    expect(wrapped.includeDescendants).toBe(true);
    answer({ something: "else" });
    expect(await fetchResolvedConcepts("d", "https://x.test/1")).toEqual([]);
  });

  it("fails when the file cannot be read, so the picker can say so", async () => {
    answer(null, false);
    await expect(fetchResolvedConcepts("e", "https://x.test/1")).rejects.toThrow("404");
  });

  it("asks once per set and dictionary", async () => {
    answer([flat]);
    await fetchResolvedConcepts("f", "https://x.test/2");
    await fetchResolvedConcepts("f", "https://x.test/2");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("https://x.test/2/concept_sets_resolved/f.json");
  });
});
