import { describe, expect, it } from "vitest";
import {
  CUSTOM_CONCEPT_ID_MAX,
  CUSTOM_CONCEPT_ID_MIN,
  checkCustomConceptId,
  formatConceptId,
  isCustomConceptId,
  nextCustomConceptId,
  parseConceptIdInput,
  usedCustomConceptIds,
} from "./custom-concepts";
import type { ConceptSet } from "./types";

const set = (id: string, conceptIds: string[]): ConceptSet => ({
  id,
  name: id,
  expression: {
    items: conceptIds.map((conceptId) => ({
      concept: { conceptId, conceptName: `c${conceptId}`, domainId: "Measurement", vocabularyId: "Local" },
    })),
  },
});

describe("the OMOP local concept band", () => {
  it("runs from 2 000 000 000 to the 32-bit signed maximum, both included", () => {
    expect(CUSTOM_CONCEPT_ID_MIN).toBe(2_000_000_000);
    expect(CUSTOM_CONCEPT_ID_MAX).toBe(2 ** 31 - 1);
    expect(isCustomConceptId(2_000_000_000)).toBe(true);
    expect(isCustomConceptId("2147483647")).toBe(true);
    expect(isCustomConceptId(1_999_999_999)).toBe(false);
    expect(isCustomConceptId(2_147_483_648)).toBe(false);
    expect(isCustomConceptId("3027018")).toBe(false);
    expect(isCustomConceptId("")).toBe(false);
  });
});

describe("parseConceptIdInput", () => {
  it("reads digits, with digit-group spaces of any kind", () => {
    expect(parseConceptIdInput("2000000001")).toBe(2_000_000_001);
    expect(parseConceptIdInput(" 2 000 000 001 ")).toBe(2_000_000_001);
    expect(parseConceptIdInput("2 000 000 001")).toBe(2_000_000_001);
  });

  it("refuses what is not a whole number, instead of reading a prefix", () => {
    for (const bad of ["", "  ", "2e9", "12abc", "-2000000000", "+2000000000", "2000000000.5", "2,000,000,000"]) {
      expect(parseConceptIdInput(bad), bad).toBeNull();
    }
    expect(parseConceptIdInput("99999999999999999999")).toBeNull();
  });
});

describe("checkCustomConceptId", () => {
  it("accepts an id in the band, both bounds included", () => {
    expect(checkCustomConceptId("2 000 000 000")).toEqual({ ok: true, id: 2_000_000_000 });
    expect(checkCustomConceptId("2147483647")).toEqual({ ok: true, id: 2_147_483_647 });
  });

  it("says why an id is refused", () => {
    expect(checkCustomConceptId("")).toEqual({ ok: false, error: "empty" });
    expect(checkCustomConceptId("abc")).toEqual({ ok: false, error: "notInteger" });
    expect(checkCustomConceptId("1999999999")).toEqual({ ok: false, error: "belowMin" });
    expect(checkCustomConceptId("3027018")).toEqual({ ok: false, error: "belowMin" });
    expect(checkCustomConceptId("2147483648")).toEqual({ ok: false, error: "aboveMax" });
  });

  it("refuses an id another concept of the set already holds", () => {
    expect(checkCustomConceptId("2000000005", [2_000_000_005])).toEqual({ ok: false, error: "duplicate" });
    expect(checkCustomConceptId("2000000006", [2_000_000_005])).toEqual({ ok: true, id: 2_000_000_006 });
  });
});

describe("nextCustomConceptId", () => {
  it("starts the band when the protocol has no local concept", () => {
    expect(nextCustomConceptId([])).toBe(CUSTOM_CONCEPT_ID_MIN);
    expect(nextCustomConceptId([set("a", ["3027018"])])).toBe(CUSTOM_CONCEPT_ID_MIN);
  });

  it("proposes one past the highest local id of every set", () => {
    const sets = [set("a", ["3027018", "2000000003"]), set("b", ["2000000010", "2000000001"])];
    expect(usedCustomConceptIds(sets)).toEqual([2_000_000_003, 2_000_000_010, 2_000_000_001]);
    expect(nextCustomConceptId(sets)).toBe(2_000_000_011);
  });

  it("proposes nothing once the band is used up to its end", () => {
    expect(nextCustomConceptId([set("a", [String(CUSTOM_CONCEPT_ID_MAX)])])).toBeNull();
  });
});

describe("formatConceptId", () => {
  it("groups digits by three", () => {
    expect(formatConceptId(2_000_000_001)).toBe("2 000 000 001");
    expect(formatConceptId("3027018")).toBe("3 027 018");
  });
});
