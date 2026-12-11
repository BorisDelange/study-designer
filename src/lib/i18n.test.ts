import { describe, expect, it } from "vitest";
import { ui } from "./i18n";

describe("labels", () => {
  it("defines the same keys in French and English", () => {
    const fr = Object.keys(ui.fr).sort();
    const en = Object.keys(ui.en).sort();
    expect(fr.filter((k) => !(k in ui.en))).toEqual([]);
    expect(en.filter((k) => !(k in ui.fr))).toEqual([]);
  });

  it("has no empty label", () => {
    for (const locale of ["fr", "en"] as const) {
      const empty = Object.entries(ui[locale]).filter(([, v]) => !String(v).trim()).map(([k]) => k);
      expect(empty, locale).toEqual([]);
    }
  });
});
