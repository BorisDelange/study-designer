import { describe, expect, it } from "vitest";
import { parseInstanceInfo } from "./instance-info";

describe("the Study Designer's own information", () => {
  it("reads its name, description, README and licence, and nothing from what is not one", () => {
    expect(parseInstanceInfo(JSON.stringify({ name: " Recherche CHU ", description: "Les protocoles du CHU", readme: "# Bienvenue", license: { id: "CC-BY-4.0" }, x: 1 }))).toEqual({
      name: "Recherche CHU",
      description: "Les protocoles du CHU",
      readme: { fr: "# Bienvenue", en: "# Bienvenue" },
      license: { id: "CC-BY-4.0" },
    });
    expect(parseInstanceInfo("nope")).toEqual({ name: "", description: "" });
    expect(parseInstanceInfo(JSON.stringify({ name: 3, license: { id: "MIT" } }))).toEqual({ name: "", description: "" });
  });
});
