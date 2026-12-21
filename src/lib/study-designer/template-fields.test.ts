import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import {
  countWords,
  fieldProblems,
  fieldsCompletion,
  fieldValueText,
  isFieldEmpty,
  numberOutOfRange,
  parseTemplateField,
  readFieldValue,
  textCounter,
  type TemplateField,
} from "./template-fields";
import { fieldsPageOutput } from "./fields-output";
import { fieldsPage, parseProtocolTemplate, pageFields, templateCompletion, withFieldDefaults } from "./protocol-template";
import { FIELDS_TEMPLATE_JSON, FIELDS_VALUES } from "./testing/fields-template";
import { exportToMarkdown } from "./export-markdown";
import { reportFragments } from "./report/render-html";
import { attachmentUsage } from "./attachments";
import { importProjectsJson } from "./persistence";
import { fallbackTexts, protocolView, writtenIn } from "./protocol-texts";

const fr = getStudyDesignerLabels("fr");
const t = (key: string) => fr[key] ?? key;
const template = parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!;
const page = fieldsPage(template, "funding")!;
const field = (id: string) => pageFields(page).find((f) => f.id === id)!;

describe("a template field's value", () => {
  it("is read only when it is of the field's type", () => {
    expect(readFieldValue(field("summary"), "x")).toBe("x");
    expect(readFieldValue(field("summary"), 3)).toBeUndefined();
    expect(readFieldValue(field("duration"), 24)).toBe(24);
    expect(readFieldValue(field("duration"), "24")).toBeUndefined();
    expect(readFieldValue(field("duration"), Number.NaN)).toBeUndefined();
    expect(readFieldValue(field("start"), "2027-01-15")).toBe("2027-01-15");
    expect(readFieldValue(field("start"), "15/01/2027")).toBeUndefined();
    expect(readFieldValue(field("period"), { start: "2027-01-01", end: "bad" })).toEqual({ start: "2027-01-01", end: "" });
    expect(readFieldValue(field("call"), "national")).toBe("national");
    // A choice the template no longer offers is not one.
    expect(readFieldValue(field("call"), "european")).toBeUndefined();
    expect(readFieldValue(field("partners"), ["company", "gone", "hospital"])).toEqual(["hospital", "company"]);
    expect(readFieldValue(field("multicentre"), false)).toBe(false);
    expect(readFieldValue(field("keywords"), ["a", 2, "b"])).toEqual(["a", "b"]);
    expect(readFieldValue(field("costs"), [{ cells: { item: "x", other: "y", amount: 3 } }, "bad"])).toEqual([{ id: "row-1", cells: { item: "x" } }]);
  });

  it("is empty when nothing is written", () => {
    expect(isFieldEmpty(field("summary"), "  ")).toBe(true);
    expect(isFieldEmpty(field("multicentre"), false)).toBe(false);
    expect(isFieldEmpty(field("keywords"), ["", " "])).toBe(true);
    expect(isFieldEmpty(field("costs"), [{ id: "r", cells: { item: " " } }])).toBe(true);
    expect(isFieldEmpty(field("duration"), undefined)).toBe(true);
  });

  it("is written out as a line in the language", () => {
    expect(fieldValueText(field("duration"), 24, t, "fr")).toBe("24 mo");
    expect(fieldValueText(field("start"), "2027-01-15", t, "fr")).toBe("15 janvier 2027");
    expect(fieldValueText(field("period"), { start: "2027-01-01", end: "" }, t, "en")).toBe("1 January 2027 → …");
    expect(fieldValueText(field("partners"), ["hospital", "university"], t, "en")).toBe("Hospital, University");
    expect(fieldValueText(field("multicentre"), true, t, "fr")).toBe("Oui");
    expect(fieldValueText(field("keywords"), ["a", " ", "b"], t, "fr")).toBe("a\nb");
  });
});

describe("a template field's checks", () => {
  it("counts characters or words against the call's limit", () => {
    expect(countWords("  un  deux\ntrois ")).toBe(3);
    expect(textCounter(field("summary"), "un deux trois quatre cinq six")).toEqual({ count: 6, max: 5, unit: "words", over: true });
    expect(textCounter(field("acronym-long"), "ESSAI")).toEqual({ count: 5, max: 20, unit: "characters", over: false });
    expect(textCounter(field("duration"), "1")).toBeNull();
  });

  it("tells a number outside its bounds", () => {
    expect(numberOutOfRange(field("duration"), 0)).toBe("min");
    expect(numberOutOfRange(field("duration"), 61)).toBe("max");
    expect(numberOutOfRange(field("duration"), 12)).toBeNull();
    expect(numberOutOfRange(field("duration"), undefined)).toBeNull();
  });
});

describe("a template field read from a file", () => {
  it("keeps a known type, an id, and options and columns with unique ids", () => {
    expect(parseTemplateField({ id: "x", type: "rich-text" })).toBeNull();
    expect(parseTemplateField({ id: "has space", type: "text" })).toBeNull();
    const choice = parseTemplateField({ id: "c", type: "choice", options: [{ id: "a", label: "A" }, { id: "a" }, { id: "b" }, "x"], display: "grid" }) as TemplateField;
    expect(choice.label).toEqual({ fr: "c", en: "c" });
    expect(choice.options).toEqual([{ id: "a", label: { fr: "A", en: "A" } }, { id: "b", label: { fr: "b", en: "b" } }]);
    expect(choice.display).toBeUndefined();
    expect(parseTemplateField({ id: "t", type: "table", columns: [] })).toBeNull();
    const table = parseTemplateField({ id: "t", type: "table", columns: [{ id: "a", type: "money" }], minRows: 3, maxRows: 2 }) as TemplateField;
    expect(table.columns).toEqual([{ id: "a", label: { fr: "a", en: "a" }, type: "text" }]);
    expect(table.maxRows).toBeUndefined();
    const n = parseTemplateField({ id: "n", type: "number", min: 5, max: 1, decimals: 2.7, maxLength: 3 }) as TemplateField;
    expect(n).toMatchObject({ min: 5, decimals: 2 });
    expect(n.max).toBeUndefined();
    expect(n.maxLength).toBeUndefined();
  });
});

describe("a template's own page in the documents", () => {
  const protocol = () => ({ ...createDefaultProtocol(), template, fields: FIELDS_VALUES });

  it("lists the written fields, tab by tab, leaving the empty ones out", () => {
    const out = fieldsPageOutput(page, FIELDS_VALUES, t, "fr")!;
    expect(out.title).toBe("Dossier de financement");
    expect(out.parts.map((p) => p.title)).toEqual(["Projet", "Budget"]);
    expect(out.parts[0].fields.find((f) => f.id === "keywords")).toEqual({ id: "keywords", label: "Mots-clés", kind: "list", items: ["données", "OMOP"] });
    expect(out.parts[1].fields[0]).toEqual({ id: "costs", label: "Dépenses", kind: "table", headers: ["Poste", "Montant (€)"], rows: [["Ingénieur", "45\u202f000"]] });
    expect(fieldsPageOutput(page, {}, t, "fr")).toBeNull();
  });

  it("goes in the report and the Markdown after the section before it in the template", () => {
    const p = protocol();
    p.objectives = { ...p.objectives, primaryObjective: "Objectif principal" };
    p.dataSources = { ...p.dataSources, description: "Entrepôt" };
    const md = exportToMarkdown(p, t, "fr");
    const at = (s: string) => md.indexOf(s);
    expect(at("## Dossier de financement")).toBeGreaterThan(at("## Objectifs"));
    expect(at("## Dossier de financement")).toBeLessThan(at("## Source de données"));
    expect(md).toContain("**Durée**\n\n24 mo");
    expect(md).toContain("| Poste | Montant (€) |");
    expect(md).toContain("- [Dossier de financement]");

    const parts = reportFragments(p, t, { locale: "fr", generatedAt: new Date("2026-12-12T10:00:00Z"), appVersion: "1.1.0" });
    expect(parts["report.page.funding"]).toContain('<div class="field-k">Multicentrique</div><p>Oui</p>');
    const keys = Object.keys(parts);
    expect(keys.indexOf("report.page.funding")).toBeGreaterThan(keys.indexOf("report.objectives"));
    expect(keys.indexOf("report.page.funding")).toBeLessThan(keys.indexOf("report.data-sources"));
  });

  it("names the page an attachment is cited on", () => {
    const p = { ...protocol(), fields: { summary: "Voir ![schéma](attachments/schema.png)" } };
    expect(attachmentUsage(p, "schema.png")).toEqual(["funding"]);
  });

  it("keeps its values in a backup, a malformed set of values dropped", () => {
    const [kept] = importProjectsJson(JSON.stringify({ projects: [protocol()] }));
    expect(kept.fields).toEqual(FIELDS_VALUES);
    expect(fieldsPage(kept.template!, "funding")).toBeTruthy();
    const [dropped] = importProjectsJson(JSON.stringify({ projects: [{ ...protocol(), fields: ["x"] }] }));
    expect(dropped).not.toHaveProperty("fields");
  });
});

describe("a page's completion, as a call for projects reads it", () => {
  it("counts the required fields written and lists what is left to fix", () => {
    const empty = fieldsCompletion(pageFields(page), {});
    expect(empty).toMatchObject({ required: 1, filled: 0 });
    expect(empty.problems.map((p) => [p.field.id, p.problems])).toEqual([["summary", ["required"]]]);

    const values = { ...FIELDS_VALUES, summary: "un deux trois quatre cinq six", duration: 99, "acronym-long": "x".repeat(21) };
    const done = fieldsCompletion(pageFields(page), values);
    expect(done).toMatchObject({ required: 1, filled: 1 });
    expect(done.problems.map((p) => [p.field.id, p.problems])).toEqual([
      ["summary", ["over-limit"]],
      ["acronym-long", ["over-limit"]],
      ["duration", ["out-of-range"]],
    ]);
  });

  it("checks a table's rows against its bounds, written rows only", () => {
    const table = parseTemplateField({ id: "t", type: "table", columns: [{ id: "a" }], minRows: 2, maxRows: 3 })!;
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, cells: { a: "x" } }));
    expect(fieldProblems(table, rows(1))).toEqual(["too-few-rows"]);
    expect(fieldProblems(table, [...rows(2), { id: "blank", cells: { a: " " } }])).toEqual([]);
    expect(fieldProblems(table, rows(4))).toEqual(["too-many-rows"]);
    // Not required and empty: nothing to say.
    expect(fieldProblems(table, [])).toEqual([]);
  });

  it("goes page by page through the template, in sidebar order", () => {
    const todo = templateCompletion(template, {}).filter(({ completion }) => completion.required > 0 || completion.problems.length > 0);
    expect(todo.map(({ page: p, completion }) => [p.id, completion.problems.length])).toEqual([["funding", 1]]);
  });
});

describe("an expected file", () => {
  const file = parseTemplateField({ id: "cv", type: "file", label: "CV", accept: ".pdf, image/*, bad value", maxFiles: 1 })!;

  it("keeps the accepted types it can read and how many files", () => {
    expect(file).toMatchObject({ type: "file", accept: ".pdf,image/*", maxFiles: 1 });
  });

  it("holds the attachments given, named in the documents, too many flagged", () => {
    const refs = [{ id: "a1", fileName: "cv.pdf" }, { id: "a2", fileName: "cv-2.pdf" }];
    expect(readFieldValue(file, [...refs, { id: 3 }])).toEqual(refs);
    expect(fieldValueText(file, refs, t, "fr")).toBe("cv.pdf, cv-2.pdf");
    expect(fieldProblems(file, refs)).toEqual(["too-many-files"]);
    expect(isFieldEmpty(file, [])).toBe(true);
  });

  it("names the page an attachment is given on", () => {
    const tpl = parseProtocolTemplate({ id: "t", groups: [{ id: "g" }], sections: [{ kind: "fields", id: "dossier", group: "g", fields: [{ id: "cv", type: "file" }] }] })!;
    const p = { ...createDefaultProtocol(), template: tpl, attachments: [{ id: "a1", fileName: "cv.pdf", mimeType: "application/pdf", size: 1, description: "", createdAt: "" }], fields: { cv: [{ id: "a1", fileName: "cv.pdf" }] } };
    expect(attachmentUsage(p, "cv.pdf")).toEqual(["dossier"]);
  });
});

describe("a People field", () => {
  it("lists people with a role the template offers, or typed, checked against its counts", () => {
    const team = field("team");
    expect(team.options?.map((o) => o.id)).toEqual(["pi"]);
    const people = [
      { id: "1", name: "Ada Lovelace", role: "pi", affiliation: "Inserm" },
      { id: "2", name: "Marie Curie", role: "Physicienne" },
      { id: "3", name: " ", role: "" },
    ];
    expect(readFieldValue(team, [...people, { name: "no id" }])).toEqual(people);
    expect(fieldValueText(team, people, t, "en")).toBe("Ada Lovelace — Principal investigator — Inserm\nMarie Curie — Physicienne");
    expect(isFieldEmpty(team, [people[2]])).toBe(true);
    const capped = { ...team, maxRows: 1 };
    expect(fieldProblems(capped, people)).toEqual(["too-many-rows"]);
    expect(fieldProblems({ ...team, minRows: 3 }, people)).toEqual(["too-few-rows"]);
  });
});

describe("a field's default value", () => {
  const template = parseProtocolTemplate({
    id: "t",
    name: { fr: "T" },
    version: "1.0.0",
    groups: [{ id: "g", label: { fr: "G" } }],
    sections: [
      {
        kind: "fields",
        id: "regulation",
        group: "g",
        label: { fr: "Réglementation" },
        fields: [
          { id: "cnil", type: "text", label: { fr: "CNIL" }, defaultValue: { fr: "MR-004", en: "MR-004 (en)" } },
          { id: "proc", type: "markdown", target: "regulatory.regulatoryProcedures", label: { fr: "Procédures" }, defaultValue: { fr: "Avis du CESREES." } },
          { id: "n", type: "number", label: { fr: "N" }, defaultValue: { fr: "3" } },
        ],
      },
    ],
  })!;

  it("is read for text fields only", () => {
    const fields = pageFields(fieldsPage(template, "regulation")!);
    expect(fields.find((f) => f.id === "cnil")?.defaultValue).toEqual({ fr: "MR-004", en: "MR-004 (en)" });
    expect(fields.find((f) => f.id === "n")).not.toHaveProperty("defaultValue");
  });

  it("fills a new protocol's empty fields, own or tied, in its language, and never overwrites", () => {
    const filled = withFieldDefaults(createDefaultProtocol(), template, "en");
    expect(filled.fields?.cnil).toBe("MR-004 (en)");
    expect(filled.regulatory.regulatoryProcedures).toBe("Avis du CESREES.");
    const typed = { ...createDefaultProtocol(), fields: { cnil: "MR-001" } };
    expect(withFieldDefaults(typed, template, "fr").fields?.cnil).toBe("MR-001");
  });

  it("is written in each language it has, so that a protocol made in one shows the other's in the other", () => {
    const bilingual = parseProtocolTemplate({
      groups: [{ id: "g", label: { fr: "G" }, hue: "violet" }],
      sections: [
        {
          kind: "fields",
          id: "regulation",
          group: "g",
          label: { fr: "Réglementation" },
          fields: [
            { id: "greeting", type: "text", label: { fr: "Accueil" }, defaultValue: { fr: "Bonjour", en: "Hello" } },
            { id: "proc", type: "markdown", target: "regulatory.regulatoryProcedures", label: { fr: "Procédures" }, defaultValue: { fr: "Avis du CESREES.", en: "CESREES opinion." } },
            { id: "only", type: "text", label: { fr: "Seul" }, defaultValue: { fr: "En français" } },
          ],
        },
      ],
    })!;
    // As the app creates it: the defaults, then the texts typed on the page (`writtenIn`).
    const blank = { ...createDefaultProtocol(), template: bilingual };
    const created = writtenIn(withFieldDefaults(blank, bilingual, "fr"), "fr");
    expect(created.texts?.fr).toMatchObject({ "fields.greeting": "Bonjour", "regulatory.regulatoryProcedures": "Avis du CESREES.", "fields.only": "En français" });
    expect(created.texts?.en).toMatchObject({ "fields.greeting": "Hello", "regulatory.regulatoryProcedures": "CESREES opinion." });
    expect(created.texts?.en).not.toHaveProperty("fields.only");

    expect(protocolView(created, "fr").fields?.greeting).toBe("Bonjour");
    const english = protocolView(created, "en");
    expect(english.fields?.greeting).toBe("Hello");
    expect(english.regulatory.regulatoryProcedures).toBe("CESREES opinion.");
    // A default in one language only shows it in the other, and the page says so.
    expect(english.fields?.only).toBe("En français");
    expect(fallbackTexts(created, "en")).toEqual([{ holder: "field:only" }]);
    // Made on the English page: the same texts.
    const inEnglish = writtenIn(withFieldDefaults(blank, bilingual, "en"), "en");
    expect(inEnglish.texts).toEqual(created.texts);
    expect(inEnglish.fields?.greeting).toBe("Hello");
  });

  it("leaves a field alone when a language already holds its text", () => {
    const typed = { ...createDefaultProtocol(), texts: { en: { "fields.cnil": "MR-003" } } };
    const filled = withFieldDefaults(typed, template, "fr");
    expect(filled.fields?.cnil).toBeUndefined();
    expect(filled.texts?.en).toEqual({ "fields.cnil": "MR-003" });
    expect(filled.texts?.fr).not.toHaveProperty("fields.cnil");
  });
});
