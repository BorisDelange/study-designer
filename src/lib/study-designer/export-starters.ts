import { itemTags, LOOP_TAGS, MARKDOWN_TAGS } from "./export-tags";
import { localizedText, pageFields, type ProtocolTemplate } from "./protocol-template";
import { TEMPLATE_PLACEHOLDERS } from "./template-placeholders";
import { reportSlots } from "./report/render-html";
import { LINKR_LOGO_SVG, REPORT_STYLE } from "./report/report-template";
import { OTHER_PAGES_TAG } from "./export-render";

/**
 * The exports a template starts with, one per format. HTML and PDF: the app's report, laid out
 * as it is (its stylesheet, its cover, a section per part the template can hold, each filled by
 * the report itself through `report.<id>`), its text and order free to change. Word: the app's
 * Word document the same way (`template-starter.ts`). Markdown: the app's Markdown, the same way. Pure.
 */

/** Tags shown as one line each in the title block, never repeated in a page. */
const TITLE_TAGS = ["acronym", "title"];
const FACT_TAGS = new Set(["version", "status", "study_type", "start_date", "end_date"]);

export interface OutlineItem {
  tag: string;
  label: string;
  kind: "markdown" | "text" | "fact" | "loop";
}

export interface OutlinePage {
  title: string;
  items: OutlineItem[];
}

const tagLabel = (tag: string, t: (key: string) => string) => {
  const known = TEMPLATE_PLACEHOLDERS.find((p) => p.tag === tag);
  return known ? t(known.descKey) : tag;
};

/**
 * The template's pages and what each writes. `loops`: a list goes as its loop (HTML and Markdown,
 * `authors_list`), else as its plain text (Word, `authors`).
 */
export function exportOutline(template: ProtocolTemplate, t: (key: string) => string, locale: string, loops: boolean): OutlinePage[] {
  const pages: OutlinePage[] = [];
  for (const page of template.sections) {
    const items: OutlineItem[] = [];
    for (const field of pageFields(page)) {
      const tags = itemTags(field).filter((tag) => !TITLE_TAGS.includes(tag));
      // A list and its loop: one of the two.
      const kept = tags.filter((tag) => (loops ? !tags.includes(`${tag}_list`) : !(tag in LOOP_TAGS)));
      const own = localizedText(field.label, locale) || (field.block ? t(`sd.block.${field.block}`) : "");
      for (const tag of kept) {
        const markdown = MARKDOWN_TAGS.has(tag) || (!field.block && !field.target && field.type === "markdown");
        items.push({
          tag,
          // One tag: the item's name; several (a block's): each tag's.
          label: kept.length === 1 && own ? own : tagLabel(tag, t),
          kind: tag in LOOP_TAGS ? "loop" : FACT_TAGS.has(tag) ? "fact" : markdown ? "markdown" : "text",
        });
      }
    }
    if (items.length) pages.push({ title: localizedText(page.label, locale) || page.id, items });
  }
  return pages;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const HTML_LOOPS: Record<string, string> = {
  authors_list: `<ul class="authors">[[#authors_list]]<li><strong>[[name]]</strong>[[#role]] — [[role]][[/role]][[#affiliations]]<br><span class="muted">[[affiliations]]</span>[[/affiliations]]</li>[[/authors_list]]</ul>`,
  references_list: `<ol>[[#references_list]]<li>[[citation]]</li>[[/references_list]]</ol>`,
  secondary_objectives_list: `<ul>[[#secondary_objectives_list]]<li>[[text]]</li>[[/secondary_objectives_list]]</ul>`,
};

/**
 * A whole HTML export laid out as the app's report: its stylesheet, its page header, its cover
 * (title, description, badges, authors, table of contents), the study at a glance, then each
 * section the template can hold, its heading's title in the page's language
 * (`[[report.<id>.title]]`) and its body the report's (`[[report.<id>]]`, left out with nothing to
 * write), and the appendix of concepts. Paginated, it reads as the report (`paginate`); the
 * section numbers come from the stylesheet (`.h2-n`, which the app gives each heading).
 */
export function starterHtml(template: ProtocolTemplate, t: (key: string) => string, locale: string): { source: string; style: string } {
  const sections = reportSlots(template, t, locale).flatMap((slot) => {
    const cls = slot.annex ? ' class="new annex"' : "";
    const section = `[[#${slot.tag}]]\n<section${cls} style="--sec:${slot.color}"><h2 data-toc><span class="h2-ic">${slot.iconSvg}</span><span>[[${slot.tag}.title]]</span></h2>\n[[${slot.tag}]]\n</section>\n[[/${slot.tag}]]`;
    // The pages the template gets later, before the appendix.
    return slot.annex ? [`[[${OTHER_PAGES_TAG}]]`, section] : [section];
  });
  const eyebrow = "[[report.label.eyebrow]]";
  const source = `<div id="source">
<header class="rpt-header">
  <div class="rpt-brand">${LINKR_LOGO_SVG}<span class="rpt-brand-name">Study Designer</span></div>
  <div style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.2">
    <span class="rpt-eyebrow">${eyebrow}</span>
    <span class="rpt-meta">[[acronym]][[#acronym]] · [[/acronym]]<span class="num">[[report.meta]]</span></span>
  </div>
</header>
<main class="rpt">
<div class="cover">
  <div class="cover-eyebrow">${eyebrow}[[#study_type]] · [[study_type]][[/study_type]]</div>
  [[#acronym]]<h1>[[acronym]]</h1>
  [[#title]]<p class="cover-sub">[[title]]</p>[[/title]][[/acronym]]
  [[^acronym]]<h1>[[title]]</h1>[[/acronym]]
  [[report.description]]
  [[report.badges]]
  [[report.cover_authors]]
  <div class="cover-rule"></div>
  <nav class="toc"><div class="toc-title">[[report.label.toc]]</div>[[report.toc]]</nav>
  <p class="cover-meta">[[report.meta]]</p>
</div>

[[report.identity]]

${sections.join("\n\n")}
</main>
<footer class="rpt-footer">[[acronym]][[#acronym]] · [[/acronym]][[report.label.generated_with]] Study Designer</footer>
</div>
`;
  return { source, style: `${REPORT_STYLE}\n${STARTER_STYLE}` };
}

/**
 * A whole Markdown export laid out as the app's Markdown: the title, the description, the facts,
 * a table of contents, then each section the template can hold, its heading written here and its
 * body the app's (`[[report.<id>]]`, left out with nothing to write).
 */
export function starterMarkdown(template: ProtocolTemplate, t: (key: string) => string, locale: string): string {
  const sections = reportSlots(template, t, locale)
    .filter((slot) => !slot.annex)
    .map((slot) => `[[#${slot.tag}]]\n## [[${slot.tag}.title]]\n\n[[${slot.tag}]]\n\n[[/${slot.tag}]]`)
    // The pages the template gets later, at the end.
    .concat(`[[${OTHER_PAGES_TAG}]]\n`);
  return `[[#acronym]]# [[acronym]] — [[title]][[/acronym]][[^acronym]]# [[title]][[/acronym]]

[[#report.description]]
[[report.description]]

[[/report.description]]
[[report.badges]]

---

## [[report.label.toc]]

[[report.toc]]

---

${sections.join("\n")}`;
}

/** What the report writes in its headings that a stylesheet writes here: the sections' numbers. */
const STARTER_STYLE = `/* Study Designer: the page holds its own A4 sheet, centred; the body takes the window's width. */
body { max-width:none; }
/* Study Designer: each section's number, which the app writes at the start of its title, on sheets too. */
.h2-n::before { content: attr(data-n) ". "; }
`;
