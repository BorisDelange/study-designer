import { itemTags, LOOP_TAGS, MARKDOWN_TAGS } from "./export-tags";
import { localizedText, pageFields, type ProtocolTemplate } from "./protocol-template";
import { TEMPLATE_PLACEHOLDERS } from "./template-placeholders";

/**
 * The exports a template starts with, one per format (HTML, PDF, Word, Markdown), written from
 * what the template holds: a title block, then page after page a heading and each item's tags
 * (an app item's, a field's chosen one), to adapt afterwards. Pure; the Word document is laid out
 * by `template-starter.ts` from `exportOutline`.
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

/** A whole HTML export: its body and its stylesheet. */
export function starterHtml(template: ProtocolTemplate, t: (key: string) => string, locale: string): { source: string; style: string } {
  const body: string[] = [`<header>\n  <p class="eyebrow">[[acronym]][[#version]] · v[[version]][[/version]]</p>\n  <h1>[[title]]</h1>\n</header>`];
  for (const page of exportOutline(template, t, locale, true)) {
    const lines = [`<h2>${esc(page.title)}</h2>`];
    for (const item of page.items) {
      const label = esc(item.label);
      if (item.kind === "fact") lines.push(`[[#${item.tag}]]<p class="fact"><span class="muted">${label}</span> [[${item.tag}]]</p>[[/${item.tag}]]`);
      else if (item.kind === "loop") lines.push(`[[#${item.tag}]]\n<h3>${label}</h3>\n${HTML_LOOPS[item.tag]}\n[[/${item.tag}]]`);
      else if (item.kind === "markdown") lines.push(`[[#${item.tag}]]\n<h3>${label}</h3>\n[[${item.tag}]]\n[[/${item.tag}]]`);
      else lines.push(`[[#${item.tag}]]\n<h3>${label}</h3>\n<p>[[${item.tag}]]</p>\n[[/${item.tag}]]`);
    }
    body.push(`<section>\n${lines.join("\n\n")}\n</section>`);
  }
  return { source: `${body.join("\n\n")}\n`, style: STARTER_STYLE };
}

const MARKDOWN_LOOPS: Record<string, string> = {
  authors_list: `[[#authors_list]]\n- **[[name]]**[[#role]], [[role]][[/role]][[#affiliations]] — [[affiliations]][[/affiliations]]\n[[/authors_list]]`,
  references_list: `[[#references_list]]\n[[number]]. [[citation]]\n[[/references_list]]`,
  secondary_objectives_list: `[[#secondary_objectives_list]]\n- [[text]]\n[[/secondary_objectives_list]]`,
};

/** A whole Markdown export. */
export function starterMarkdown(template: ProtocolTemplate, t: (key: string) => string, locale: string): string {
  const parts: string[] = [`# [[title]]`, `[[#acronym]]**[[acronym]]**[[#version]] · v[[version]][[/version]][[/acronym]]`];
  for (const page of exportOutline(template, t, locale, true)) {
    parts.push(`## ${page.title}`);
    for (const item of page.items) {
      if (item.kind === "fact") parts.push(`[[#${item.tag}]]**${item.label}** : [[${item.tag}]][[/${item.tag}]]`);
      else if (item.kind === "loop") parts.push(`[[#${item.tag}]]\n### ${item.label}\n\n${MARKDOWN_LOOPS[item.tag]}\n[[/${item.tag}]]`);
      else parts.push(`[[#${item.tag}]]\n### ${item.label}\n\n[[${item.tag}]]\n[[/${item.tag}]]`);
    }
  }
  return `${parts.join("\n\n")}\n`;
}

const STARTER_STYLE = `h1 { font-size: 22pt; margin: 0 0 8pt; }
h2 { font-size: 15pt; margin: 22pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #e2e8f0; color: #4338ca; }
h3 { font-size: 11.5pt; margin: 12pt 0 4pt; }
.eyebrow { text-transform: uppercase; letter-spacing: .08em; font-size: 9pt; color: #64748b; }
.muted { color: #64748b; }
.fact { margin: 2pt 0; }
.authors { padding-left: 1.2em; }
section { break-inside: auto; }
`;
