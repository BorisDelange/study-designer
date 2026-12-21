// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { StudyProtocol } from "./types";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { buildExportData, renderHtmlExport, renderMarkdownExport, renderPlaceholders, withTableOfContents } from "./export-render";
import { starterHtml, starterMarkdown } from "./export-starters";
import { PAGINATE_SCRIPT, PRINT_SCRIPT, TOOLTIP_SCRIPT } from "./report/report-template";
import { buildTemplateData } from "./export-data";
import { exportToMarkdown } from "./export-markdown";
import { DEFAULT_TEMPLATE, parseProtocolTemplate } from "./protocol-template";
import { FIELDS_TEMPLATE_JSON, FIELDS_VALUES } from "./testing/fields-template";
import { longReportProtocol } from "./testing/report-fixtures";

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

describe("an HTML export's page", () => {
  const data = () => buildExportData(createExampleProtocol(), t, "fr");
  const options = { title: "x", lang: "fr", renderMarkdown: (md: string) => md };
  const hash = (script: string) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`;

  it("runs no script of its template's, even one its placeholders put together", async () => {
    const html = await renderHtmlExport(`<p>[[acronym]]</p><scr[[^acronym]][[/acronym]]ipt>alert(1)</script><img src=x onerror="alert(1)">`, "", data(), options);
    expect(html).not.toMatch(/<script|onerror/i);
    expect(html).toContain("<p>IMPACT</p>");
  });

  it("keeps a template's loops between table rows, each item a row", async () => {
    const p = longReportProtocol();
    const html = await renderHtmlExport(`<table><tbody>[[#authors_list]]<tr><td>[[name]]</td></tr>[[/authors_list]]</tbody></table>`, "", buildExportData(p, t, "fr"), options);
    expect(p.generalInfo.authors.length).toBeGreaterThan(1);
    expect(html.match(/<tr><td>/g)).toHaveLength(p.generalInfo.authors.length);
  });

  it("carries a Content-Security-Policy: the app's own scripts only, by hash, and nothing loaded but data: images", async () => {
    const plainPage = await renderHtmlExport("<main></main>", "", data(), options);
    expect(plainPage).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'none'; form-action 'none'">`);
    // Before anything the page holds.
    expect(plainPage.indexOf("Content-Security-Policy")).toBeLessThan(plainPage.indexOf("<style>"));
    const paged = await renderHtmlExport("<main></main>", "", data(), { ...options, paginate: true, print: true });
    expect(paged).toContain(`script-src ${hash(PAGINATE_SCRIPT)} ${hash(TOOLTIP_SCRIPT)} ${hash(PRINT_SCRIPT)};`);
    expect(paged).toContain(`<script>${PRINT_SCRIPT}</script>`);
    // The print side only for the print frame.
    expect(await renderHtmlExport("<main></main>", "", data(), { ...options, paginate: true })).not.toContain(PRINT_SCRIPT);
    expect(await renderHtmlExport("<main></main>", "", data(), { ...options, print: true })).toContain(`script-src ${hash(PRINT_SCRIPT)};`);
  });

  it("writes a stylesheet that cannot close its style element or fetch", async () => {
    const html = await renderHtmlExport("<main></main>", `</style><script>alert(1)</script> body { background: url(https://x/p.png) }`, data(), options);
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("https://x/p.png");
  });

  it("embeds the attached images the report's parts show", async () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const p: StudyProtocol = { ...createExampleProtocol(), texts: undefined };
    p.context = { ...p.context, content: "![Flow](attachments/flow.png)" };
    const embedded = buildExportData(p, t, "fr", undefined, { images: { "flow.png": png } });
    expect(embedded.html["report.context"]).toContain(`src="${png}"`);
    expect((await renderHtmlExport("<main>[[report.context]]</main>", "", embedded, options))).toContain(`src="${png}"`);
    // Without its bytes, its text; the next export does not keep the last one's images.
    expect(buildExportData(p, t, "fr").html["report.context"]).not.toContain(png);
  });

  it("reads a heading's id in either quote for the table of contents", () => {
    const html = withTableOfContents(`<nav class="toc">@@SD-TOC@@</nav><section class='annex' style='--sec:#123'><h2 data-toc id='intro'><span>Intro</span></h2></section>`);
    expect(html).toContain('<a href="#intro">');
    expect(html).toContain('data-for="intro"');
    expect(html).toContain('<span class="toc-n">A</span>');
    expect(html).toContain('style="color:#123"');
    expect(html).not.toContain(' id="s1"');
  });
});

describe("the HTML and Markdown exports", () => {
  it("lay an HTML export out as the app's report: its sections written by the report, numbered, a table of contents", async () => {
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
    const html = await renderHtmlExport(source, style, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => `<div class="md">${md.length}</div>` });
    expect(html).toContain("Mortalité &lt;en réa&gt;");
    // As the sanitizer writes it back: an apostrophe needs no entity between tags.
    expect(html).toContain(data.html["report.criteria"].replaceAll("&#39;", "'"));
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
    expect(await renderHtmlExport(source, style, empty, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md })).not.toContain(">Références</span></h2>");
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

  it("write one export in either language: its sections' titles and the report's words follow the page", async () => {
    const p = createExampleProtocol();
    const en = getStudyDesignerLabels("en") as Record<string, string>;
    const tEn = (key: string) => en[key] ?? key;
    const { source, style } = DEFAULT_TEMPLATE.exports![0];
    const page = (lang: "fr" | "en") => renderHtmlExport(source!, style!, buildExportData(p, lang === "fr" ? t : tEn, lang), { title: "IMPACT", lang, renderMarkdown: (md) => md });
    const [frPage, enPage] = await Promise.all([page("fr"), page("en")]);
    expect(frPage).toContain("Population et critères</span></h2>");
    expect(frPage).toContain('<div class="toc-title">Sommaire</div>');
    expect(enPage).toContain("Population &amp; Criteria</span></h2>");
    expect(enPage).toContain('<div class="toc-title">Contents</div>');
    const md = (lang: "fr" | "en") => renderMarkdownExport(DEFAULT_TEMPLATE.exports![2].source!, buildExportData(p, lang === "fr" ? t : tEn, lang));
    expect(md("fr")).toMatch(/^## Sommaire$/m);
    expect(md("en")).toMatch(/^## Contents$/m);
    expect(md("en")).toMatch(/^## Population & Criteria$/m);
  });

  it("paginate an HTML export with the app's own script when asked, sections on new pages as an option", async () => {
    const data = buildExportData(createExampleProtocol(), t, "fr");
    const { source, style } = DEFAULT_TEMPLATE.exports![0];
    const paged = await renderHtmlExport(source!, style!, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md, paginate: true });
    expect(paged).toContain('<div id="book"></div>');
    expect(paged).toContain("function paginate()");
    // Ready once laid out, by the script, not before (printing waits for it).
    expect(paged).toMatch(/<body>\n<div id="book">/);
    expect(paged).not.toContain('data-ready="1"');
    expect(await renderHtmlExport(source!, style!, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => md, paginate: true, sectionBreak: true })).toContain('<body data-section-break="1">');
    // The export's own scripts are still dropped: only the app's run.
    const own = await renderHtmlExport('<div id="source"><main><script>alert(1)</script></main></div>', "", data, { title: "x", lang: "fr", renderMarkdown: (md) => md, paginate: true });
    expect(own).not.toContain("alert(1)");
  });

  it("write the template's pages an export does not place, after its own sections", async () => {
    const p = { ...createDefaultProtocol(), template: parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!, fields: FIELDS_VALUES };
    const data = buildExportData(p, t, "fr");
    const [report, , markdown] = DEFAULT_TEMPLATE.exports!;
    const html = await renderHtmlExport(report.source!, report.style!, data, { title: "x", lang: "fr", renderMarkdown: (md) => md });
    expect(html).toContain("Dossier de financement</span></h2>");
    expect(html).toMatch(/<a href="#s\d+">.*?<span class="toc-t">Dossier de financement<\/span>/);
    expect(renderMarkdownExport(markdown.source!, data)).toMatch(/^## Dossier de financement$/m);
    // Placed by the export itself: once, where it is.
    const placed = await renderHtmlExport("<main>[[report.other_pages]]<section><h2 data-toc><span>F</span></h2>[[report.page.funding]]</section></main>", "", data, { title: "x", lang: "fr", renderMarkdown: (md) => md });
    expect(placed).not.toContain("Dossier de financement</span></h2>");
  });

  it("number an export's sections on their headings, with or without a table of contents", async () => {
    const html = await renderHtmlExport('<main><section><h2 data-toc><span>A</span></h2></section><section class="annex"><h2 data-toc><span>B</span></h2></section></main>', "", buildExportData(createDefaultProtocol(), t, "fr"), { title: "x", lang: "fr", renderMarkdown: (md) => md });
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
