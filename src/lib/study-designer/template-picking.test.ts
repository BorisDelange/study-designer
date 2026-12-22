import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE, DEFAULT_TEMPLATE_ID, type ProtocolTemplate } from "./protocol-template";
import { parseTemplateLibrary, serializeTemplateLibrary, type LibraryTemplate } from "./protocol-template-library";
import { documentKinds, EMPTY_TEMPLATE_QUERY, filterTemplates, preferredTemplateId, templateAuthors, templateItems, withPreferredTemplate } from "./template-picking";

function entry(id: string, over: Partial<ProtocolTemplate> = {}): LibraryTemplate {
  return { template: { ...structuredClone(DEFAULT_TEMPLATE), id, lineageId: `lin-${id}`, name: { fr: `Modèle ${id}`, en: `Template ${id}` }, description: { en: "" }, exports: [], ...over } };
}

describe("the template new protocols start with", () => {
  it("is the default template when no entry is marked", () => {
    expect(preferredTemplateId([entry("a"), entry("b")])).toBe(DEFAULT_TEMPLATE_ID);
  });

  it("is the marked entry, and marking another moves the mark", () => {
    const library = withPreferredTemplate([entry("a"), entry("b")], "a");
    expect(preferredTemplateId(library)).toBe("a");
    const moved = withPreferredTemplate(library, "b");
    expect(moved.filter((e) => e.preferred).map((e) => e.template.id)).toEqual(["b"]);
  });

  it("goes back to the default template when it is chosen, or when the marked one is gone", () => {
    const library = withPreferredTemplate([entry("a")], "a");
    expect(withPreferredTemplate(library, DEFAULT_TEMPLATE_ID).some((e) => e.preferred)).toBe(false);
    expect(preferredTemplateId(library.filter((e) => e.template.id !== "a"))).toBe(DEFAULT_TEMPLATE_ID);
  });

  it("is kept through the library's file", () => {
    const library = withPreferredTemplate([entry("a"), entry("b")], "b");
    expect(preferredTemplateId(parseTemplateLibrary(serializeTemplateLibrary(library)))).toBe("b");
  });
});

describe("the list of templates", () => {
  const word = entry("w", { name: { fr: "Rennes", en: "Rennes" }, createdBy: "Ana", updatedAt: "2026-12-20", exports: [{ id: "x", format: "docx", name: { en: "Protocol" } }] });
  const page = entry("p", { name: { fr: "Appel", en: "Call" }, createdBy: "Bob", updatedAt: "2026-12-21", exports: [{ id: "y", format: "html", name: { en: "Page" }, outputs: ["pdf"] }] });
  const items = templateItems([word, page]);

  it("puts the default template first, then the last changed", () => {
    expect(items.map((i) => i.template.id)).toEqual([DEFAULT_TEMPLATE_ID, "p", "w"]);
  });

  it("names the documents a template gives", () => {
    expect(documentKinds(word.template)).toEqual(["docx"]);
    expect(documentKinds(page.template)).toEqual(["pdf"]);
    expect(documentKinds(entry("n", { exports: [{ id: "z", format: "html", name: { en: "" } }] }).template)).toEqual(["pdf", "html"]);
  });

  it("searches, filters by document and author, and sorts", () => {
    expect(filterTemplates(items, { ...EMPTY_TEMPLATE_QUERY, search: "renn" }, "fr").map((i) => i.template.id)).toEqual(["w"]);
    expect(filterTemplates(items, { ...EMPTY_TEMPLATE_QUERY, documents: ["docx"] }, "fr").map((i) => i.template.id)).toEqual([DEFAULT_TEMPLATE_ID, "w"]);
    expect(filterTemplates(items, { ...EMPTY_TEMPLATE_QUERY, authors: ["Bob"] }, "fr").map((i) => i.template.id)).toEqual(["p"]);
    expect(filterTemplates([items[1], items[2]], { ...EMPTY_TEMPLATE_QUERY, sort: { key: "name", dir: "asc" } }, "fr").map((i) => i.template.id)).toEqual(["p", "w"]);
    expect(templateAuthors(items, "fr")).toEqual(["Ana", "Bob"]);
  });
});
