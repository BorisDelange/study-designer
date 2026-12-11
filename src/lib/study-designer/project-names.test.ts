import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { copyAcronym, isAcronymTaken, projectDisplayName } from "./project-names";

function protocol(id: string, acronym: string, title = "") {
  const p = createDefaultProtocol();
  p.id = id;
  p.name = "";
  p.generalInfo.acronym = acronym;
  p.generalInfo.title = title;
  return p;
}

describe("projectDisplayName", () => {
  it("prefers the acronym, then the title, then the fallback", () => {
    expect(projectDisplayName(protocol("a", "IMPACT", "A long title"), "Untitled")).toBe("IMPACT");
    expect(projectDisplayName(protocol("a", "", "A long title"), "Untitled")).toBe("A long title");
    expect(projectDisplayName(protocol("a", ""), "Untitled")).toBe("Untitled");
  });
});

describe("isAcronymTaken", () => {
  const projects = [protocol("a", "IMPACT"), protocol("b", "")];

  it("finds another protocol with the same acronym, ignoring case and spaces", () => {
    expect(isAcronymTaken(projects, "b", " impact ")).toBe(true);
  });

  it("ignores the protocol being edited and empty acronyms", () => {
    expect(isAcronymTaken(projects, "a", "IMPACT")).toBe(false);
    expect(isAcronymTaken(projects, "a", "  ")).toBe(false);
  });
});

describe("copyAcronym", () => {
  it("adds the copy label, numbered when a copy already exists", () => {
    expect(copyAcronym([protocol("a", "IMPACT")], "IMPACT", "copie")).toBe("IMPACT (copie)");
    expect(copyAcronym([protocol("a", "IMPACT"), protocol("b", "impact (copie)")], "IMPACT", "copie")).toBe("IMPACT (copie 2)");
  });

  it("leaves an empty acronym empty", () => {
    expect(copyAcronym([], " ", "copy")).toBe("");
  });
});
