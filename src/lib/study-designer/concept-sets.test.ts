import { describe, expect, it } from "vitest";
import { getConceptSetName, getConceptSetOrganization, normalizeConceptSet } from "./concept-sets";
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
