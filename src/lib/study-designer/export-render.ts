import type { StudyProtocol } from "./types";
import { buildTemplateData } from "./export-data";
import { personAffiliations, professionLabel } from "./person";
import { pageFields, protocolTemplate, protocolFieldValues } from "./protocol-template";
import { readFieldValue } from "./template-fields";
import { formatReferenceCitation } from "./reference-utils";
import { reportFragments } from "./report/render-html";
import { markdownFragments } from "./export-markdown";
import { APP_VERSION } from "../version";

/**
 * The HTML and Markdown exports of a template (docs/planning/protocol-templates-plan.md,
 * *Export templates*): a text with the Word templates' placeholders, filled.
 *
 * - `[[tag]]` writes a value: in HTML escaped (a long text written in Markdown comes out as
 *   HTML), in Markdown as written.
 * - `[[#tag]]…[[/tag]]` shows what is inside when the value is written; over a list
 *   (`authors_list`, `references_list`), once per item, whose own tags are then in scope.
 * - `[[^tag]]…[[/tag]]` shows what is inside when the value is empty.
 *
 * An HTML template may come from someone else (a catalog): it is sanitized when rendered,
 * as it would be on import. No script, no event attribute, no `javascript:` address, no
 * resource fetched from another site (`src`, CSS `url()`, `@import`), no frame or form.
 */

type Scope = Record<string, unknown>;

/** The placeholders' values: plain text, the Markdown sources, and the lists to loop over. */
export interface ExportData {
  text: Record<string, string>;
  /** The tags whose value is written in Markdown, with their Markdown. */
  markdown: Record<string, string>;
  lists: Record<string, Scope[]>;
  /**
   * The report's parts, written as HTML by the report itself (`reportFragments`): a section's
   * body (`report.criteria`…), the study at a glance, the cover's lines. An HTML export writes
   * them as they are; `report.toc` is the export's own table of contents.
   */
  html: Record<string, string>;
  /** The same parts as the app's Markdown writes them (`markdownFragments`), a Markdown export's. */
  reportMarkdown: Record<string, string>;
}

/** Every value an HTML or Markdown export can use. */
export function buildExportData(protocol: StudyProtocol, t: (key: string) => string, locale: string): ExportData {
  const text = buildTemplateData(protocol, t, locale);
  const markdown: Record<string, string> = {
    context: protocol.context.content ?? "",
    primary_objective: protocol.objectives.primaryObjective ?? "",
    primary_endpoint: protocol.objectives.primaryEndpoint ?? "",
    software: protocol.analysis.software ?? "",
    sample_size: protocol.sampleSize.content ?? "",
    missing_data: protocol.missingData.content ?? "",
    regulatory: protocol.regulatory.regulatoryProcedures ?? "",
    data_sources: protocol.dataSources.description ?? "",
    readme: protocol.readme ?? "",
  };
  const template = protocolTemplate(protocol);
  const values = protocolFieldValues(template, protocol);
  for (const page of template.sections) {
    for (const field of pageFields(page)) {
      if (field.type !== "markdown") continue;
      const value = readFieldValue(field, values[field.id]);
      if (typeof value === "string") {
        markdown[`fields.${field.id}`] = value;
        if (field.tag && !field.target) markdown[field.tag] = value;
      }
    }
  }
  const lists: Record<string, Scope[]> = {
    authors_list: protocol.generalInfo.authors.map((a) => ({
      name: [a.title, a.firstName, a.lastName].map((s) => s?.trim()).filter(Boolean).join(" "),
      role: a.role ?? "",
      profession: professionLabel(a, t, locale),
      affiliations: personAffiliations(a, locale).join("; "),
      email: a.email ?? "",
      orcid: a.orcid ?? "",
    })),
    references_list: [...protocol.references].sort((a, b) => a.order - b.order).map((r, i) => ({ number: String(i + 1), citation: formatReferenceCitation(r, protocol.citationStyle) })),
    secondary_objectives_list: protocol.objectives.secondaryObjectives.filter((s) => s.trim()).map((s) => ({ text: s })),
  };
  const html = reportFragments(protocol, t, { locale, generatedAt: new Date(), appVersion: APP_VERSION });
  const reportMarkdown = markdownFragments(protocol, t, locale);
  return { text, markdown, lists, html, reportMarkdown };
}

const TAG = /\[\[\s*([#^/]?)\s*([A-Za-z0-9_.-]+)\s*\]\]/g;

interface Token {
  kind: "text" | "value" | "open" | "inverted" | "close";
  value: string;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of source.matchAll(TAG)) {
    if (m.index! > last) tokens.push({ kind: "text", value: source.slice(last, m.index) });
    tokens.push({ kind: m[1] === "#" ? "open" : m[1] === "^" ? "inverted" : m[1] === "/" ? "close" : "value", value: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < source.length) tokens.push({ kind: "text", value: source.slice(last) });
  return tokens;
}

/**
 * Fills a template. `write` turns a value into the output's text (escaped for HTML, a Markdown
 * text rendered); `scopes` are searched innermost first. An unclosed section runs to the end;
 * a stray closing tag is dropped.
 */
export function renderPlaceholders(source: string, root: Scope, write: (tag: string, value: unknown) => string): string {
  const tokens = tokenize(source);
  const lookup = (scopes: Scope[], tag: string): unknown => {
    for (let i = scopes.length - 1; i >= 0; i--) if (Object.prototype.hasOwnProperty.call(scopes[i], tag)) return scopes[i][tag];
    return undefined;
  };
  const truthy = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : !!v);

  // The index of the token closing the section opened at `start`.
  const closing = (start: number): number => {
    let depth = 0;
    for (let i = start + 1; i < tokens.length; i++) {
      const tk = tokens[i];
      if ((tk.kind === "open" || tk.kind === "inverted") && tk.value === tokens[start].value) depth++;
      if (tk.kind === "close" && tk.value === tokens[start].value) {
        if (depth === 0) return i;
        depth--;
      }
    }
    return tokens.length;
  };

  const run = (from: number, to: number, scopes: Scope[]): string => {
    let out = "";
    for (let i = from; i < to; i++) {
      const tk = tokens[i];
      if (tk.kind === "text") out += tk.value;
      else if (tk.kind === "value") out += write(tk.value, lookup(scopes, tk.value));
      else if (tk.kind === "open" || tk.kind === "inverted") {
        const end = closing(i);
        const value = lookup(scopes, tk.value);
        if (tk.kind === "inverted") {
          if (!truthy(value)) out += run(i + 1, end, scopes);
        } else if (Array.isArray(value)) {
          for (const item of value) out += run(i + 1, end, [...scopes, item && typeof item === "object" ? (item as Scope) : { ".": item }]);
        } else if (truthy(value)) out += run(i + 1, end, scopes);
        i = end;
      }
    }
    return out;
  };
  return run(0, tokens.length, [root]);
}

function rootScope(data: ExportData): Scope {
  return { ...data.text, ...data.lists, ...data.html, [TOC_TAG]: "1" };
}

/** The placeholder of an HTML export's table of contents: its sections' headings marked `data-toc`. */
export const TOC_TAG = "report.toc";
const TOC_MARK = "@@SD-TOC@@";

/**
 * The table of contents of a filled HTML export: each `<section>` whose heading is marked
 * `data-toc`, in order, numbered (the appendix, `class="annex"`, as A), its heading given an id to
 * link to, its icon and its colour (`--sec`) taken along, as the report's cover lists them.
 */
export function withTableOfContents(html: string): string {
  if (!html.includes(TOC_MARK)) return html;
  const items: string[] = [];
  let n = 0;
  const body = html.replace(/<section\b([^>]*)>(\s*)<h2\b([^>]*\bdata-toc\b[^>]*)>([\s\S]*?)<\/h2>/g, (_all, sectionAttrs: string, gap: string, h2Attrs: string, inner: string) => {
    const annex = /class\s*=\s*"[^"]*\bannex\b/.test(sectionAttrs);
    const number = annex ? "A" : String(++n);
    const id = h2Attrs.match(/\bid\s*=\s*"([^"]+)"/)?.[1] ?? `s${items.length + 1}`;
    const color = sectionAttrs.match(/--sec:\s*([^;"]+)/)?.[1]?.trim() ?? "";
    const iconSvg = inner.match(/<span class="h2-ic">([\s\S]*?)<\/span>/)?.[1] ?? "";
    const title = inner.replace(/<span class="h2-ic">[\s\S]*?<\/span>/, "").replace(/<[^>]+>/g, "").trim();
    items.push(`<li><a href="#${id}"><span class="toc-ic"${color ? ` style="color:${color}"` : ""}>${iconSvg}</span><span class="toc-n">${number}</span><span class="toc-t">${title}</span></a></li>`);
    const attrs = /\bid\s*=/.test(h2Attrs) ? h2Attrs : `${h2Attrs} id="${id}"`;
    return `<section${sectionAttrs}>${gap}<h2${attrs}>${inner}</h2>`;
  });
  return body.replaceAll(TOC_MARK, items.length ? `<ol>${items.join("")}</ol>` : "");
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/**
 * Fills a Markdown export: values as written, long texts in their own Markdown, the report's
 * parts as the app's Markdown writes them, `report.toc` the list of the `##` headings after it.
 */
export function renderMarkdownExport(source: string, data: ExportData): string {
  const root = { ...data.text, ...data.lists, ...data.reportMarkdown, [TOC_TAG]: "1" };
  const out = renderPlaceholders(source, root, (tag, value) => {
    if (tag === TOC_TAG) return TOC_MARK;
    if (tag.startsWith("report.")) return data.reportMarkdown[tag] ?? "";
    return typeof value === "string" ? (data.markdown[tag] ?? value) : "";
  });
  return withMarkdownToc(out);
}

/** The list of a Markdown text's `##` headings after its table of contents' mark, in its place. */
function withMarkdownToc(md: string): string {
  const at = md.indexOf(TOC_MARK);
  if (at < 0) return md;
  let fenced = false;
  const titles: string[] = [];
  for (const line of md.slice(at + TOC_MARK.length).split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const m = !fenced && /^## +(.+?)\s*#*\s*$/.exec(line);
    if (m) titles.push(m[1]);
  }
  const anchor = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
  return md.split(TOC_MARK).join(titles.map((title) => `- [${title}](#${anchor(title)})`).join("\n"));
}

// ── HTML ──

const DROPPED_ELEMENTS = ["script", "iframe", "frame", "frameset", "object", "embed", "applet", "form", "base", "link", "meta", "noscript", "template", "style"];
const REMOTE = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const SAFE_LINK = /^\s*(?:https?:|mailto:|#)/i;

/** CSS made safe: no `@import`, no `url()` but to data and the page itself, no `expression()`. */
export function sanitizeCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "(")
    .replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (whole, _q, url: string) => (/^\s*data:image\//i.test(url) || !REMOTE.test(url) ? whole : "none"))
    .replace(/<\/?style/gi, "");
}

/**
 * HTML made safe to open in the app's origin: the elements that run or fetch dropped with
 * their content, event attributes removed, `javascript:` and remote resource addresses
 * neutralized (a link to a web page stays: it loads nothing until clicked), inline styles
 * sanitized.
 */
export function sanitizeHtml(html: string): string {
  let out = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const el of DROPPED_ELEMENTS) {
    out = out.replace(new RegExp(`<${el}\\b[\\s\\S]*?<\\/${el}\\s*>`, "gi"), "").replace(new RegExp(`<\\/?${el}\\b[^>]*>`, "gi"), "");
  }
  return out.replace(/<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g, (_whole, tag: string, attrs: string, selfClose: string) => {
    const kept: string[] = [];
    for (const m of attrs.matchAll(/([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
      const name = m[1].toLowerCase();
      let value = m[2] ?? "";
      const bare = value.replace(/^["']|["']$/g, "");
      if (name.startsWith("on") || name === "srcdoc" || name === "formaction") continue;
      if (["src", "srcset", "poster", "background", "data", "xlink:href", "action"].includes(name) && (REMOTE.test(bare) && !/^\s*data:image\//i.test(bare))) continue;
      if (name === "href" && REMOTE.test(bare) && !SAFE_LINK.test(bare)) continue;
      if (name === "style") value = `"${sanitizeCss(bare).replace(/"/g, "&quot;")}"`;
      kept.push(m[2] !== undefined ? `${m[1]}=${value}` : m[1]);
    }
    return `<${tag}${kept.length ? " " + kept.join(" ") : ""}${selfClose ? " /" : ""}>`;
  });
}

/**
 * Fills an HTML export into a whole document: values escaped (line breaks kept), long texts
 * written in Markdown rendered (`renderMarkdown`), the template's body and stylesheet
 * sanitized, A4 pages when printed.
 */
export function renderHtmlExport(
  body: string,
  style: string,
  data: ExportData,
  options: { title: string; lang: string; renderMarkdown: (md: string) => string },
): string {
  const filled = renderPlaceholders(sanitizeHtml(body), rootScope(data), (tag, value) => {
    if (tag === TOC_TAG) return TOC_MARK;
    // The report's parts are HTML already, written and escaped by the report.
    if (data.html[tag] !== undefined) return data.html[tag];
    if (typeof value !== "string") return "";
    const md = data.markdown[tag];
    if (md !== undefined) return md.trim() ? options.renderMarkdown(md) : "";
    return escapeHtml(value).replace(/\n/g, "<br>");
  });
  return `<!DOCTYPE html>
<html lang="${escapeHtml(options.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(options.title)}</title>
<style>
@page { size: A4; margin: 18mm 16mm; }
body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 11pt; line-height: 1.5; color: #1e293b; max-width: 180mm; margin: 0 auto; padding: 12mm 0; }
img { max-width: 100%; }
table { border-collapse: collapse; }
@media print { body { padding: 0; } }
${sanitizeCss(style)}
</style>
</head>
<body data-ready="1">
${withTableOfContents(sanitizeHtml(filled))}
</body>
</html>`;
}
