import type { StudyProtocol } from "./types";
import { buildTemplateData } from "./export-data";
import { personAffiliations, professionLabel } from "./person";
import { pageFields, protocolTemplate, protocolFieldValues } from "./protocol-template";
import { readFieldValue } from "./template-fields";
import { formatReferenceCitation } from "./reference-utils";
import { exportLabelTags, reportFragments, reportSlots, type ReportSlot } from "./report/render-html";
import { PAGINATE_SCRIPT, PRINT_SCRIPT, TOOLTIP_SCRIPT } from "./report/report-template";
import type { ReportLayout } from "./report/report-options";
import { markdownFragments } from "./export-markdown";
import { APP_VERSION } from "../version";
import { readmeText } from "./readme";
import { protocolView } from "./protocol-texts";
import { escapeHtml } from "./html-escape";
import { sanitizeCss, sanitizeHtml } from "./html-sanitize";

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
 * An HTML template may come from someone else (a file, a catalog, a git repository) and is
 * stored as written: the page is made safe when rendered. Its body, once filled, and its
 * stylesheet go through an allow-list sanitizer (`html-sanitize.ts`: no script, event attribute,
 * `javascript:` address, frame, form, or resource of another site); the page then carries a
 * Content-Security-Policy that runs only the app's own scripts and loads nothing but `data:`
 * images; printed, it is laid out in a sandboxed frame of no origin (`report/print.ts`).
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
  /** The template's own pages as the report titles them, for `report.other_pages`. */
  ownPages: ReportSlot[];
}

/**
 * The template's own pages an export does not place itself (no `report.page.<id>` of theirs in
 * it), each as a section of the report, its heading and its body: so that a page added to the
 * template after its exports were written is in them too.
 */
export const OTHER_PAGES_TAG = "report.other_pages";

/** The tags a text uses. */
const usedTags = (source: string): Set<string> => new Set([...source.matchAll(TAG)].map((m) => m[2]));

/**
 * Every value an HTML or Markdown export can use. The sections' titles and the report's words
 * (`report.<id>.title`, `report.label.*`) are written in the page's language. `layout`: the
 * report's options a paginated export was asked with (its landscape blocks).
 */
export function buildExportData(
  source: StudyProtocol,
  t: (key: string) => string,
  locale: string,
  layout?: ReportLayout,
  /** The attached images by file name, as `data:` addresses: embedded in the report's parts. */
  options: { images?: Record<string, string> } = {},
): ExportData {
  // Its free texts in that language (`protocol-texts.ts`).
  const protocol = protocolView(source, locale);
  const text = { ...buildTemplateData(protocol, t, locale), ...exportLabelTags(protocolTemplate(protocol), t, locale) };
  const markdown: Record<string, string> = {
    context: protocol.context.content ?? "",
    primary_objective: protocol.objectives.primaryObjective ?? "",
    primary_endpoint: protocol.objectives.primaryEndpoint ?? "",
    software: protocol.analysis.software ?? "",
    sample_size: protocol.sampleSize.content ?? "",
    missing_data: protocol.missingData.content ?? "",
    regulatory: protocol.regulatory.regulatoryProcedures ?? "",
    data_sources: protocol.dataSources.description ?? "",
    readme: readmeText(protocol.readme, locale),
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
  const html = reportFragments(protocol, t, { locale, generatedAt: new Date(), appVersion: APP_VERSION, layout, attachmentUrls: options.images });
  const reportMarkdown = markdownFragments(protocol, t, locale);
  const ownPages = reportSlots(template, t, locale).filter((s) => s.tag.startsWith("report.page."));
  return { text, markdown, lists, html, reportMarkdown, ownPages };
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
 * link to, its icon and its colour (`--sec`) taken along, as the report's cover lists them. The
 * heading carries its number (`data-n`, and an empty `span.h2-n` holding it at the start of its
 * title, which a stylesheet may write: `.h2-n::before`) and its id as its `data-toc`,
 * which the pagination script reads to write each one's page in the contents (`toc-pg`).
 */
export function withTableOfContents(html: string): string {
  const items: string[] = [];
  let n = 0;
  // An attribute's value, in double or single quotes, as written (its entities kept); and back in double quotes.
  const quoted = (v: string) => v.replace(/"/g, "&quot;");
  const attr = (attrs: string, name: string): string | undefined => {
    const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
    return m ? (m[1] ?? m[2]) : undefined;
  };
  const body = html.replace(/<section\b([^>]*)>(\s*)<h2\b([^>]*\bdata-toc\b[^>]*)>([\s\S]*?)<\/h2>/g, (_all, sectionAttrs: string, gap: string, h2Attrs: string, inner: string) => {
    const annex = /\bannex\b/.test(attr(sectionAttrs, "class") ?? "");
    const number = annex ? "A" : String(++n);
    const id = quoted(attr(h2Attrs, "id") || attr(h2Attrs, "data-toc") || `s${items.length + 1}`);
    const color = quoted(/--sec:\s*([^;]+)/.exec(attr(sectionAttrs, "style") ?? "")?.[1]?.trim() ?? "");
    const iconSvg = inner.match(/<span class="h2-ic">([\s\S]*?)<\/span>/)?.[1] ?? "";
    const title = inner.replace(/<span class="h2-ic">[\s\S]*?<\/span>/, "").replace(/<[^>]+>/g, "").trim();
    items.push(`<li><a href="#${id}"><span class="toc-ic"${color ? ` style="color:${color}"` : ""}>${iconSvg}</span><span class="toc-n">${number}</span><span class="toc-t">${title}</span><span class="toc-dots"></span><span class="toc-pg" data-for="${id}"></span></a></li>`);
    let attrs = h2Attrs.replace(/\bdata-toc(\s*=\s*(?:"[^"]*"|'[^']*'))?/, `data-toc="${id}"`);
    if (attr(attrs, "id") === undefined) attrs += ` id="${id}"`;
    if (annex || attr(attrs, "data-n") !== undefined) return `<section${sectionAttrs}>${gap}<h2${attrs}>${inner}</h2>`;
    attrs += ` data-n="${number}"`;
    // The number where a stylesheet may write it (`.h2-n::before`), at the start of the title's span.
    const mark = `<span class="h2-n" data-n="${number}"></span>`;
    const spans = [...inner.matchAll(/<span\b[^>]*>/g)].filter((m) => !/class="h2-ic"/.test(m[0]));
    const last = spans[spans.length - 1];
    const numbered = last ? inner.slice(0, last.index! + last[0].length) + mark + inner.slice(last.index! + last[0].length) : mark + inner;
    return `<section${sectionAttrs}>${gap}<h2${attrs}>${numbered}</h2>`;
  });
  // A long list set tighter, as the report sets it, so that the cover holds it.
  const long = items.length > 16 ? " toc-long toc-xlong" : items.length > 11 ? " toc-long" : "";
  const tightened = long ? body.replace(/<nav class="toc">([\s\S]*?@@SD-TOC@@)/g, `<nav class="toc${long}">$1`) : body;
  return tightened.replaceAll(TOC_MARK, items.length ? `<ol>${items.join("")}</ol>` : "");
}

/**
 * Fills a Markdown export: values as written, long texts in their own Markdown, the report's
 * parts as the app's Markdown writes them, `report.toc` the list of the `##` headings after it.
 */
export function renderMarkdownExport(source: string, data: ExportData): string {
  const root = { ...data.text, ...data.lists, ...data.reportMarkdown, [TOC_TAG]: "1" };
  const used = usedTags(source);
  const out = renderPlaceholders(source, root, (tag, value) => {
    if (tag === TOC_TAG) return TOC_MARK;
    if (tag === OTHER_PAGES_TAG)
      return data.ownPages
        .filter((p) => !used.has(p.tag) && data.reportMarkdown[p.tag])
        .map((p) => `## ${p.title}\n\n${data.reportMarkdown[p.tag].trim()}\n`)
        .join("\n");
    if (tag.startsWith("report.")) return data.reportMarkdown[tag] ?? data.text[tag] ?? "";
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

/** The SHA-256 of a script, as a Content-Security-Policy source (`'sha256-…'`). */
async function scriptHash(script: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script)));
  return `'sha256-${btoa(String.fromCharCode(...digest))}'`;
}

let hashes: Promise<Record<string, string>> | null = null;

/** The app's scripts an export may carry, each with its hash: the only ones its policy runs. */
function appScriptHashes(): Promise<Record<string, string>> {
  hashes ??= Promise.all([PAGINATE_SCRIPT, TOOLTIP_SCRIPT, PRINT_SCRIPT].map(scriptHash)).then(([paginate, tooltip, print]) => ({ paginate, tooltip, print }));
  return hashes;
}

export interface HtmlExportOptions {
  title: string;
  lang: string;
  renderMarkdown: (md: string) => string;
  paginate?: boolean;
  sectionBreak?: boolean;
  /** For the print frame (`report/print.ts`): the page tells it when it is laid out, and prints when asked. */
  print?: boolean;
}

/**
 * Fills an HTML export into a whole document: values escaped (line breaks kept), long texts
 * written in Markdown rendered (`renderMarkdown`), the filled body and the stylesheet sanitized,
 * A4 pages when printed. Its Content-Security-Policy runs the app's own scripts only (by hash)
 * and loads nothing but `data:` images and inline styles. Needs a DOM (the sanitizer's).
 */
export async function renderHtmlExport(body: string, style: string, data: ExportData, options: HtmlExportOptions): Promise<string> {
  const used = usedTags(body);
  // Filled first, then sanitized whole: what a value or a loop puts together is checked too, and
  // the template's markup is parsed once, as written (a loop's tags between table rows stay put).
  const filled = renderPlaceholders(body, rootScope(data), (tag, value) => {
    if (tag === TOC_TAG) return TOC_MARK;
    if (tag === OTHER_PAGES_TAG)
      return data.ownPages
        .filter((p) => !used.has(p.tag) && data.html[p.tag])
        .map((p) => `<section style="--sec:${escapeHtml(p.color)}"><h2 data-toc><span class="h2-ic">${p.iconSvg}</span><span>${escapeHtml(p.title)}</span></h2>\n${data.html[p.tag]}\n</section>`)
        .join("\n");
    // The report's parts are HTML already, written and escaped by the report.
    if (data.html[tag] !== undefined) return data.html[tag];
    if (typeof value !== "string") return "";
    const md = data.markdown[tag];
    if (md !== undefined) return md.trim() ? options.renderMarkdown(md) : "";
    return escapeHtml(value).replace(/\n/g, "<br>");
  });
  const h = await appScriptHashes();
  const scripts = [options.paginate ? h.paginate : "", options.paginate ? h.tooltip : "", options.print ? h.print : ""].filter(Boolean);
  const csp = `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src ${scripts.length ? scripts.join(" ") : "'none'"}; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="${escapeHtml(options.lang)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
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
${paginatedBody(withTableOfContents(sanitizeHtml(filled)), options)}
</html>`;
}

/**
 * The page's body. Paginated (`ExportTemplate.paginate`): laid out on A4 sheets by the app's own
 * script, the report's, which reads the export's `#source` (its `.rpt-header` on each sheet, its
 * `main`, its `.rpt-footer` as each sheet's foot) and writes `#book`; with the anchor timeline's
 * tooltips. The export's own scripts are gone (sanitized): only the app's run. Else ready as it is.
 */
function paginatedBody(content: string, options: { paginate?: boolean; sectionBreak?: boolean; print?: boolean }): string {
  const print = options.print ? `\n<script>${PRINT_SCRIPT}</script>` : "";
  if (!options.paginate) return `<body data-ready="1">\n${content}${print}\n</body>`;
  return `<body${options.sectionBreak ? ' data-section-break="1"' : ""}>
<div id="book"></div>
${content}
<script>${PAGINATE_SCRIPT}</script>
<script>${TOOLTIP_SCRIPT}</script>${print}
</body>`;
}
