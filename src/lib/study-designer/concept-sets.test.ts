import { describe, expect, it } from "vitest";
import {
  CONCEPT_SET_COLUMN_IDS,
  DEFAULT_CONCEPT_SET_COLUMNS,
  conceptSetCategories,
  formatRetainedRange,
  getConceptSetCategory,
  getConceptSetName,
  getConceptSetOrganization,
  getConceptSetSubcategory,
  normalizeConceptSet,
  setConceptSetLabel,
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

  it("renames a set without translation in its name", () => {
    const renamed = setConceptSetLabel(base, "fr", "name", "FC");
    expect(renamed.name).toBe("FC");
    expect(renamed.metadata).toBeUndefined();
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
  });
});
