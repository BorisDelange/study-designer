import { describe, expect, it } from "vitest";
import { labelInLanguage, localizedLabel, withLabel } from "./localized-labels";

type Item = { name: string; description: string; translations?: Partial<Record<"fr" | "en", Partial<Record<"name" | "description", string>>>> };
const blank: Item = { name: "", description: "" };
const legacy: Item = { name: "Heart rate", description: "Beats per minute" };

describe("localized labels", () => {
  it("shows an item without translations under its own label in every language", () => {
    expect(localizedLabel(legacy, "name", "fr")).toBe("Heart rate");
    expect(labelInLanguage(legacy, "name", "en")).toBe("Heart rate");
  });

  it("writes one language, the other showing the item's own label until written", () => {
    const item = withLabel(legacy, "name", "fr", "Fréquence cardiaque");
    expect(localizedLabel(item, "name", "fr")).toBe("Fréquence cardiaque");
    expect(localizedLabel(item, "name", "en")).toBe("Heart rate");
    expect(item.name).toBe("Heart rate");
    expect(labelInLanguage(item, "name", "en")).toBe("");
    expect(labelInLanguage(item, "description", "fr")).toBe("");
  });

  it("makes the item's own label follow French while English is empty, then English", () => {
    let item = blank;
    for (const v of ["F", "Fréq", "Fréquence"]) item = withLabel(item, "name", "fr", v);
    expect(item.name).toBe("Fréquence");
    item = withLabel(item, "name", "en", "Rate");
    expect(item.name).toBe("Rate");
    item = withLabel(item, "name", "en", "");
    expect(item.name).toBe("Fréquence");
    expect(localizedLabel(item, "name", "en")).toBe("Fréquence");
  });
});
