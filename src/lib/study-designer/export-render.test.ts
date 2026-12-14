import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { buildExportData, renderHtmlExport, renderMarkdownExport, renderPlaceholders, sanitizeCss, sanitizeHtml } from "./export-render";
import { exportOutline, starterHtml, starterMarkdown } from "./export-starters";
import { buildTemplateData } from "./export-data";
import { DEFAULT_TEMPLATE, parseProtocolTemplate } from "./protocol-template";
import { FIELDS_TEMPLATE_JSON, FIELDS_VALUES } from "./testing/fields-template";

const fr = getStudyDesignerLabels("fr");
const t = (key: string) => fr[key] ?? key;
const plain = (_tag: string, v: unknown) => (typeof v === "string" ? v : "");

describe("the placeholders", () => {
  it("write values, show a block when a value is written or empty, and loop over lists", () => {
    const scope = { a: "A", empty: "", list: [{ n: "1" }, { n: "2" }], none: [] };
    expect(renderPlaceholders("[[a]]-[[missing]]", scope, plain)).toBe("A-");
    expect(renderPlaceholders("[[#a]]yes[[/a]][[#empty]]no[[/empty]][[^empty]]empty[[/empty]]", scope, plain)).toBe("yesempty");
    expect(renderPlaceholders("[[#list]]<[[n]]>[[/list]][[#none]]x[[/none]]", scope, plain)).toBe("<1><2>");
    // Inside a loop, the item's tags first, then the outer ones.
    expect(renderPlaceholders("[[#list]][[n]][[a]] [[/list]]", scope, plain)).toBe("1A 2A ");
    // Nested sections of the same tag, an unclosed one, a stray closing tag.
    expect(renderPlaceholders("[[#a]]1[[#a]]2[[/a]]3[[/a]]", scope, plain)).toBe("123");
    expect(renderPlaceholders("[[#a]]open", scope, plain)).toBe("open");
    expect(renderPlaceholders("x[[/a]]y", scope, plain)).toBe("xy");
    expect(renderPlaceholders("[[ fields.my-field ]]", { "fields.my-field": "F" }, plain)).toBe("F");
  });
});

describe("an HTML template made safe", () => {
  it("drops scripts, frames, forms and event attributes", () => {
    const out = sanitizeHtml(`<p onclick="steal()">Hi</p><script>alert(1)</script><iframe src="https://x"></iframe><form action="https://x"><input></form><img src=x onerror=alert(1)>`);
    expect(out).not.toMatch(/script|iframe|onclick|onerror|<form|alert\(1\)/i);
    expect(out).toContain("<p>Hi</p>");
  });

  it("never fetches from another site; a link stays, a javascript: address goes", () => {
    const out = sanitizeHtml(`<img src="https://tracker.example/p.png"><img src="data:image/png;base64,AAA"><a href="https://example.org">site</a><a href="javascript:alert(1)">bad</a><link rel="stylesheet" href="https://x">`);
    expect(out).not.toContain("tracker.example");
    expect(out).toContain('src="data:image/png;base64,AAA"');
    expect(out).toContain('href="https://example.org"');
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<link");
  });

  it("cleans the stylesheet: no import, no remote url()", () => {
    const css = sanitizeCss(`@import url("https://x/a.css"); body { background: url(https://x/bg.png); } h1 { background: url(data:image/png;base64,AA) } </style><script>`);
    expect(css).not.toContain("@import");
    expect(css).not.toContain("https://x/bg.png");
    expect(css).toContain("data:image/png");
    expect(css).not.toContain("</style");
  });
});

describe("the HTML and Markdown exports", () => {
  it("start from the template, page after page, each item's tags under its name", () => {
    const outline = exportOutline(DEFAULT_TEMPLATE, t, "fr", true);
    const general = outline.find((p) => p.title === "Informations générales")!;
    // The title block holds the acronym and the title; the authors go as their loop.
    expect(general.items.map((i) => i.tag)).toEqual(expect.arrayContaining(["status", "version", "authors_list"]));
    expect(general.items.map((i) => i.tag)).not.toContain("acronym");
    expect(outline.flatMap((p) => p.items.map((i) => i.tag))).toEqual(expect.arrayContaining(["context", "primary_objective", "inclusion_criteria", "references_list"]));
    // Word has no loops: the plain list instead.
    expect(exportOutline(DEFAULT_TEMPLATE, t, "fr", false).flatMap((p) => p.items.map((i) => i.tag))).toContain("authors");
  });

  it("fill the starters with the protocol: escaped values, long texts rendered, authors looped", () => {
    const p = createExampleProtocol();
    p.generalInfo.title = "Mortalité <en réa>";
    p.generalInfo.authors = [
      { id: "a", firstName: "Ada", lastName: "Lovelace", role: "PI", profession: "", email: "", orcid: "", affiliations: [{ id: "f", text: "Inserm" }] },
      { id: "b", firstName: "Marie", lastName: "Curie", role: "", profession: "", email: "", orcid: "" },
    ];
    const data = buildExportData(p, t, "fr");
    const { source, style } = starterHtml(DEFAULT_TEMPLATE, t, "fr");
    const html = renderHtmlExport(source, style, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => `<div class="md">${md.length}</div>` });
    expect(html).toContain("Mortalité &lt;en réa&gt;");
    expect(html).toContain('<div class="md">');
    expect(html).toContain('<body data-ready="1">');
    expect(html).toContain("<li><strong>Ada Lovelace</strong> — PI<br><span class=\"muted\">Inserm</span></li>");
    expect(html).toContain("<li><strong>Marie Curie</strong></li>");
    expect(html).not.toContain("[[");

    const md = renderMarkdownExport(starterMarkdown(DEFAULT_TEMPLATE, t, "fr"), data);
    expect(md).toContain("# Mortalité <en réa>");
    // A long text keeps its Markdown.
    expect(md).toContain(p.context.content.trim().slice(0, 40));
    expect(md).not.toContain("[[");
  });

  it("give every field of the template's own pages, and each page, a placeholder", () => {
    const p = { ...createDefaultProtocol(), template: parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!, fields: FIELDS_VALUES };
    const data = buildTemplateData(p, t, "fr");
    expect(data["fields.duration"]).toBe("24 mo");
    expect(data["fields.summary"]).toBe("Un résumé court.");
    expect(data["fields.costs"]).toBe("Ingénieur | 45 000");
    expect(data["pages.funding"]).toContain("Mots-clés\n- données\n- OMOP");
    const md = renderMarkdownExport("[[fields.summary]]", buildExportData(p, t, "fr"));
    expect(md).toBe("Un **résumé** court.");
  });
});
