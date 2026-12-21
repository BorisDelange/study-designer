import { describe, expect, it } from "vitest";
import {
  conceptFromRow,
  importedVocabulary,
  planImport,
  vocabularyBeingImported,
  defaultSelection,
  importStatus,
  isConceptFile,
  libraryReleases,
  nameMatches,
  nameWords,
  passesFilters,
  probeWord,
  readHeader,
  readLines,
  readQuery,
  releaseOf,
  splitRow,
  tableNameOf,
  vocabularyFromRow,
  type AthenaConcept,
  type LibraryVocabulary,
} from "./athena";

const CONCEPT_HEADER = "concept_id\tconcept_name\tdomain_id\tvocabulary_id\tconcept_class_id\tstandard_concept\tconcept_code\tvalid_start_date\tvalid_end_date\tinvalid_reason";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
}

describe("ATHENA files", () => {
  it("names the table a file holds", () => {
    expect(tableNameOf("vocab/CONCEPT.csv")).toBe("concept");
    expect(isConceptFile("CONCEPT.csv")).toBe(true);
    expect(isConceptFile("CONCEPT_ANCESTOR.csv")).toBe(false);
  });

  it("reads a tab-separated CONCEPT row, a bare quote included", () => {
    const header = readHeader(`\uFEFF${CONCEPT_HEADER}`);
    expect(header.delimiter).toBe("\t");
    const row = splitRow('3027018\tHeart rate "resting"\tMeasurement\tLOINC\tClinical Observation\tS\t8867-4\t19700101\t20991231\t', "\t");
    expect(conceptFromRow(row, header)).toEqual({
      conceptId: 3027018,
      conceptName: 'Heart rate "resting"',
      domainId: "Measurement",
      vocabularyId: "LOINC",
      conceptClassId: "Clinical Observation",
      standardConcept: "S",
      conceptCode: "8867-4",
      invalidReason: "",
    });
  });

  it("reads a quoted comma-separated row", () => {
    expect(splitRow('1,"Fever, unspecified","a ""b""",', ",")).toEqual(["1", "Fever, unspecified", 'a "b"', ""]);
    const header = readHeader("concept_id,concept_name,vocabulary_id");
    expect(header.delimiter).toBe(",");
    expect(conceptFromRow(splitRow('2,"Fever, unspecified",ICD10', ","), header)?.conceptName).toBe("Fever, unspecified");
  });

  it("skips a row without a numeric id or a vocabulary", () => {
    const header = readHeader(CONCEPT_HEADER);
    expect(conceptFromRow(splitRow("abc\tX\tDrug\tRxNorm", "\t"), header)).toBeNull();
    expect(conceptFromRow(splitRow("12\tX\tDrug\t", "\t"), header)).toBeNull();
  });

  it("takes an id of digits only: an empty cell is no concept 0", () => {
    const header = readHeader(CONCEPT_HEADER);
    for (const id of ["", " ", "0x1F", "1e3", "-5", "3.5"]) expect(conceptFromRow(splitRow(`${id}\tX\tDrug\tRxNorm`, "\t"), header), id).toBeNull();
    expect(conceptFromRow(splitRow("0\tNo matching concept\tMetadata\tNone", "\t"), header)?.conceptId).toBe(0);
  });

  it("reads VOCABULARY rows and the release stamped on `None`", () => {
    const header = readHeader("vocabulary_id\tvocabulary_name\tvocabulary_reference\tvocabulary_version\tvocabulary_concept_id");
    const rows = [
      "None\tOMOP Standardized Vocabularies\tOMOP generated\tv5.0 27-FEB-26\t44819096",
      "LOINC\tLogical Observation Identifiers Names and Codes (Regenstrief Institute)\thttp://loinc.org\tLOINC 2.80\t44819102",
    ].map((l) => vocabularyFromRow(splitRow(l, "\t"), header)!);
    expect(rows[1]).toEqual({
      vocabularyId: "LOINC",
      vocabularyName: "Logical Observation Identifiers Names and Codes (Regenstrief Institute)",
      vocabularyVersion: "LOINC 2.80",
    });
    expect(releaseOf(rows)).toBe("v5.0 27-FEB-26");
    expect(releaseOf(rows.slice(1))).toBeNull();
  });
});

describe("readLines", () => {
  it("joins lines split across chunks and drops CR and empty lines", async () => {
    const seen: string[] = [];
    await readLines(streamOf(["a\tb\r\nc", "d\r\n\r\n", "éé", "f"]), (lines) => { seen.push(...lines); });
    expect(seen).toEqual(["a\tb", "cd", "ééf"]);
  });

  it("decodes a character split between two chunks", async () => {
    const bytes = new TextEncoder().encode("fièvre\n");
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, 3));
        c.enqueue(bytes.slice(3));
        c.close();
      },
    });
    const seen: string[] = [];
    await readLines(stream, (lines) => { seen.push(...lines); });
    expect(seen).toEqual(["fièvre"]);
  });
});

describe("concept search", () => {
  const concept: AthenaConcept & { words: string[] } = {
    conceptId: 4329847,
    conceptName: "Myocardial infarction",
    domainId: "Condition",
    vocabularyId: "SNOMED",
    conceptClassId: "Clinical Finding",
    standardConcept: "S",
    conceptCode: "22298006",
    invalidReason: "",
    words: nameWords("Myocardial infarction"),
  };

  it("indexes each word of a name once, lowercase", () => {
    expect(nameWords("Glucose [Mass/volume] in Blood, blood")).toEqual(["glucose", "mass", "volume", "in", "blood"]);
    expect(nameWords("Fièvre")).toEqual(["fièvre"]);
  });

  it("reads a query as an id, a code and words", () => {
    expect(readQuery(" 4329847 ")).toEqual({ conceptId: 4329847, code: "4329847", words: ["4329847"] });
    expect(readQuery("8867-4")).toMatchObject({ conceptId: null, code: "8867-4", words: ["8867", "4"] });
    expect(probeWord(["myo", "infarct"])).toBe("infarct");
    expect(probeWord([])).toBeNull();
  });

  it("matches word prefixes in any order", () => {
    expect(nameMatches(concept, ["infarc", "myo"])).toBe(true);
    expect(nameMatches(concept, ["cardial"])).toBe(false);
  });

  it("filters by vocabulary, domain and standard status", () => {
    expect(passesFilters(concept, { vocabularyId: "SNOMED", domainId: "Condition", standard: "S" })).toBe(true);
    expect(passesFilters(concept, { standard: "N" })).toBe(false);
    expect(passesFilters({ ...concept, standardConcept: "" }, { standard: "N" })).toBe(true);
    expect(passesFilters(concept, { vocabularyId: "LOINC" })).toBe(false);
    // Several values: any of them.
    expect(passesFilters(concept, { vocabularyId: ["LOINC", "SNOMED"], standard: ["C", "S"] })).toBe(true);
    expect(passesFilters(concept, { domainId: ["Drug", "Measurement"] })).toBe(false);
    expect(passesFilters(concept, { vocabularyId: [], domainId: [] })).toBe(true);
  });
});

describe("library", () => {
  const held = (vocabularyId: string, version: string, release: string): LibraryVocabulary => ({
    vocabularyId, vocabularyName: null, vocabularyVersion: version, release, conceptCount: 1, domains: [], source: "x.zip", importedAt: "",
  });

  it("detects a mixed library", () => {
    expect(libraryReleases([held("LOINC", "2.80", "v5.0 27-FEB-26"), held("SNOMED", "a", "v5.0 27-FEB-26")])).toEqual(["v5.0 27-FEB-26"]);
    expect(libraryReleases([held("LOINC", "2.80", "v5.0 27-FEB-26"), held("SNOMED", "a", "v5.0 30-AUG-25")])).toHaveLength(2);
  });

  it("ticks new and changed vocabularies, not those held at the same version", () => {
    const library = [held("LOINC", "LOINC 2.80", "r"), held("SNOMED", "old", "r")];
    const incoming = [
      { vocabularyId: "LOINC", vocabularyName: null, vocabularyVersion: "LOINC 2.80" },
      { vocabularyId: "SNOMED", vocabularyName: null, vocabularyVersion: "new" },
      { vocabularyId: "RxNorm", vocabularyName: null, vocabularyVersion: "x" },
    ];
    expect(incoming.map((v) => importStatus(v, library))).toEqual(["same", "other", "new"]);
    expect([...defaultSelection(incoming, library)]).toEqual(["SNOMED", "RxNorm"]);
  });

  it("leaves unticked a vocabulary VOCABULARY.csv lists but the CONCEPT table does not hold", () => {
    const incoming = [
      { vocabularyId: "SNOMED", vocabularyName: null, vocabularyVersion: "new" },
      { vocabularyId: "RxNorm", vocabularyName: null, vocabularyVersion: "x" },
    ];
    expect([...defaultSelection(incoming, [], { RxNorm: 12 })]).toEqual(["RxNorm"]);
  });

  it("plans an import that replaces only the vocabularies the CONCEPT table holds", () => {
    // SNOMED is ticked and held by the library, but this download has none of its concepts.
    expect(planImport(["LOINC", "SNOMED"], { LOINC: 2, UCUM: 5 })).toEqual({ replaced: ["LOINC"], absent: ["SNOMED"] });
    expect(planImport(null, { LOINC: 2, UCUM: 5 })).toEqual({ replaced: ["LOINC", "UCUM"], absent: [] });
    expect(planImport([], { LOINC: 2 })).toEqual({ replaced: [], absent: [] });
  });

  it("marks a vocabulary incomplete while it is written, and clears the mark with its count and domains", () => {
    const known = new Map([["LOINC", { vocabularyId: "LOINC", vocabularyName: "LOINC", vocabularyVersion: "LOINC 2.80" }]]);
    const being = vocabularyBeingImported("LOINC", known, "v5.0 27-FEB-26", "download.zip", "2026-12-21T10:00:00.000Z");
    expect(being).toMatchObject({ vocabularyId: "LOINC", vocabularyVersion: "LOINC 2.80", conceptCount: 0, incomplete: true });
    const done = importedVocabulary(being, 2, ["Measurement", "Observation", "Measurement"]);
    expect(done).toEqual({
      vocabularyId: "LOINC", vocabularyName: "LOINC", vocabularyVersion: "LOINC 2.80", release: "v5.0 27-FEB-26",
      conceptCount: 2, domains: ["Measurement", "Observation"], source: "download.zip", importedAt: "2026-12-21T10:00:00.000Z",
    });
    expect(vocabularyBeingImported("UCUM", known, null, "x", "")).toMatchObject({ vocabularyName: null, vocabularyVersion: null });
  });
});
