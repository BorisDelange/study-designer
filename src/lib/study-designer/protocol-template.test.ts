import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { importProjectsJson, exportProjectsJson } from "./persistence";
import {
  conditionFields,
  DEFAULT_TEMPLATE,
  exportOffered,
  firstSection,
  htmlOutputs,
  pageHolding,
  parseProtocolTemplate,
  protocolTemplate,
  sectionHex,
  templateNav,
  templateSection,
  templateSectionIds,
  fieldsPagesPlacement,
  templateFields,
  TEMPLATE_PAGE_ICONS,
  type FieldsTemplateSection,
  type ProtocolTemplate,
} from "./protocol-template";
import { FIELDS_TEMPLATE_JSON } from "./testing/fields-template";
import { LUCIDE_ICONS } from "@/components/study-designer/icons";
import { applyRoute, parseRoute } from "./routes";
import { BUILTIN_SECTION_IDS, GROUP_HUES } from "./sections-config";
import { BLOCK_IDS, BLOCKS, FIELD_TARGET_IDS } from "./template-builtins";
import { createInitialState } from "./defaults";

const fr = getStudyDesignerLabels("fr");
const en = getStudyDesignerLabels("en");
const tFr = (key: string) => fr[key] ?? key;
const tEn = (key: string) => en[key] ?? key;

/** A call for projects' template, as written before its pages held fields: two groups, a few of the app's pages, renamed. */
const CALL_FILE = {
  id: "call",
  lineageId: "call",
  version: "1.0.0",
  name: { fr: "Appel à projets", en: "Call for projects" },
  description: {},
  groups: [
    { id: "project", label: { fr: "Le projet", en: "The project" }, hue: "rose" },
    { id: "admin", label: { fr: "Administratif" }, hue: "cyan" },
  ],
  sections: [
    { kind: "builtin", id: "context", group: "project", label: { fr: "État de l'art", en: "State of the art" }, help: { fr: "2 000 caractères au plus" } },
    { kind: "builtin", id: "objectives", group: "project" },
    { kind: "builtin", id: "timeline", group: "admin" },
    { kind: "builtin", id: "export", group: "elsewhere" },
  ],
};
const CALL: ProtocolTemplate = parseProtocolTemplate(CALL_FILE)!;

describe("the default template", () => {
  it("is today's structure: five groups, every section, in sidebar order", () => {
    const nav = templateNav(DEFAULT_TEMPLATE, tFr, "fr");
    expect(nav.map((g) => [g.id, g.label, g.hue.hex])).toEqual([
      ["study", "Étude", GROUP_HUES.blue.hex],
      ["data", "Population et données", GROUP_HUES.emerald.hex],
      ["analysis", "Analyse", GROUP_HUES.amber.hex],
      ["conduct", "Mise en œuvre", GROUP_HUES.violet.hex],
      ["outputs", "Sorties", GROUP_HUES.slate.hex],
    ]);
    expect(nav.map((g) => g.sections.map((s) => s.id))).toEqual([
      ["general-info", "context", "objectives"],
      ["data-sources", "schema", "concept-sets", "criteria", "variables", "data-collection"],
      ["sample-size", "missing-data", "analysis"],
      ["timeline", "regulatory", "references", "attachments"],
      ["scripts", "export"],
    ]);
    expect([...templateSectionIds(DEFAULT_TEMPLATE)].sort()).toEqual([...BUILTIN_SECTION_IDS].sort());
  });

  it("names the sections in the page's language, with their icons", () => {
    expect(templateSection(DEFAULT_TEMPLATE, "context", tEn, "en")).toMatchObject({ label: "Context & Rationale", icon: "BookOpen", hue: GROUP_HUES.blue });
    expect(templateNav(DEFAULT_TEMPLATE, tEn, "en")[0].label).toBe("Study");
  });

  it("hides the advanced sections in Simple mode", () => {
    const simple = templateNav(DEFAULT_TEMPLATE, tFr, "fr", false).flatMap((g) => g.sections.map((s) => s.id));
    expect(simple).not.toContain("schema");
    expect(simple).not.toContain("scripts");
    expect(simple).toContain("attachments");
  });

  it("is the template of a protocol without one", () => {
    expect(protocolTemplate(createExampleProtocol())).toBe(DEFAULT_TEMPLATE);
    expect(protocolTemplate(null)).toBe(DEFAULT_TEMPLATE);
    // A protocol opens on its Summary, which every protocol has, above its template's groups.
    expect(firstSection()).toBe("summary");
    expect(templateSectionIds(DEFAULT_TEMPLATE)[0]).toBe("summary");
    expect(templateNav(DEFAULT_TEMPLATE, tFr, "fr").flatMap((g) => g.sections.map((s) => s.id))).not.toContain("summary");
    expect(templateSection(DEFAULT_TEMPLATE, "summary", tEn, "en")).toMatchObject({ label: "Summary", icon: "LayoutDashboard" });
  });

  it("holds every block and tied field the app has, once each, but the budget", () => {
    const items = templateFields(DEFAULT_TEMPLATE);
    // The budget is a block a template adds (a call's): the default template has none.
    expect(items.filter((f) => f.block).map((f) => f.block).sort()).toEqual(BLOCK_IDS.filter((b) => b !== "budget").sort());
    expect(items.filter((f) => f.target).map((f) => f.target).sort()).toEqual([...FIELD_TARGET_IDS].sort());
    // Each app page keeps its id, so that a protocol's links lead there still.
    expect(templateSectionIds(DEFAULT_TEMPLATE).slice(1).sort()).toEqual(BUILTIN_SECTION_IDS.filter((id) => id !== "summary").sort());
  });
});

describe("another template", () => {
  it("lists its own groups and sections under its own names", () => {
    const nav = templateNav(CALL, tEn, "en");
    expect(nav.map((g) => [g.label, g.sections.map((s) => s.label)])).toEqual([
      ["The project", ["State of the art", "Objectives"]],
      // A group named in one language only shows that name; a section in an unknown group goes to the last one.
      ["Administratif", ["Timeline", "Backup & export"]],
    ]);
    expect(templateSection(CALL, "context", tFr, "fr")).toMatchObject({ label: "État de l'art", help: "2 000 caractères au plus" });
    expect(templateSection(CALL, "criteria", tFr, "fr")).toBeUndefined();
    expect(sectionHex(CALL, "timeline")).toBe(GROUP_HUES.cyan.hex);
    expect(sectionHex(CALL, "criteria")).toBe(GROUP_HUES.slate.hex);
  });

  it("opens a protocol on its Summary, and a page its template lacks there too", () => {
    const p = { ...createExampleProtocol(), id: "1a2b3c4d-0000-0000-0000-000000000000", template: CALL };
    const state = { ...createInitialState(), projects: [p] };
    expect(applyRoute(state, parseRoute("/protocols/1a2b3c4d", ""))).toMatchObject({ activeSectionId: "summary" });
    expect(applyRoute(state, parseRoute("/protocols/1a2b3c4d/criteria", ""))).toMatchObject({ activeSectionId: "summary" });
    expect(applyRoute(state, parseRoute("/protocols/1a2b3c4d/summary", ""))).toMatchObject({ activeSectionId: "summary" });
    expect(applyRoute(state, parseRoute("/protocols/1a2b3c4d/timeline", ""))).toMatchObject({ activeSectionId: "timeline" });
  });

  it("travels with the protocol's backup", () => {
    const p = { ...createExampleProtocol(), template: CALL };
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.template).toEqual(CALL);
    expect(templateSectionIds(protocolTemplate(back))).toEqual(["summary", "context", "objectives", "timeline", "export"]);
  });
});

describe("the page that holds a block or a tied field", () => {
  const MOVED = parseProtocolTemplate({
    groups: [{ id: "g", label: { fr: "G" }, hue: "violet" }],
    sections: [
      { kind: "fields", id: "intro", group: "g", label: { fr: "Intro" }, fields: [{ id: "ctx", type: "markdown", target: "context.content", label: { fr: "Contexte" } }] },
      {
        kind: "fields",
        id: "data",
        group: "g",
        label: { fr: "Données" },
        tabs: [
          { id: "vars", label: { fr: "Variables" }, fields: [{ id: "v", type: "block", block: "variables", label: {} }] },
          { id: "dc", label: { fr: "Recueil" }, fields: [{ id: "d", type: "block", block: "data-collection", label: {} }] },
        ],
      },
      { kind: "fields", id: "out", group: "g", label: { fr: "Sortie" }, fields: [{ id: "x", type: "block", block: "export", label: {} }] },
    ],
  })!;

  it("is the template's page that places it, whatever its id", () => {
    expect(pageHolding(MOVED, { block: "variables" })).toBe("data");
    expect(pageHolding(MOVED, { block: "data-collection" })).toBe("data");
    expect(pageHolding(MOVED, { block: "export" })).toBe("out");
    expect(pageHolding(MOVED, { target: "context.content" })).toBe("intro");
    expect(pageHolding(MOVED, { section: "context" })).toBe("intro");
    expect(pageHolding(MOVED, { section: "variables" })).toBe("data");
    expect(pageHolding(MOVED, { section: "summary" })).toBe("summary");
  });

  it("is none when the template does not place it", () => {
    expect(pageHolding(MOVED, { block: "criteria" })).toBeUndefined();
    expect(pageHolding(MOVED, { target: "missingData.content" })).toBeUndefined();
    expect(pageHolding(MOVED, { section: "timeline" })).toBeUndefined();
  });

  it("is the app's page of the same name in the default template", () => {
    expect(pageHolding(DEFAULT_TEMPLATE, { block: "variables" })).toBe("variables");
    expect(pageHolding(DEFAULT_TEMPLATE, { block: "export" })).toBe("export");
    expect(pageHolding(DEFAULT_TEMPLATE, { section: "general-info" })).toBe("general-info");
  });
});

describe("reading a template from a file", () => {
  it("drops what it cannot show", () => {
    const parsed = parseProtocolTemplate({
      id: "t",
      name: "Mon template",
      groups: [{ id: "g", label: "Groupe", hue: "fuchsia" }, { id: "g" }, { label: "no id" }],
      sections: [
        { id: "context", group: "g", label: { fr: "Contexte", de: "Kontext" }, advanced: "yes" },
        { id: "context", group: "g" },
        { id: "not-a-section", group: "g" },
        "objectives",
      ],
    });
    expect(parsed).toMatchObject({
      id: "t",
      lineageId: "t",
      version: "1.0.0",
      name: { fr: "Mon template", en: "Mon template" },
      description: {},
      groups: [{ id: "g", label: { fr: "Groupe", en: "Groupe" }, hue: "slate" }],
    });
    // An app page of before becomes the default template's page, under its new name.
    expect(parsed!.sections).toHaveLength(1);
    expect(parsed!.sections[0]).toMatchObject({ kind: "fields", id: "context", group: "g", label: { fr: "Contexte" } });
    expect(parsed!.sections[0]).not.toHaveProperty("advanced");
    expect(templateFields(parsed!)).toMatchObject([{ id: "context", type: "markdown", target: "context.content" }]);
  });

  it("gives nothing for a template without groups or sections, and the protocol keeps the default", () => {
    expect(parseProtocolTemplate({ groups: [], sections: [{ id: "context" }] })).toBeNull();
    expect(parseProtocolTemplate("default")).toBeNull();
    const p = { ...createExampleProtocol(), template: { sections: [] } } as unknown as Parameters<typeof exportProjectsJson>[0][number];
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.template).toBeUndefined();
    expect(protocolTemplate(back)).toBe(DEFAULT_TEMPLATE);
  });

  it("drops a page that held only a retired block (custom sections), keeps one that held more", () => {
    const block = { id: "custom-sections", type: "block", block: "custom-sections", label: {} };
    const note = { id: "note", type: "markdown", label: { en: "Note" } };
    const parsed = parseProtocolTemplate({
      id: "t",
      groups: [{ id: "g" }],
      sections: [
        { kind: "fields", id: "custom-sections", group: "g", fields: [block] },
        { kind: "builtin", id: "custom-sections", group: "g" },
        { kind: "fields", id: "annexes", group: "g", tabs: [{ id: "a", fields: [block] }, { id: "b", fields: [note] }] },
        { kind: "fields", id: "context", group: "g", fields: [{ id: "context", type: "block", block: "custom-sections" }] },
        { kind: "fields", id: "empty", group: "g", fields: [] },
      ],
    });
    expect(parsed?.sections.map((s) => s.id)).toEqual(["annexes", "empty"]);
    expect(templateFields(parsed!).map((f) => f.id)).toEqual(["note"]);
  });

  it("never takes the Summary as a page of the template", () => {
    const parsed = parseProtocolTemplate({ id: "t", groups: [{ id: "g" }], sections: [{ id: "summary", group: "g" }, { id: "context", group: "g" }] });
    expect(parsed?.sections.map((s) => s.id)).toEqual(["context"]);
  });

  it("reads the default template back as it is", () => {
    expect(parseProtocolTemplate(JSON.parse(JSON.stringify(DEFAULT_TEMPLATE)))).toEqual(DEFAULT_TEMPLATE);
  });
});

describe("a template's own pages, made of fields", () => {
  const template = parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!;

  it("are read from a file: a slug id, a known icon, each field id once", () => {
    const parsed = parseProtocolTemplate({
      id: "t",
      groups: [{ id: "g" }],
      sections: [
        { kind: "fields", id: "context", group: "g", fields: [] },
        { kind: "fields", id: "Not A Slug", group: "g" },
        { kind: "fields", id: "a", group: "g", icon: "Skull", fields: [{ id: "x", type: "text" }] },
        { kind: "fields", id: "b", group: "g", label: { en: "B" }, tabs: [{ id: "t1", fields: [{ id: "x", type: "text" }, { id: "y", type: "yes-no" }] }, { id: "t1", fields: [] }] },
      ],
    })!;
    expect(parsed.sections.map((s) => s.id)).toEqual(["context", "a", "b"]);
    const [, a, b] = parsed.sections as FieldsTemplateSection[];
    expect(a.icon).toBeUndefined();
    expect(a.label).toEqual({ fr: "a", en: "a" });
    // "x" is the first page's: the second page keeps "y" only, in its one tab.
    expect(b.tabs).toEqual([{ id: "t1", label: { fr: "t1", en: "t1" }, fields: [{ id: "y", type: "yes-no", label: { fr: "y", en: "y" } }] }]);
    expect(templateFields(parsed).map((f) => f.id)).toEqual(["x", "y"]);
  });

  it("show in the sidebar and the header in their group, and have their URL", () => {
    const nav = templateNav(template, tFr, "fr");
    expect(nav[0].sections.map((s) => s.id)).toEqual(["general-info", "context", "objectives", "funding"]);
    expect(nav[0].sections[3]).toMatchObject({ label: "Dossier de financement", icon: "Euro", help: "Ce que l'appel demande." });
    expect(templateSection(template, "funding", tEn, "en")?.label).toBe("Funding application");
    expect(templateSectionIds(template)).toContain("funding");

    const protocol = { ...createExampleProtocol(), template };
    const state = { ...createInitialState(), projects: [protocol] };
    const route = parseRoute(`/protocols/${protocol.id.slice(0, 8)}/funding`, "");
    expect(route).toEqual({ view: "editor", projectParam: protocol.id.slice(0, 8), sectionId: "funding" });
    expect(applyRoute(state, route).activeSectionId).toBe("funding");
    // The same page in a protocol on the default template opens its first page.
    const plain = { ...state, projects: [{ ...protocol, template: undefined }] };
    expect(applyRoute(plain, route).activeSectionId).toBe(firstSection());
  });

  it("go in a document after the built-in section before them that the document writes", () => {
    expect(fieldsPagesPlacement(template, ["context", "objectives", "variables"]).get("objectives")?.map((p) => p.id)).toEqual(["funding"]);
    // A document that does not write the objectives puts the page after the context.
    expect(fieldsPagesPlacement(template, ["context", "variables"]).get("context")?.map((p) => p.id)).toEqual(["funding"]);
    expect(fieldsPagesPlacement(template, ["variables"]).get("")?.map((p) => p.id)).toEqual(["funding"]);
  });

  it("wear icons the app has", () => {
    for (const name of TEMPLATE_PAGE_ICONS) expect(LUCIDE_ICONS[name], name).toBeTruthy();
    // And every block of the app shows its own (the *Add a field* list, the editor).
    for (const block of BLOCK_IDS) expect(LUCIDE_ICONS[BLOCKS[block].icon], block).toBeTruthy();
  });
});

describe("a template's exports", () => {
  const read = (exports: unknown[]) => parseProtocolTemplate({ id: "t", name: { fr: "T" }, version: "1.0.0", groups: [{ id: "g", label: { fr: "G" } }], sections: [{ kind: "fields", id: "p", group: "g", label: { fr: "P" }, fields: [] }], exports })!.exports!;

  it("hold the default template's own exports, none the app's: a paginated report, a Word file, a Markdown text", () => {
    const exports = DEFAULT_TEMPLATE.exports ?? [];
    expect(exports.map((e) => [e.format, "builtin" in e])).toEqual([
      ["html", false],
      ["docx", false],
      ["md", false],
    ]);
    const report = exports[0];
    expect(report.paginate).toBe(true);
    expect(report.source).toContain('id="source"');
    // Its titles in the page's language, not in its text.
    expect(report.source).toContain("[[report.criteria.title]]");
    expect(report.source).not.toContain("Population et critères");
    expect(exports[1].fileName).toMatch(/\.docx$/);
  });

  it("read an app document of before (`builtin`) as the default template's export of its format", () => {
    const [html, word, md] = DEFAULT_TEMPLATE.exports!;
    expect(read([{ id: "builtin-report", builtin: "report" }, { id: "w", builtin: "word" }, { id: "p", builtin: "report-pdf" }, { id: "m", builtin: "markdown" }]).map((e) => e.id)).toEqual([html.id, word.id, md.id]);
    expect(read([{ id: "x", builtin: "report-html" }])[0]).toEqual(html);
    expect(read([{ id: "x", builtin: "unknown" }])).toEqual([]);
  });

  it("keep an HTML export's pagination", () => {
    expect(read([{ id: "a", format: "html", source: "", paginate: true }, { id: "b", format: "html", source: "" }]).map((e) => e.paginate)).toEqual([true, undefined]);
  });

  it("offers an HTML export as a page and a PDF unless it names one of them", () => {
    const [both, pdf] = read([
      { id: "a", format: "html", name: { fr: "A" }, source: "", outputs: ["html", "pdf"] },
      { id: "b", format: "html", name: { fr: "B" }, source: "", outputs: ["pdf", "zip"] },
    ]);
    expect(both.outputs).toBeUndefined();
    expect(htmlOutputs(both)).toEqual(["html", "pdf"]);
    expect(htmlOutputs(pdf)).toEqual(["pdf"]);
  });
});

describe("an export offered on the protocol's answer", () => {
  const template = parseProtocolTemplate({
    id: "t",
    groups: [{ id: "g", label: { fr: "G" } }],
    sections: [
      {
        kind: "fields",
        id: "p",
        group: "g",
        label: { fr: "P" },
        fields: [
          { id: "centres", type: "choice", label: { fr: "Centres" }, options: [{ id: "mono", label: { fr: "Mono" } }, { id: "multi", label: { fr: "Multi" } }] },
          { id: "note", type: "text", label: { fr: "Note" } },
        ],
      },
    ],
    exports: [
      { id: "a", format: "md", name: { fr: "A" }, source: "", when: { field: "centres", values: ["mono", "mono", 3, ""] } },
      { id: "b", format: "md", name: { fr: "B" }, source: "", when: { field: "centres", values: [] } },
      { id: "c", format: "md", name: { fr: "C" }, source: "", when: { field: "bad id!", values: ["x"] } },
    ],
  })!;
  const [mono, empty, bad] = template.exports!;

  it("is read from the file with the answers it names, a condition that names none dropped", () => {
    expect(mono.when).toEqual({ field: "centres", values: ["mono"] });
    expect(empty.when).toBeUndefined();
    expect(bad.when).toBeUndefined();
    expect(conditionFields(template).map((f) => f.id)).toEqual(["centres"]);
  });

  it("is offered on its answers, and to every protocol until the field is answered", () => {
    expect(exportOffered(mono, template, { centres: "mono" })).toBe(true);
    expect(exportOffered(mono, template, { centres: "multi" })).toBe(false);
    expect(exportOffered(mono, template, {})).toBe(true);
    expect(exportOffered(mono, template, { centres: "gone" })).toBe(true);
  });

  it("stays offered when its field or its answers are no longer the template's", () => {
    expect(exportOffered({ when: { field: "note", values: ["x"] } }, template, { note: "y" })).toBe(true);
    expect(exportOffered({ when: { field: "centres", values: ["other"] } }, template, { centres: "multi" })).toBe(true);
  });

  it("reads a multiple choice as any of its answers", () => {
    const multi = parseProtocolTemplate({ ...template, sections: [{ ...template.sections[0], fields: [{ id: "centres", type: "multi-choice", label: { fr: "C" }, options: [{ id: "mono", label: { fr: "M" } }, { id: "multi", label: { fr: "X" } }] }] }] })!;
    expect(exportOffered(mono, multi, { centres: ["multi", "mono"] })).toBe(true);
    expect(exportOffered(mono, multi, { centres: ["multi"] })).toBe(false);
  });
});
