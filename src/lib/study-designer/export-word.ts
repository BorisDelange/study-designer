import { formatReferenceCitation } from "./reference-utils";
import { documentLabels, documentProtocol } from "./document-view";
import { personAffiliation, professionLabel } from "./person";
import type { StudyProtocol, CriteriaGroupNode, CriterionNode, CriteriaTreeNode, ReferenceItem } from "./types";
import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  Table, TableRow, TableCell, WidthType, BorderStyle, TableOfContents,
  ShadingType, PageBreak,
} from "docx";
import { localizedLabel } from "./localized-labels";
import { fieldsPagesPlacement, localizedText, protocolTemplate, type ProtocolTemplate } from "./protocol-template";
import { fieldsPageOutput, type PageOutput } from "./fields-output";

/** The built-in sections the Word document writes, in its order: the template's own pages go among them. */
const WORD_SECTIONS = ["general-info", "context", "objectives", "data-sources", "concept-sets", "criteria", "sample-size", "variables", "missing-data", "analysis", "timeline", "regulatory", "references"];

// ── Styling constants ──

const FONT = "Calibri";
const FONT_SIZE = 22; // half-points → 11pt
const HEADING_COLOR = "2563EB"; // blue-600
const TABLE_HEADER_BG = "EDE9FE"; // violet-100
const TABLE_BORDER = { style: BorderStyle.SINGLE, size: 1, color: "D4D4D8" };
const TABLE_BORDERS = { top: TABLE_BORDER, bottom: TABLE_BORDER, left: TABLE_BORDER, right: TABLE_BORDER };

function toSqlId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}


// ── Helpers ──

function heading1(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 32, bold: true, color: HEADING_COLOR })],
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 120 },
  });
}

function heading2(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 26, bold: true, color: "1E1B4B" })],
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
  });
}

function heading3(text: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 24, bold: true, color: "374151" })],
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 200, after: 60 },
  });
}

function textParagraph(text: string, opts?: { bold?: boolean; italic?: boolean; indent?: number }): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: FONT_SIZE, bold: opts?.bold, italics: opts?.italic })],
    indent: opts?.indent ? { left: opts.indent } : undefined,
    spacing: { after: 80 },
  });
}

function bulletItem(text: string, level = 0): Paragraph {
  return new Paragraph({
    children: parseMarkdownRuns(text),
    bullet: { level },
    spacing: { after: 40 },
  });
}

function fieldValueParagraph(label: string, value: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text: `${label}: `, font: FONT, size: FONT_SIZE, bold: true }),
      new TextRun({ text: value, font: FONT, size: FONT_SIZE }),
    ],
    spacing: { after: 60 },
  });
}

function emptyParagraph(): Paragraph {
  return new Paragraph({ text: "", spacing: { after: 80 } });
}

/** Parse inline markdown (bold, italic, bold-italic, inline code) into TextRun[] */
function parseMarkdownRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  // Match: ***bold-italic***, **bold**, *italic*, `code`
  const regex = /(\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    // Text before this match
    if (match.index > lastIndex) {
      runs.push(new TextRun({ text: text.slice(lastIndex, match.index), font: FONT, size: FONT_SIZE }));
    }

    if (match[2]) {
      // ***bold-italic***
      runs.push(new TextRun({ text: match[2], font: FONT, size: FONT_SIZE, bold: true, italics: true }));
    } else if (match[3]) {
      // **bold**
      runs.push(new TextRun({ text: match[3], font: FONT, size: FONT_SIZE, bold: true }));
    } else if (match[4]) {
      // *italic*
      runs.push(new TextRun({ text: match[4], font: FONT, size: FONT_SIZE, italics: true }));
    } else if (match[5]) {
      // `code`
      runs.push(new TextRun({ text: match[5], font: "Consolas", size: FONT_SIZE }));
    }

    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last match
  if (lastIndex < text.length) {
    runs.push(new TextRun({ text: text.slice(lastIndex), font: FONT, size: FONT_SIZE }));
  }

  // If no matches at all, return the whole text as a single run
  if (runs.length === 0) {
    runs.push(new TextRun({ text, font: FONT, size: FONT_SIZE }));
  }

  return runs;
}

function addTextContent(content: string, children: (Paragraph | Table | TableOfContents)[]) {
  content.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      children.push(emptyParagraph());
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      // Markdown bullet list items
      children.push(new Paragraph({
        children: parseMarkdownRuns(trimmed.slice(2)),
        bullet: { level: 0 },
        spacing: { after: 40 },
      }));
    } else if (/^#{1,3}\s/.test(trimmed)) {
      // Markdown headings (### → heading3, ## → heading2)
      const hashes = trimmed.match(/^(#{1,3})\s/)![1];
      const hText = trimmed.slice(hashes.length + 1);
      if (hashes.length === 1) children.push(heading2(hText));
      else children.push(heading3(hText));
    } else {
      children.push(new Paragraph({
        children: parseMarkdownRuns(trimmed),
        spacing: { after: 80 },
      }));
    }
  });
}

// ── Table helpers ──

function headerCell(text: string, width?: number): TableCell {
  return new TableCell({
    children: [new Paragraph({
      children: [new TextRun({ text, font: FONT, size: 20, bold: true, color: "1E1B4B" })],
      spacing: { before: 40, after: 40 },
    })],
    shading: { type: ShadingType.SOLID, color: TABLE_HEADER_BG },
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    borders: TABLE_BORDERS,
  });
}

function dataCell(text: string, width?: number, style: { bold?: boolean; right?: boolean } = {}): TableCell {
  return new TableCell({
    children: [new Paragraph({
      children: [new TextRun({ text, font: FONT, size: 20, bold: style.bold })],
      alignment: style.right ? AlignmentType.RIGHT : undefined,
      spacing: { before: 30, after: 30 },
    })],
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    borders: TABLE_BORDERS,
  });
}

/** A template page's written fields, under its heading: a tab's name as a heading, each field under its label. */
function writeFieldsPage(out: PageOutput, children: (Paragraph | Table | TableOfContents)[]): void {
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
        children.push(new Table({
          rows: [
            new TableRow({ children: f.headers.map((h) => headerCell(h)) }),
            ...f.rows.map((r, i) => new TableRow({ children: r.map((c, j) => dataCell(c, undefined, { bold: f.strong?.includes(i), right: f.numeric?.includes(j) })) })),
          ],
          width: { size: 100, type: WidthType.PERCENTAGE },
        }));
        children.push(emptyParagraph());
      } else f.text.split("\n").forEach((line) => children.push(textParagraph(line)));
    }
  }
}

type WordChild = Paragraph | Table | TableOfContents;

/** The Word document's content: its title page and contents, then its sections, each where it starts. */
interface WordContent {
  heading: string;
  children: WordChild[];
  /** Each section's key (`general-info`, `page.<id>`…) and the index of its heading in `children`. */
  sections: { key: string; start: number }[];
}

/** The Word document's frame: its font and size, its fields updated when opened (the contents). */
function wordDocument(description: string, children: WordChild[]): Document {
  return new Document({
    creator: "Linkr Study Designer",
    description,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: FONT_SIZE },
        },
      },
    },
    features: {
      updateFields: true,
    },
    sections: [{
      properties: {},
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      children: children as any[],
    }],
  });
}

/**
 * The Word document's sections, each as the OOXML of its body (its heading left out), for a Word
 * export laid out as the app's document (`template-starter.ts`): `report.<key>`, which a
 * `[[@report.<key>]]` placeholder writes as it is. A section with nothing to write has none.
 * Each is written by the same frame as the whole document, so its lists and styles are the ones a
 * document made by `buildTemplateWordStarter` defines.
 */
export async function wordFragments(
  source: StudyProtocol,
  appT: (key: string) => string,
  locale = "fr",
  /** The tags the Word file uses: the template's own pages it does not place go in `report.other_pages`. */
  used: ReadonlySet<string> = new Set(),
): Promise<Record<string, string>> {
  const { default: PizZip } = await import("pizzip");
  const content = wordContent(source, appT, locale);
  const ooxml = async (children: WordChild[]) => {
    const zip = new PizZip(await Packer.toArrayBuffer(wordDocument("", children)));
    const xml = zip.file("word/document.xml")?.asText() ?? "";
    return xml.match(/<w:body>([\s\S]*?)<w:sectPr[\s\S]*<\/w:body>/)?.[1] ?? "";
  };
  const out: Record<string, string> = {};
  const others: WordChild[] = [];
  for (const [i, s] of content.sections.entries()) {
    const end = content.sections[i + 1]?.start ?? content.children.length;
    const body = content.children.slice(s.start + 1, end);
    if (!body.length) continue;
    const inner = await ooxml(body);
    if (inner.trim()) out[`report.${s.key}`] = inner;
    // A page of the template's own the file does not place: with its heading, among the others.
    if (s.key.startsWith("page.") && !used.has(`report.${s.key}`)) others.push(...content.children.slice(s.start, end));
  }
  if (others.length) out["report.other_pages"] = await ooxml(others);
  // The title page's line of authors, as the document writes it.
  const authors = documentProtocol(source).generalInfo.authors.map((a) => `${a.firstName} ${a.lastName}`.trim()).filter(Boolean);
  if (authors.length) out["report.authors_line"] = authors.join(", ");
  return out;
}

/** The label each of the document's sections is titled with. */
const WORD_SECTION_LABELS: Record<string, string> = {
  "general-info": "sd.nav.generalInfo",
  context: "sd.nav.context",
  objectives: "sd.nav.objectives",
  "data-sources": "sd.nav.dataSources",
  "concept-sets": "sd.nav.conceptSets",
  criteria: "sd.nav.criteria",
  "sample-size": "sd.nav.sampleSize",
  variables: "sd.nav.variables",
  "missing-data": "sd.nav.missingData",
  analysis: "sd.nav.analysis",
  timeline: "sd.nav.timeline",
  regulatory: "sd.nav.regulatory",
  references: "sd.nav.references",
};

/**
 * Every section a protocol on this template can have in the Word document, in its order, the
 * template's own pages among the app's (each after the app's section before it), titled as the
 * document titles them.
 */
export function wordSlots(template: ProtocolTemplate, appT: (key: string) => string, locale: string): { tag: string; title: string }[] {
  const t = documentLabels(appT, template, locale);
  const placement = fieldsPagesPlacement(template, WORD_SECTIONS);
  const own = (anchor: string) => (placement.get(anchor) ?? []).map((p) => ({ tag: `report.page.${p.id}`, title: localizedText(p.label, locale) || p.id }));
  return [...own(""), ...WORD_SECTIONS.flatMap((id) => [{ tag: `report.${id}`, title: t(WORD_SECTION_LABELS[id]) }, ...own(id)])];
}

/** Each Word section's title in the page's language (`report.<key>.title`), the template's names kept. */
export function wordTitleTags(template: ProtocolTemplate, appT: (key: string) => string, locale: string): Record<string, string> {
  return Object.fromEntries(wordSlots(template, appT, locale).map((s) => [`${s.tag}.title`, s.title]));
}

/** A paragraph holding one placeholder: a section's start or end (dropped when filled), or its raw body. */
function tagParagraph(text: string): Paragraph {
  return new Paragraph({ children: [new TextRun({ text, font: FONT, size: FONT_SIZE })] });
}

/**
 * A Word export laid out as the app's Word document: its title page (the acronym and title, the
 * study type, version and status, the authors), the contents, then each section the template can
 * hold, its heading's title in the page's language (`[[report.<key>.title]]`; the labels too,
 * `[[report.label.*]]`) and its body the document's (`[[@report.<key>]]`, its OOXML,
 * `wordFragments`), the section left out with nothing to write. Every placeholder is one run, so
 * Word shows it whole. To download, adapt in Word and put back.
 */
export function buildWordStarter(template: ProtocolTemplate, appT: (key: string) => string, locale: string): Promise<ArrayBuffer> {
  const run = (text: string, opts: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, font: FONT, size: opts.size ?? FONT_SIZE, ...opts });
  const meta = (label: string, tag: string) =>
    new Paragraph({
      children: [run(`[[#${tag}]]`), run(`${label}: `, { bold: true, color: "6B7280" }), run(`[[${tag}]]`, { color: "374151" }), run(`[[/${tag}]]`)],
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
    });
  const children: WordChild[] = [
    new Paragraph({
      children: [run("[[#acronym]]", { size: 52 }), run("[[acronym]] — ", { size: 52, bold: true, color: HEADING_COLOR }), run("[[/acronym]]", { size: 52 }), run("[[title]]", { size: 52, bold: true, color: HEADING_COLOR })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 2400, after: 200 },
    }),
    meta("[[report.label.study_type]]", "study_type"),
    meta("[[report.label.version]]", "version"),
    meta("[[report.label.status]]", "status"),
    emptyParagraph(),
    new Paragraph({ children: [run("[[report.authors_line]]", { italics: true, color: "6B7280" })], alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
    new Paragraph({ children: [new PageBreak()] }),
    // Its alias is no text of the page: the same in every language.
    new TableOfContents("TOC", { hyperlink: true, headingStyleRange: "1-2" }),
    new Paragraph({ children: [new PageBreak()] }),
    ...wordSlots(template, appT, locale).flatMap((slot) => [tagParagraph(`[[#${slot.tag}]]`), heading1(`[[${slot.tag}.title]]`), tagParagraph(`[[@${slot.tag}]]`), tagParagraph(`[[/${slot.tag}]]`)]),
    // The pages the template gets later, at the end.
    tagParagraph("[[@report.other_pages]]"),
  ];
  return Packer.toArrayBuffer(wordDocument(localizedText(template.name, locale), children));
}

function wordContent(
  source: StudyProtocol,
  appT: (key: string) => string,
  locale: string,
): WordContent {
  // What the protocol's template holds, under the names it gives (`document-view.ts`).
  const protocol = documentProtocol(source);
  const t = documentLabels(appT, protocolTemplate(protocol), locale);
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, anchors, conceptSets } = protocol;

  const children: (Paragraph | Table | TableOfContents)[] = [];
  const sections: WordContent["sections"] = [];
  /** A section starts: its heading, where it is. */
  const begin = (key: string, title: string) => {
    sections.push({ key, start: children.length });
    children.push(heading1(title));
  };
  // The template's own pages, each after the built-in section before it in the template.
  const placement = fieldsPagesPlacement(protocolTemplate(protocol), WORD_SECTIONS);
  const emitPages = (anchor: string) =>
    (placement.get(anchor) ?? []).forEach((p) => {
      const out = fieldsPageOutput(p, protocol.fields, t, locale, protocol.budget);
      if (!out) return;
      begin(`page.${p.id}`, out.title);
      writeFieldsPage(out, children);
    });
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

  // ── Title page ──
  const heading = gi.acronym ? `${gi.acronym} — ${gi.title}` : gi.title;
  children.push(
    new Paragraph({
      children: [new TextRun({ text: heading || t("sd.export.untitled"), font: FONT, size: 52, bold: true, color: HEADING_COLOR })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 2400, after: 200 },
    }),
  );

  // Metadata on title page
  const metaItems: [string, string][] = [];
  if (gi.studyType) {
    const typeLabel = gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`);
    metaItems.push([t("sd.general.studyType"), typeLabel]);
  }
  if (gi.version) metaItems.push([t("sd.general.version"), gi.version]);
  if (gi.status) metaItems.push([t("sd.general.status"), t(`sd.status.${gi.status}`)]);

  metaItems.forEach(([label, value]) => {
    children.push(new Paragraph({
      children: [
        new TextRun({ text: `${label}: `, font: FONT, size: FONT_SIZE, bold: true, color: "6B7280" }),
        new TextRun({ text: value, font: FONT, size: FONT_SIZE, color: "374151" }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
    }));
  });

  children.push(emptyParagraph());

  // Authors on title page
  if (gi.authors.length > 0) {
    const authorNames = gi.authors.map((a) => `${a.firstName} ${a.lastName}`.trim()).join(", ");
    children.push(new Paragraph({
      children: [new TextRun({ text: authorNames, font: FONT, size: FONT_SIZE, italics: true, color: "6B7280" })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
    }));
  }

  // ── Page break + TOC ──
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new TableOfContents(t("sd.export.toc"), {
    hyperlink: true,
    headingStyleRange: "1-2",
  }));
  children.push(new Paragraph({ children: [new PageBreak()] }));

  emitPages("");

  // ── General Information ──
  begin("general-info", t("sd.nav.generalInfo"));

  // Authors table
  if (gi.authors.length > 0) {
    children.push(heading2(t("sd.general.authors")));
    const authorRows = gi.authors.map((a) => {
      const profLabel = professionLabel(a, t, locale);
      return new TableRow({
        children: [
          dataCell([a.title, a.firstName, a.lastName].map((s) => s?.trim()).filter(Boolean).join(" ")),
          dataCell(a.role),
          dataCell(profLabel),
          dataCell(personAffiliation(a, locale)),
          dataCell(a.email),
          dataCell(a.orcid),
        ],
      });
    });
    children.push(new Table({
      rows: [
        new TableRow({
          children: [
            headerCell(t("sd.generalInfo.authorName")),
            headerCell(t("sd.generalInfo.authorRole")),
            headerCell(t("sd.generalInfo.authorProfession")),
            headerCell(t("sd.generalInfo.authorInstitution")),
            headerCell(t("sd.generalInfo.authorEmail")),
            headerCell("ORCID"),
          ],
        }),
        ...authorRows,
      ],
      width: { size: 100, type: WidthType.PERCENTAGE },
    }));
    children.push(emptyParagraph());
  }

  // Additional general info fields not on title page
  if (gi.studyObjective) {
    const objLabel = gi.studyObjective === "other" && gi.studyObjectiveOther ? gi.studyObjectiveOther : t(`sd.studyObjective.${gi.studyObjective}`);
    children.push(fieldValueParagraph(t("sd.generalInfo.studyObjective"), objLabel));
  }
  if (gi.startDate || gi.endDate) {
    children.push(fieldValueParagraph(t("sd.general.period"), `${gi.startDate || "?"} — ${gi.endDate || "?"}`));
  }
  children.push(emptyParagraph());

  emitPages("general-info");

  // ── Context ──
  if (context.content) {
    begin("context", t("sd.nav.context"));
    addTextContent(context.content, children);
  }

  emitPages("context");

  // ── Objectives ──
  if (objectives.primaryObjective || objectives.secondaryObjectives.length > 0) {
    begin("objectives", t("sd.nav.objectives"));
    if (objectives.primaryObjective) {
      children.push(heading2(t("sd.objectives.primaryObjective")));
      addTextContent(objectives.primaryObjective, children);
    }
    if (objectives.primaryEndpoint) {
      children.push(heading2(t("sd.objectives.primaryEndpoint")));
      addTextContent(objectives.primaryEndpoint, children);
    }
    if (objectives.secondaryObjectives.length > 0) {
      children.push(heading2(t("sd.objectives.secondaryObjectives")));
      objectives.secondaryObjectives.forEach((o) => children.push(bulletItem(o)));
      children.push(emptyParagraph());
    }
    if (objectives.secondaryEndpoints.length > 0) {
      children.push(heading2(t("sd.objectives.secondaryEndpoints")));
      objectives.secondaryEndpoints.forEach((e) => children.push(bulletItem(e)));
      children.push(emptyParagraph());
    }
  }

  emitPages("objectives");

  // ── Data Sources ──
  if (dataSources.description || dataSources.studyDesign) {
    begin("data-sources", t("sd.nav.dataSources"));
    if (dataSources.studyDesign) {
      children.push(fieldValueParagraph(t("sd.dataSources.studyDesign"), t(`sd.dataSources.${dataSources.studyDesign}`)));
    }
    if (dataSources.description) {
      children.push(emptyParagraph());
      addTextContent(dataSources.description, children);
    }
  }

  emitPages("data-sources");

  // ── Concept Sets ──
  if (conceptSets.length > 0) {
    begin("concept-sets", t("sd.nav.conceptSets"));
    conceptSets.forEach((cs) => {
      children.push(heading3(cs.name));
      if (cs.metadata?.description) {
        addTextContent(cs.metadata.description, children);
      }
      const concepts = cs.expression.items.map((item) =>
        `${item.concept.conceptName} (${item.concept.vocabularyId}: ${item.concept.conceptCode})`
      );
      concepts.forEach((c) => children.push(bulletItem(c)));
      children.push(emptyParagraph());
    });
  }

  emitPages("concept-sets");

  // ── Criteria ──
  if (criteria.children.length > 0) {
    begin("criteria", t("sd.nav.criteria"));
    renderCriteriaNode(criteria, children, t, 0);
    children.push(emptyParagraph());
  }

  emitPages("criteria");

  // ── Sample Size ──
  if (sampleSize.content) {
    begin("sample-size", t("sd.nav.sampleSize"));
    addTextContent(sampleSize.content, children);
  }

  emitPages("sample-size");

  // ── Variables (table) ──
  if (variables.length > 0) {
    begin("variables", t("sd.nav.variables"));
    const sorted = [...variables].sort((a, b) => a.order - b.order);
    const varRows = sorted.map((v) => {
      const twText = (v.timeWindowStart != null || v.timeWindowEnd != null)
        ? `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`
        : "";
      return new TableRow({
        children: [
          dataCell(v.sqlId || toSqlId(v.name)),
          dataCell(localizedLabel(v, "name", locale)),
          dataCell(v.dataType ? t(`sd.dataType.${v.dataType}`) : ""),
          dataCell(v.unit),
          dataCell(v.temporalAnchor ? anchorName(v.temporalAnchor) : ""),
          dataCell(twText),
          dataCell(v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : ""),
        ],
      });
    });
    children.push(new Table({
      rows: [
        new TableRow({
          children: [
            headerCell(t("sd.variables.identifier")),
            headerCell(t("sd.variables.name")),
            headerCell(t("sd.variables.dataType")),
            headerCell(t("sd.variables.unit")),
            headerCell(t("sd.variables.temporalAnchor")),
            headerCell(t("sd.variables.timeWindow")),
            headerCell(t("sd.variables.aggregateFunction")),
          ],
        }),
        ...varRows,
      ],
      width: { size: 100, type: WidthType.PERCENTAGE },
    }));
    children.push(emptyParagraph());
  }

  emitPages("variables");

  // ── Missing Data ──
  if (missingData.content) {
    begin("missing-data", t("sd.nav.missingData"));
    addTextContent(missingData.content, children);
  }

  emitPages("missing-data");

  // ── Analysis ──
  if (analysis.analyses.length > 0 || analysis.software) {
    begin("analysis", t("sd.nav.analysis"));
    if (analysis.analyses.length > 0) {
      const sorted = [...analysis.analyses].sort((a, b) => a.order - b.order);
      sorted.forEach((item) => {
        children.push(heading2(localizedLabel(item, "name", locale)));
        children.push(fieldValueParagraph(t("sd.analysis.analysisType"), t(`sd.analysis.type.${item.type}`)));
        if (item.endpointType) {
          children.push(fieldValueParagraph(t("sd.analysis.endpointType"), t(`sd.analysis.endpointType.${item.endpointType}`)));
        }
        const description = localizedLabel(item, "description", locale);
        if (description) {
          addTextContent(description, children);
        }
        // Variable references
        if (item.outcomeVariableId) {
          const v = variables.find((vr) => vr.id === item.outcomeVariableId);
          if (v) children.push(fieldValueParagraph(t("sd.analysis.outcome"), localizedLabel(v, "name", locale)));
        }
        if (item.covariateVariableIds.length > 0) {
          const names = item.covariateVariableIds
            .map((id) => variables.find((vr) => vr.id === id))
            .map((vr) => (vr ? localizedLabel(vr, "name", locale) : ""))
            .filter(Boolean);
          if (names.length > 0) children.push(fieldValueParagraph(t("sd.analysis.covariates"), names.join(", ")));
        }
        children.push(emptyParagraph());
      });
    }
    if (analysis.software) {
      children.push(heading2(t("sd.analysis.software")));
      addTextContent(analysis.software, children);
    }
  }

  emitPages("analysis");

  // ── Timeline ──
  if (timeline.phases.length > 0) {
    begin("timeline", t("sd.nav.timeline"));
    const sorted = [...timeline.phases].sort((a, b) => a.order - b.order);
    const phaseRows = sorted.map((p) =>
      new TableRow({
        children: [
          dataCell(localizedLabel(p, "name", locale)),
          dataCell(p.startDate),
          dataCell(p.endDate),
          dataCell(localizedLabel(p, "description", locale)),
        ],
      }),
    );
    children.push(new Table({
      rows: [
        new TableRow({
          children: [
            headerCell(t("sd.timeline.phaseName")),
            headerCell(t("sd.general.startDate")),
            headerCell(t("sd.general.endDate")),
            headerCell(t("sd.variables.description")),
          ],
        }),
        ...phaseRows,
      ],
      width: { size: 100, type: WidthType.PERCENTAGE },
    }));
    children.push(emptyParagraph());
  }

  emitPages("timeline");

  // ── Regulatory ──
  if (regulatory.regulatoryProcedures) {
    begin("regulatory", t("sd.nav.regulatory"));
    addTextContent(regulatory.regulatoryProcedures, children);
  }

  emitPages("regulatory");

  // ── References ──
  if (references.length > 0) {
    begin("references", t("sd.nav.references"));
    references.forEach((r, i) => {
      const citation = formatReferenceCitation(r, protocol.citationStyle);
      children.push(textParagraph(`${i + 1}. ${citation}`));
    });
    children.push(emptyParagraph());
  }

  emitPages("references");

  return { heading, children, sections };
}

// ── Criteria tree rendering ──

function renderCriteriaNode(
  node: CriteriaTreeNode,
  children: (Paragraph | Table | TableOfContents)[],
  t: (key: string) => string,
  depth: number,
) {
  const indent = depth * 720;

  if (node.kind === "group") {
    const group = node as CriteriaGroupNode;
    if (group.children.length === 0) return;

    const label = group.label ? ` (${group.label})` : "";
    const prefix = group.exclude ? "NOT " : "";
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${prefix}${group.operator}${label}`, bold: true, font: FONT, size: FONT_SIZE }),
        ],
        indent: { left: indent },
        bullet: depth > 0 ? { level: Math.min(depth - 1, 3) } : undefined,
        spacing: { after: 40 },
      }),
    );
    group.children.forEach((child) =>
      renderCriteriaNode(child, children, t, depth + 1),
    );
  } else {
    const c = node as CriterionNode;
    const prefix = c.exclude ? "NOT: " : "";
    const disabled = !c.enabled ? " (disabled)" : "";
    const typeLabel = t(`sd.criteria.type.${c.type}`);
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${prefix}${typeLabel}${disabled}`, font: FONT, size: FONT_SIZE }),
        ],
        indent: { left: indent },
        bullet: { level: Math.min(depth - 1, 3) },
        spacing: { after: 40 },
      }),
    );
  }
}
