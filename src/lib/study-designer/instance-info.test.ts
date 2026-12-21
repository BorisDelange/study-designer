import { describe, expect, it } from "vitest";
import { parseInstanceInfo } from "./instance-info";

describe("the Study Designer's own information", () => {
  it("reads its name, description, README and licence in each language, and nothing from what is not one", () => {
    expect(parseInstanceInfo(JSON.stringify({ name: { fr: " Recherche CHU ", en: "CHU research" }, description: { fr: "Les protocoles du CHU", en: " " }, readme: "# Bienvenue", license: { id: "CC-BY-4.0" }, x: 1 }))).toEqual({
      name: { fr: "Recherche CHU", en: "CHU research" },
      description: { fr: "Les protocoles du CHU" },
      readme: { fr: "# Bienvenue", en: "# Bienvenue" },
      license: { id: "CC-BY-4.0" },
    });
    expect(parseInstanceInfo("nope")).toEqual({ name: {}, description: {} });
    expect(parseInstanceInfo(JSON.stringify({ name: 3, license: { id: "MIT" } }))).toEqual({ name: {}, description: {} });
  });

  it("reads a name and a description of before, bare strings, as both languages'", () => {
    expect(parseInstanceInfo(JSON.stringify({ name: " Recherche CHU ", description: "Les protocoles du CHU" }))).toEqual({
      name: { fr: "Recherche CHU", en: "Recherche CHU" },
      description: { fr: "Les protocoles du CHU", en: "Les protocoles du CHU" },
    });
  });
});
