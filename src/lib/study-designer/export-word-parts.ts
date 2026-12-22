import { AlignmentType, BorderStyle, HeadingLevel, PageBreak, Paragraph, ShadingType, Table, TableCell, TableOfContents, TableRow, TextRun, WidthType } from "docx";
import type { CriteriaGroupNode, GeneralInfo } from "./types";
import type { PageOutput } from "./fields-output";
import { markdownBlocks, markdownRuns, plainInline, type InlineRun } from "./markdown-blocks";
import { criteriaLines } from "./report/describe-criteria";
import { statusLabel } from "./protocol-statuses";

/**
 * The Word document's building blocks (`export-word.ts`): its styles, headings, paragraphs and
 * tables, a rich text's Markdown as Word paragraphs, the criteria and the title page.
 */

export type WordChild = Paragraph | Table | TableOfContents;
type T = (key: string) => string;

export const FONT = "Calibri";
/** In half-points: 11 pt. */
export const FONT_SIZE = 22;
export const HEADING_COLOR = "2563EB";
const TABLE_HEADER_BG = "EDE9FE";
const TABLE_BORDER = { style: BorderStyle.SINGLE, size: 1, color: "D4D4D8" };
const TABLE_BORDERS = { top: TABLE_BORDER, bottom: TABLE_BORDER, left: TABLE_BORDER, right: TABLE_BORDER };
/** One level of a list, in twentieths of a point. */
const INDENT = 720;

export function heading1(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 32, bold: true, color: HEADING_COLOR })],
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 120 },
  });
}

export function heading2(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 26, bold: true, color: "1E1B4B" })],
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
  });
}

export function heading3(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 24, bold: true, color: "374151" })],
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 200, after: 60 },
  });
}

export function textParagraph(text: string, opts?: { bold?: boolean; italic?: boolean; indent?: number }): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: FONT_SIZE, bold: opts?.bold, italics: opts?.italic })],
    indent: opts?.indent ? { left: opts.indent } : undefined,
    spacing: { after: 80 },
  });
}

export function bulletItem(text: string, level = 0): Paragraph {
  return new Paragraph({ children: inlineRuns(text), bullet: { level }, spacing: { after: 40 } });
}

export function fieldValueParagraph(label: string, value: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text: `${label}: `, font: FONT, size: FONT_SIZE, bold: true }), new TextRun({ text: value, font: FONT, size: FONT_SIZE })],
    spacing: { after: 60 },
  });
}

export function emptyParagraph(): Paragraph {
  return new Paragraph({ text: "", spacing: { after: 80 } });
}

const toRun = (r: InlineRun, opts: { size?: number; bold?: boolean } = {}) =>
  new TextRun({ text: r.text, font: r.code ? "Consolas" : FONT, size: opts.size ?? FONT_SIZE, bold: r.bold || opts.bold, italics: r.italic, strike: r.strike });

/** A line's inline Markdown as Word runs: bold, italic, struck through, code; a link as its text. */
export function inlineRuns(text: string, opts: { size?: number; bold?: boolean } = {}): TextRun[] {
  const runs = markdownRuns(text).map((r) => toRun(r, opts));
  return runs.length ? runs : [new TextRun({ text, font: FONT, size: opts.size ?? FONT_SIZE })];
}

export function headerCell(text: string, width?: number): TableCell {
  return new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, font: FONT, size: 20, bold: true, color: "1E1B4B" })], spacing: { before: 40, after: 40 } })],
    shading: { type: ShadingType.SOLID, color: TABLE_HEADER_BG },
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    borders: TABLE_BORDERS,
  });
}

export function dataCell(text: string, width?: number, style: { bold?: boolean; right?: boolean; markdown?: boolean } = {}): TableCell {
  return new TableCell({
    children: [
      new Paragraph({
        children: style.markdown ? inlineRuns(text, { size: 20, bold: style.bold }) : [new TextRun({ text, font: FONT, size: 20, bold: style.bold })],
        alignment: style.right ? AlignmentType.RIGHT : undefined,
        spacing: { before: 30, after: 30 },
      }),
    ],
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    borders: TABLE_BORDERS,
  });
}

/** A table across the page: its header row shaded, then its rows. */
export function wordTable(head: string[], rows: TableCell[][]): Table {
  return new Table({ rows: [new TableRow({ children: head.map((h) => headerCell(h)) }), ...rows.map((r) => new TableRow({ children: r }))], width: { size: 100, type: WidthType.PERCENTAGE } });
}

/**
 * A rich text's Markdown as Word paragraphs: headings (`#` as a sub-heading of its section), lists
 * (a numbered one keeps its numbers as text, so a section's body fits any Word file it is put
 * in), checklists, quotes, code, tables and rules; inline marks as runs.
 */
export function addTextContent(content: string, children: WordChild[]): void {
  for (const b of markdownBlocks(content)) {
    switch (b.kind) {
      case "blank":
      case "rule":
        children.push(emptyParagraph());
        break;
      case "heading":
        children.push(b.level === 1 ? heading2(plainInline(b.text)) : heading3(plainInline(b.text)));
        break;
      case "bullet": {
        const box = b.checked === undefined ? [] : [new TextRun({ text: b.checked ? "☒ " : "☐ ", font: FONT, size: FONT_SIZE })];
        children.push(new Paragraph({ children: [...box, ...inlineRuns(b.text)], bullet: { level: Math.min(b.depth, 3) }, spacing: { after: 40 } }));
        break;
      }
      case "numbered":
        children.push(new Paragraph({ children: [new TextRun({ text: `${b.number}. `, font: FONT, size: FONT_SIZE }), ...inlineRuns(b.text)], indent: { left: INDENT * (b.depth + 1), hanging: 360 }, spacing: { after: 40 } }));
        break;
      case "quote":
        children.push(new Paragraph({ children: markdownRuns(b.text).map((r) => toRun({ ...r, italic: true })), indent: { left: INDENT }, spacing: { after: 80 } }));
        break;
      case "code":
        b.lines.forEach((line) => children.push(new Paragraph({ children: [new TextRun({ text: line, font: "Consolas", size: 20 })], spacing: { after: 0 } })));
        children.push(emptyParagraph());
        break;
      case "table":
        children.push(wordTable(b.head.map(plainInline), b.rows.map((r) => b.head.map((_, j) => dataCell(r[j] ?? "", undefined, { markdown: true })))));
        children.push(emptyParagraph());
        break;
      default:
        children.push(new Paragraph({ children: inlineRuns(b.text), spacing: { after: 80 } }));
    }
  }
}

/** A template page's written fields, under its heading: a tab's name as a heading, each field under its label. */
export function writeFieldsPage(out: PageOutput, children: WordChild[]): void {
  for (const part of out.parts) {
    if (part.title) children.push(heading2(part.title));
    for (const f of part.fields) {
      if (f.kind === "text" && !f.text.includes("\n")) {
        children.push(fieldValueParagraph(f.label, f.text));
        continue;
      }
      children.push(heading3(f.label));
      if (f.kind === "markdown") addTextContent(f.text, children);
      else if (f.kind === "list") f.items.forEach((x) => children.push(bulletItem(x)));
      else if (f.kind === "table") {
        children.push(wordTable(f.headers, f.rows.map((r, i) => r.map((c, j) => dataCell(c, undefined, { bold: f.strong?.includes(i), right: f.numeric?.includes(j) })))));
        children.push(emptyParagraph());
      } else f.text.split("\n").forEach((line) => children.push(textParagraph(line)));
    }
  }
}

/** The criteria as the report words them (`criteriaLines`): the whole tree's sentence, then each group and criterion one level deeper. */
export function writeCriteria(root: CriteriaGroupNode, children: WordChild[], t: T): void {
  for (const line of criteriaLines([root], t)) {
    const run = new TextRun({ text: line.group ? `${line.text}${t("sd.report.colon").trimEnd()}` : line.text, font: FONT, size: FONT_SIZE, bold: line.group, strike: !line.enabled });
    children.push(new Paragraph({ children: [run], bullet: line.depth > 0 ? { level: Math.min(line.depth - 1, 3) } : undefined, spacing: { after: 40 } }));
  }
}

/** The title page: the acronym and title, the study type, version and status, the authors; then the contents on a page of their own. */
export function writeTitlePage(gi: GeneralInfo, heading: string, children: WordChild[], t: T): void {
  children.push(
    new Paragraph({
      children: [new TextRun({ text: heading || t("sd.export.untitled"), font: FONT, size: 52, bold: true, color: HEADING_COLOR })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 2400, after: 200 },
    }),
  );
  const facts: [string, string][] = [];
  if (gi.studyType) facts.push([t("sd.general.studyType"), gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`)]);
  if (gi.version) facts.push([t("sd.general.version"), gi.version]);
  if (gi.status) facts.push([t("sd.general.status"), statusLabel(gi.status, t)]);
  for (const [label, value] of facts) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: `${label}: `, font: FONT, size: FONT_SIZE, bold: true, color: "6B7280" }), new TextRun({ text: value, font: FONT, size: FONT_SIZE, color: "374151" })],
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
      }),
    );
  }
  children.push(emptyParagraph());
  if (gi.authors.length > 0) {
    const names = gi.authors.map((a) => `${a.firstName} ${a.lastName}`.trim()).join(", ");
    children.push(new Paragraph({ children: [new TextRun({ text: names, font: FONT, size: FONT_SIZE, italics: true, color: "6B7280" })], alignment: AlignmentType.CENTER, spacing: { after: 200 } }));
  }
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new TableOfContents(t("sd.export.toc"), { hyperlink: true, headingStyleRange: "1-2", beginDirty: false }));
  children.push(new Paragraph({ children: [new PageBreak()] }));
}
