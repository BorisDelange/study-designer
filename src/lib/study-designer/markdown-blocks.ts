/**
 * A rich-text field's Markdown, as the editor writes it (`markdown-format.ts`, GFM), read into
 * plain blocks and runs for the outputs that are not HTML: the Word document (`export-word-parts.ts`)
 * and the templates' plain-text tags (`stripMarkdown`). Light: what the toolbar writes, not every
 * corner of CommonMark. Nothing is lost: what it does not read stays as text.
 */

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
}

export type MarkdownBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "bullet"; text: string; depth: number; checked?: boolean }
  | { kind: "numbered"; number: string; text: string; depth: number }
  | { kind: "quote"; text: string }
  | { kind: "code"; lines: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "rule" }
  | { kind: "blank" };

// One inline token: an image, a link, ***x***, **x** / __x__, *x* / _x_ (not inside a word), ~~x~~, `x`.
const INLINE = /!\[([^\]]*)\]\(([^)\s]*)[^)]*\)|\[([^\]]+)\]\(([^)\s]*)[^)]*\)|\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|(?<![\p{L}\p{N}_])__(.+?)__(?![\p{L}\p{N}_])|\*(?!\s)(.+?)\*|(?<![\p{L}\p{N}_])_(?!\s)(.+?)_(?![\p{L}\p{N}_])|~~(.+?)~~|`([^`]+)`/gu;

/**
 * A line's inline Markdown as runs. An image is its description in brackets (`[alt]`), a link
 * its text, with its address after it when it goes to the web.
 */
export function markdownRuns(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index) });
    const [, alt, , linkText, href, boldItalic, bold, bold2, italic, italic2, strike, code] = m;
    if (alt !== undefined) runs.push({ text: alt ? `[${alt}]` : "" });
    else if (linkText !== undefined) runs.push({ text: /^https?:\/\//i.test(href) && href !== linkText ? `${linkText} (${href})` : linkText });
    else if (boldItalic !== undefined) runs.push({ text: boldItalic, bold: true, italic: true });
    else if (bold !== undefined || bold2 !== undefined) runs.push({ text: bold ?? bold2, bold: true });
    else if (italic !== undefined || italic2 !== undefined) runs.push({ text: italic ?? italic2, italic: true });
    else if (strike !== undefined) runs.push({ text: strike, strike: true });
    else if (code !== undefined) runs.push({ text: code, code: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs.filter((r) => r.text !== "");
}

/** A line's inline Markdown as plain text. */
export const plainInline = (text: string): string => markdownRuns(text).map((r) => r.text).join("");

const tableCells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
const isTableRule = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** A text's blocks, one per line but for code (fenced) and tables, kept whole. */
export function markdownBlocks(md: string): MarkdownBlock[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const indent = (line.match(/^ */)?.[0].length ?? 0) >> 1;
    let m: RegExpMatchArray | null;
    if (!trimmed) blocks.push({ kind: "blank" });
    else if (/^(```|~~~)/.test(trimmed)) {
      const fence = trimmed.slice(0, 3);
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence); i++) code.push(lines[i]);
      blocks.push({ kind: "code", lines: code });
    } else if (trimmed.startsWith("|") && i + 1 < lines.length && isTableRule(lines[i + 1])) {
      const head = tableCells(trimmed);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(tableCells(lines[i]));
      i--;
      blocks.push({ kind: "table", head, rows });
    } else if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed))) blocks.push({ kind: "heading", level: m[1].length, text: m[2] });
    else if (/^(\*\s*\*\s*\*|-\s*-\s*-|_\s*_\s*_)[\s*_-]*$/.test(trimmed)) blocks.push({ kind: "rule" });
    else if ((m = /^[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(trimmed))) blocks.push({ kind: "bullet", text: m[2], depth: indent, checked: m[1] !== " " });
    else if ((m = /^[-*+]\s+(.*)$/.exec(trimmed))) blocks.push({ kind: "bullet", text: m[1], depth: indent });
    else if ((m = /^(\d{1,9})[.)]\s+(.*)$/.exec(trimmed))) blocks.push({ kind: "numbered", number: m[1], text: m[2], depth: indent });
    else if ((m = /^>\s?(.*)$/.exec(trimmed))) blocks.push({ kind: "quote", text: m[1] });
    else blocks.push({ kind: "paragraph", text: trimmed });
  }
  return blocks;
}

/**
 * A text written in Markdown as plain text: the syntax removed, its words kept. A list keeps its
 * marks (`- `, `1. `), a table its cells separated by ` | `, an image its description.
 */
export function stripMarkdown(md: string): string {
  return markdownBlocks(md)
    .flatMap((b): string[] => {
      const pad = (depth: number) => "  ".repeat(depth);
      switch (b.kind) {
        case "blank":
          return [""];
        case "rule":
          return [];
        case "code":
          return b.lines;
        case "table":
          return [b.head, ...b.rows].map((r) => r.map(plainInline).join(" | "));
        case "bullet":
          return [`${pad(b.depth)}- ${b.checked === undefined ? "" : b.checked ? "[x] " : "[ ] "}${plainInline(b.text)}`];
        case "numbered":
          return [`${pad(b.depth)}${b.number}. ${plainInline(b.text)}`];
        default:
          return [plainInline(b.text)];
      }
    })
    .join("\n")
    .trim();
}
