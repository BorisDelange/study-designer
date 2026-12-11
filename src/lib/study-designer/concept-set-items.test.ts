import { describe, expect, it } from "vitest";
import {
  CONCEPT_COLUMN_IDS,
  DEFAULT_CONCEPT_COLUMNS,
  cleanConceptItem,
  cleanCustomConceptItem,
  conceptItemFromVocabulary,
  createCustomConceptItem,
  createEmptyConceptItem,
  domainOptions,
  removeConceptItem,
  saveConceptItem,
} from "./concept-set-items";
import type { ConceptSet, ConceptSetItem } from "./types";

const item = (conceptId: string, conceptName: string, domainId = "Measurement"): ConceptSetItem => ({
  concept: { conceptId, conceptName, domainId, vocabularyId: "LOINC", conceptCode: "8867-4" },
  isExcluded: false,
});

const sets = (): ConceptSet[] => [
  { id: "hr", name: "Heart rate", expression: { items: [item("3027018", "Heart rate"), item("3040891", "Heart rate --resting")] } },
  { id: "sbp", name: "SBP", expression: { items: [item("3004249", "Systolic blood pressure")] } },
];

describe("concept table columns", () => {
  it("has a default for every column, with the rarely needed ones hidden", () => {
    expect(Object.keys(DEFAULT_CONCEPT_COLUMNS)).toEqual([...CONCEPT_COLUMN_IDS]);
    expect(DEFAULT_CONCEPT_COLUMNS.conceptName).toBe(true);
    expect(DEFAULT_CONCEPT_COLUMNS.domainId).toBe(true);
    expect(DEFAULT_CONCEPT_COLUMNS.conceptClassId).toBe(false);
    expect(DEFAULT_CONCEPT_COLUMNS.includeMapped).toBe(false);
  });
});

describe("domainOptions", () => {
  it("lists the OMOP domains, and keeps a concept's own domain if it is another one", () => {
    expect(domainOptions("")).toContain("Measurement");
    expect(domainOptions("Measurement").filter((d) => d === "Measurement")).toHaveLength(1);
    expect(domainOptions("Note")).toContain("Note");
  });
});

describe("saveConceptItem / removeConceptItem", () => {
  it("replaces the concept at its index, in its set only", () => {
    const next = saveConceptItem(sets(), "hr", 0, item("3027018", "Fréquence cardiaque", "Observation"));
    expect(next[0].expression.items[0].concept.conceptName).toBe("Fréquence cardiaque");
    expect(next[0].expression.items[0].concept.domainId).toBe("Observation");
    expect(next[0].expression.items[1].concept.conceptName).toBe("Heart rate --resting");
    expect(next[1]).toEqual(sets()[1]);
  });

  it("appends a new concept when the index is null", () => {
    const next = saveConceptItem(sets(), "sbp", null, item("4152194", "Systolic blood pressure"));
    expect(next[1].expression.items).toHaveLength(2);
  });

  it("removes the concept at its index", () => {
    const next = removeConceptItem(sets(), "hr", 0);
    expect(next[0].expression.items.map((i) => i.concept.conceptId)).toEqual(["3040891"]);
    expect(next[1].expression.items).toHaveLength(1);
  });
});

describe("cleanConceptItem", () => {
  it("trims text, drops empty optional fields and sets every flag", () => {
    const raw: ConceptSetItem = {
      concept: {
        conceptId: " 3027018 ",
        conceptName: " Heart rate ",
        domainId: "Measurement",
        vocabularyId: "LOINC",
        conceptCode: "",
        standardConcept: "S",
        conceptClassId: " ",
      },
      includeDescendants: true,
    };
    expect(cleanConceptItem(raw)).toEqual({
      concept: { conceptId: "3027018", conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", standardConcept: "S" },
      isExcluded: false,
      includeDescendants: true,
      includeMapped: false,
    });
  });

  it("is stable: cleaning twice changes nothing", () => {
    const once = cleanConceptItem(createEmptyConceptItem());
    expect(cleanConceptItem(once)).toEqual(once);
  });
});

describe("conceptItemFromVocabulary", () => {
  const row = {
    conceptId: 3027018,
    conceptName: "Heart rate",
    domainId: "Measurement",
    vocabularyId: "LOINC",
    conceptClassId: "Clinical Observation",
    standardConcept: "S",
    conceptCode: "8867-4",
    invalidReason: "",
  };

  it("keeps the CONCEPT row as stored, with the set's flags", () => {
    expect(conceptItemFromVocabulary(row, { includeDescendants: true })).toEqual({
      concept: {
        conceptId: "3027018",
        conceptName: "Heart rate",
        domainId: "Measurement",
        vocabularyId: "LOINC",
        conceptClassId: "Clinical Observation",
        standardConcept: "S",
        conceptCode: "8867-4",
      },
      isExcluded: false,
      includeDescendants: true,
      includeMapped: false,
    });
  });

  it("leaves the standard flag out for a non-standard concept", () => {
    expect(conceptItemFromVocabulary({ ...row, standardConcept: "" }).concept.standardConcept).toBeUndefined();
  });
});

describe("local concepts", () => {
  it("start with the proposed id, or none", () => {
    expect(createCustomConceptItem(2_000_000_004).concept.conceptId).toBe("2000000004");
    expect(createCustomConceptItem(null).concept.conceptId).toBe("");
  });

  it("are saved without spaces in the id, flags, class or standard flag", () => {
    const raw: ConceptSetItem = {
      concept: {
        conceptId: " 2 000 000 004 ",
        conceptName: " Score local ",
        domainId: "Measurement",
        vocabularyId: "CHU",
        conceptCode: "SC1",
        conceptClassId: "Clinical Observation",
        standardConcept: "S",
      },
      isExcluded: true,
      includeDescendants: true,
      includeMapped: true,
    };
    expect(cleanCustomConceptItem(raw)).toEqual({
      concept: { conceptId: "2000000004", conceptName: "Score local", domainId: "Measurement", vocabularyId: "CHU", conceptCode: "SC1" },
      isExcluded: false,
      includeDescendants: false,
      includeMapped: false,
    });
  });
});
