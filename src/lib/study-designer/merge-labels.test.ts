import { describe, expect, it } from "vitest";
import { conflictSectionLabel } from "./merge-labels";

const t = (key: string) => key;

describe("the page a merge's section names", () => {
  it("names the built-in pages, the texts' and the template's", () => {
    expect(conflictSectionLabel("generalInfo", t)).toBe("sd.nav.generalInfo");
    expect(conflictSectionLabel("conceptSets", t)).toBe("sd.nav.conceptSets");
    expect(conflictSectionLabel("texts.fr.criteria.notes", t)).toBe("sd.nav.criteria");
    expect(conflictSectionLabel("fields.aims", t)).toBe("sd.merge.fields");
    expect(conflictSectionLabel("badges", t)).toBe("sd.merge.identity");
  });
});
