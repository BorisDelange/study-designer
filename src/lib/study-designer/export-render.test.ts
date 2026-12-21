import { describe, expect, it } from "vitest";
import type { StudyProtocol } from "./types";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { buildExportData, renderHtmlExport, renderMarkdownExport, renderPlaceholders, sanitizeCss, sanitizeHtml } from "./export-render";
import { exportOutline, starterHtml, starterMarkdown } from "./export-starters";
import { buildTemplateData } from "./export-data";
import { exportToMarkdown } from "./export-markdown";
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

  it("lay an HTML export out as the app's report: its sections written by the report, numbered, a table of contents", () => {
    // One value per text, as written here (the example's French and English set aside).
    const p: StudyProtocol = { ...createExampleProtocol(), texts: undefined };
    p.generalInfo.title = "Mortalité <en réa>";
    const data = buildExportData(p, t, "fr");
    const { source, style } = starterHtml(DEFAULT_TEMPLATE, t, "fr");
    // The report's stylesheet, and each section's body a placeholder the report fills.
    expect(style).toContain(".cover");
    // The sheet is centred: the body is not held to the plain export's width.
    expect(style).toMatch(/body \{ max-width:none; \}/);
    expect(source).toContain("[[report.criteria]]");
    expect(source).toContain("[[report.toc]]");
    const html = renderHtmlExport(source, style, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => `<div class="md">${md.length}</div>` });
    expect(html).toContain("Mortalité &lt;en réa&gt;");
    expect(html).toContain(data.html["report.criteria"]);
    expect(html).toContain('class="fact-grid"');
    // No placeholder left (the timeline's tooltips hold JSON, "[[…", of their own).
    expect(html).not.toMatch(/\[\[\s*[#^/]?\s*[A-Za-z0-9_.-]+\s*\]\]/);
    // The contents list every section written, linked to its heading.
    // Many sections: set tighter, as the report sets them.
    const toc = html.match(/<nav class="toc toc-long[^"]*">[\s\S]*?<\/nav>/)![0];
    expect(toc).toContain('href="#s1"');
    expect(toc).toContain('<span class="toc-t">Population et critères</span>');
    expect(toc).toContain('<span class="toc-n">A</span>');
    expect(html).toContain('<h2 data-toc="s1" id="s1" data-n="1">');
    // Each section's title in the page's language, the contents' page numbers left to the pagination.
    expect(html).toContain('<span><span class="h2-n" data-n="5"></span>Population et critères</span></h2>');
    expect(toc).toContain('<span class="toc-pg" data-for="s1"></span>');
    // Not paginated unless asked: no script, ready as it is.
    expect(html).not.toContain("<script>");
    expect(html).toContain('<body data-ready="1">');
    // A section with nothing to write is left out, heading and all.
    const empty = buildExportData({ ...p, references: [] }, t, "fr");
    expect(renderHtmlExport(source, style, empty, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md })).not.toContain(">Références</span></h2>");
  });

  it("fill the Markdown starter as the app's Markdown: its sections, their table of contents, an empty one left out", () => {
    // One value per text, as written here (the example's French and English set aside).
    const p: StudyProtocol = { ...createExampleProtocol(), texts: undefined };
    p.generalInfo.title = "Mortalité <en réa>";
    const data = buildExportData(p, t, "fr");
    const md = renderMarkdownExport(starterMarkdown(DEFAULT_TEMPLATE, t, "fr"), data);
    expect(md).toContain(`# ${p.generalInfo.acronym} — Mortalité <en réa>`);
    expect(md).toContain(p.context.content.trim().slice(0, 40));
    expect(md).not.toContain("[[");
    // Each section's body is the app's Markdown's.
    const builtin = exportToMarkdown(p, t, "fr");
    expect(data.reportMarkdown["report.criteria"]).toBeTruthy();
    expect(builtin).toContain(data.reportMarkdown["report.criteria"]);
    expect(md).toContain(data.reportMarkdown["report.criteria"]);
    expect(md).toContain(data.reportMarkdown["report.badges"]);
    // The table of contents lists the sections written.
    expect(md).toContain("- [Contexte et justification](#contexte-et-justification)");
    const empty = buildExportData({ ...p, references: [] }, t, "fr");
    expect(empty.reportMarkdown["report.references"]).toBeUndefined();
    expect(renderMarkdownExport(starterMarkdown(DEFAULT_TEMPLATE, t, "fr"), empty)).not.toMatch(/^## Références/m);
  });

  it("write one export in either language: its sections' titles and the report's words follow the page", () => {
    const p = createExampleProtocol();
    const en = getStudyDesignerLabels("en") as Record<string, string>;
    const tEn = (key: string) => en[key] ?? key;
    const { source, style } = DEFAULT_TEMPLATE.exports![0];
    const page = (lang: "fr" | "en") => renderHtmlExport(source!, style!, buildExportData(p, lang === "fr" ? t : tEn, lang), { title: "IMPACT", lang, renderMarkdown: (md) => md });
    expect(page("fr")).toContain("Population et critères</span></h2>");
    expect(page("fr")).toContain('<div class="toc-title">Sommaire</div>');
    expect(page("en")).toContain("Population &amp; Criteria</span></h2>");
    expect(page("en")).toContain('<div class="toc-title">Contents</div>');
    const md = (lang: "fr" | "en") => renderMarkdownExport(DEFAULT_TEMPLATE.exports![2].source!, buildExportData(p, lang === "fr" ? t : tEn, lang));
    expect(md("fr")).toMatch(/^## Sommaire$/m);
    expect(md("en")).toMatch(/^## Contents$/m);
    expect(md("en")).toMatch(/^## Population & Criteria$/m);
  });

  it("paginate an HTML export with the app's own script when asked, sections on new pages as an option", () => {
    const data = buildExportData(createExampleProtocol(), t, "fr");
    const { source, style } = DEFAULT_TEMPLATE.exports![0];
    const paged = renderHtmlExport(source!, style!, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md, paginate: true });
    expect(paged).toContain('<div id="book"></div>');
    expect(paged).toContain("function paginate()");
    // Ready once laid out, by the script, not before (printing waits for it).
    expect(paged).toMatch(/<body>\n<div id="book">/);
    expect(paged).not.toContain('data-ready="1"');
    expect(renderHtmlExport(source!, style!, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md, paginate: true, sectionBreak: true })).toContain('<body data-section-break="1">');
    // The export's own scripts are still dropped: only the app's run.
    const own = renderHtmlExport('<div id="source"><main><script>alert(1)</script></main></div>', "", data, { title: "x", lang: "fr", renderMarkdown: (md) => md, paginate: true });
    expect(own).not.toContain("alert(1)");
  });

  it("write the template's pages an export does not place, after its own sections", () => {
    const p = { ...createDefaultProtocol(), template: parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!, fields: FIELDS_VALUES };
    const data = buildExportData(p, t, "fr");
    const [report, , markdown] = DEFAULT_TEMPLATE.exports!;
    const html = renderHtmlExport(report.source!, report.style!, data, { title: "x", lang: "fr", renderMarkdown: (md) => md });
    expect(html).toContain("Dossier de financement</span></h2>");
    expect(html).toMatch(/<a href="#s\d+">.*?<span class="toc-t">Dossier de financement<\/span>/);
    expect(renderMarkdownExport(markdown.source!, data)).toMatch(/^## Dossier de financement$/m);
    // Placed by the export itself: once, where it is.
    const placed = renderHtmlExport("<main>[[report.other_pages]]<section><h2 data-toc><span>F</span></h2>[[report.page.funding]]</section></main>", "", data, { title: "x", lang: "fr", renderMarkdown: (md) => md });
    expect(placed).not.toContain("Dossier de financement</span></h2>");
  });

  it("number an export's sections on their headings, with or without a table of contents", () => {
    const html = renderHtmlExport('<main><section><h2 data-toc><span>A</span></h2></section><section class="annex"><h2 data-toc><span>B</span></h2></section></main>', "", buildExportData(createDefaultProtocol(), t, "fr"), { title: "x", lang: "fr", renderMarkdown: (md) => md });
    expect(html).toContain('<h2 data-toc="s1" id="s1" data-n="1"><span><span class="h2-n" data-n="1"></span>A</span>');
    expect(html).toContain('<h2 data-toc="s2" id="s2"><span>B</span>');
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
