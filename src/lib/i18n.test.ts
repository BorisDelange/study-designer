import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BOTH_LANGUAGES_KEYS, getStudyDesignerLabels, labelsFromPage, pageLabels, pageLabelsJson, ui } from "./i18n";

describe("labels", () => {
  it("defines the same keys in French and English", () => {
    const fr = Object.keys(ui.fr).sort();
    const en = Object.keys(ui.en).sort();
    expect(fr.filter((k) => !(k in ui.en))).toEqual([]);
    expect(en.filter((k) => !(k in ui.fr))).toEqual([]);
  });

  it("has no label that no code reads", () => {
    // A key is read when the code names it, or names the stem it is built from (`sd.status.${s}`,
    // `legacyLabel(t, "sd.legacyImport.algorithm", …)`): a literal that is not a key is a stem.
    const root = join(__dirname, "..");
    const sources: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (name === "__snapshots__" || name.endsWith(".test.ts")) continue;
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|astro|json)$/.test(name) && !path.endsWith(join("lib", "i18n.ts"))) sources.push(readFileSync(path, "utf8"));
      }
    };
    walk(root);
    const keyLine = /^\s*"sd\.[^"]+":/;
    sources.push(readFileSync(join(__dirname, "i18n.ts"), "utf8").split("\n").filter((l) => !keyLine.test(l)).join("\n"));
    const named = new Set<string>();
    const stems = new Set<string>();
    for (const text of sources) {
      for (const m of text.matchAll(/["'`](sd\.[A-Za-z0-9_.-]*)/g)) {
        const literal = m[1];
        if (text[m.index + 1 + literal.length] === "$" || literal.endsWith(".")) stems.add(literal.replace(/\.?$/, "."));
        else named.add(literal);
      }
    }
    for (const literal of named) if (!(literal in ui.fr)) stems.add(literal + ".");
    stems.delete("sd.");
    const unread = Object.keys(ui.fr).filter((k) => !named.has(k) && ![...stems].some((s) => k.startsWith(s)));
    expect(unread).toEqual([]);
  });

  it("has no empty label", () => {
    for (const locale of ["fr", "en"] as const) {
      const empty = Object.entries(ui[locale]).filter(([, v]) => !String(v).trim()).map(([k]) => k);
      expect(empty, locale).toEqual([]);
    }
  });
});

describe("the labels a page carries", () => {
  it("are its language's, with the other language's keys read in both", () => {
    const page = pageLabels("en");
    expect(page.labels).toBe(ui.en);
    expect(Object.keys(page.other).sort()).toEqual(BOTH_LANGUAGES_KEYS.filter((k) => k in ui.fr).sort());
    expect(Object.keys(page.other).length).toBeGreaterThan(0);
    expect(labelsFromPage(page, "en")).toBe(ui.en);
    const fr = labelsFromPage(page, "fr");
    for (const key of Object.keys(page.other)) expect(fr[key]).toBe((ui.fr as Record<string, string>)[key]);
    // A key the page does not carry in the other language reads in the page's.
    expect(fr["sd.nav.summary"]).toBe(ui.en["sd.nav.summary"]);
    expect(labelsFromPage(null, "fr")).toEqual({});
  });

  it("carry in both languages the labels the app compares across languages", () => {
    // A file of the previous Study Designer is read in the language of its section title.
    for (const locale of ["fr", "en"] as const) {
      const other = locale === "fr" ? "en" : "fr";
      const labels = labelsFromPage(pageLabels(locale), other);
      expect(labels["sd.legacyImport.sectionTitle"], locale).toBe(ui[other]["sd.legacyImport.sectionTitle"]);
    }
  });

  it("are written as JSON that cannot close its script", () => {
    const json = pageLabelsJson("fr");
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual(pageLabels("fr"));
  });

  it("are the whole table in the unit tests, as on the server", () => {
    expect(getStudyDesignerLabels("en")).toBe(ui.en);
    expect(getStudyDesignerLabels("de")).toBe(ui.fr);
  });
});
