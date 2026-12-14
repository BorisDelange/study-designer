import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { buildTemplateData } from "./export-data";
import { buildExportData, renderMarkdownExport } from "./export-render";
import { itemTags, suggestTag, tagProblem } from "./export-tags";
import { fieldsPage, pageFields, parseProtocolTemplate } from "./protocol-template";

const t = (key: string) => getStudyDesignerLabels("fr")[key] ?? key;

const template = parseProtocolTemplate({
  id: "t",
  name: { fr: "T" },
  version: "1.0.0",
  groups: [{ id: "g", label: { fr: "G" } }],
  sections: [
    {
      kind: "fields",
      id: "budget",
      group: "g",
      label: { fr: "Budget" },
      fields: [
        { id: "funder", type: "text", label: { fr: "Financeur" }, tag: "funder" },
        { id: "summary", type: "markdown", label: { fr: "Résumé" }, tag: "lay_summary" },
        { id: "twice", type: "text", label: { fr: "Doublon" }, tag: "funder" },
        { id: "app", type: "text", label: { fr: "App" }, tag: "acronym" },
        { id: "untagged", type: "text", label: { fr: "Sans balise" } },
        { id: "context", type: "markdown", target: "context.content", label: { fr: "Contexte" }, tag: "mine" },
        { id: "authors", type: "block", block: "authors", label: {} },
      ],
    },
  ],
})!;
const fields = pageFields(fieldsPage(template, "budget")!);
const field = (id: string) => fields.find((f) => f.id === id)!;

describe("export tags", () => {
  it("are read for a template's own fields only, once each, never one of the app's", () => {
    expect(field("funder").tag).toBe("funder");
    expect(field("twice")).not.toHaveProperty("tag");
    expect(field("app")).not.toHaveProperty("tag");
    expect(field("context")).not.toHaveProperty("tag");
  });

  it("are the app's for its items, the chosen one for a field of the template's own", () => {
    expect(itemTags(field("context"))).toEqual(["context"]);
    expect(itemTags(field("authors"))).toEqual(["authors", "authors_list"]);
    expect(itemTags(field("funder"))).toEqual(["funder"]);
    expect(itemTags(field("untagged"))).toEqual([]);
  });

  it("say why a tag cannot be a field's, and suggest a free one from its label", () => {
    expect(tagProblem(template, "untagged", "Funder")).toBe("format");
    expect(tagProblem(template, "untagged", "inclusion_criteria")).toBe("reserved");
    expect(tagProblem(template, "untagged", "funder")).toBe("taken");
    expect(tagProblem(template, "funder", "funder")).toBeNull();
    expect(suggestTag(template, "Organisme financeur")).toBe("organisme_financeur");
    expect(suggestTag(template, "Funder")).toBe("funder_2");
    expect(suggestTag(template, "Titre")).toBe("titre");
  });

  it("write the field's value, in Word as in HTML and Markdown", () => {
    const protocol = { ...createDefaultProtocol(), template, fields: { funder: "ANR", summary: "**Court**", untagged: "x" } };
    const data = buildTemplateData(protocol, t, "fr");
    expect(data.funder).toBe("ANR");
    expect(data.lay_summary).toBe("Court");
    expect(renderMarkdownExport("[[funder]] / [[lay_summary]]", buildExportData(protocol, t, "fr"))).toBe("ANR / **Court**");
  });
});
