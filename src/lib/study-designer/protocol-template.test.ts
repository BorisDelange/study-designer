import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { importProjectsJson, exportProjectsJson } from "./persistence";
import {
  DEFAULT_TEMPLATE,
  firstSection,
  parseProtocolTemplate,
  protocolTemplate,
  sectionHex,
  templateNav,
  templateSection,
  templateSectionIds,
  type ProtocolTemplate,
} from "./protocol-template";
import { applyRoute, parseRoute } from "./routes";
import { BUILTIN_SECTION_IDS, fillsPage, GROUP_HUES } from "./sections-config";
import { createInitialState } from "./defaults";

const fr = getStudyDesignerLabels("fr");
const en = getStudyDesignerLabels("en");
const tFr = (key: string) => fr[key] ?? key;
const tEn = (key: string) => en[key] ?? key;

/** A call for projects' template: two groups, a few sections, renamed. */
const CALL: ProtocolTemplate = {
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
      ["timeline", "regulatory", "references", "attachments", "custom-sections"],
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
    expect(simple).not.toContain("custom-sections");
    expect(simple).toContain("attachments");
  });

  it("is the template of a protocol without one", () => {
    expect(protocolTemplate(createExampleProtocol())).toBe(DEFAULT_TEMPLATE);
    expect(protocolTemplate(null)).toBe(DEFAULT_TEMPLATE);
    // A protocol opens on its Summary, which every protocol has, above its template's groups.
    expect(firstSection(DEFAULT_TEMPLATE)).toBe("summary");
    expect(templateSectionIds(DEFAULT_TEMPLATE)[0]).toBe("summary");
    expect(templateNav(DEFAULT_TEMPLATE, tFr, "fr").flatMap((g) => g.sections.map((s) => s.id))).not.toContain("summary");
    expect(templateSection(DEFAULT_TEMPLATE, "summary", tEn, "en")).toMatchObject({ label: "Summary", icon: "LayoutDashboard" });
  });

  it("keeps the long texts filling the page while editing", () => {
    expect(BUILTIN_SECTION_IDS.filter(fillsPage)).toEqual(["context", "objectives", "data-sources", "missing-data", "analysis", "regulatory"]);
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
    expect(back.template).toEqual(parseProtocolTemplate(CALL));
    expect(templateSectionIds(protocolTemplate(back))).toEqual(["summary", "context", "objectives", "timeline", "export"]);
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
    expect(parsed).toEqual({
      id: "t",
      lineageId: "t",
      version: "1.0.0",
      name: { fr: "Mon template", en: "Mon template" },
      description: {},
      groups: [{ id: "g", label: { fr: "Groupe", en: "Groupe" }, hue: "slate" }],
      sections: [{ kind: "builtin", id: "context", group: "g", label: { fr: "Contexte" } }],
    });
  });

  it("gives nothing for a template without groups or sections, and the protocol keeps the default", () => {
    expect(parseProtocolTemplate({ groups: [], sections: [{ id: "context" }] })).toBeNull();
    expect(parseProtocolTemplate("default")).toBeNull();
    const p = { ...createExampleProtocol(), template: { sections: [] } } as unknown as Parameters<typeof exportProjectsJson>[0][number];
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.template).toBeUndefined();
    expect(protocolTemplate(back)).toBe(DEFAULT_TEMPLATE);
  });

  it("never takes the Summary as a page of the template", () => {
    const parsed = parseProtocolTemplate({ id: "t", groups: [{ id: "g" }], sections: [{ id: "summary", group: "g" }, { id: "context", group: "g" }] });
    expect(parsed?.sections.map((s) => s.id)).toEqual(["context"]);
  });

  it("reads the default template back as it is", () => {
    expect(parseProtocolTemplate(JSON.parse(JSON.stringify(DEFAULT_TEMPLATE)))).toEqual(DEFAULT_TEMPLATE);
  });
});
