import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { TEMPLATE_PLACEHOLDERS, type TemplatePlaceholderTag } from "./template-placeholders";

/**
 * A ready-to-edit Word template that uses every placeholder: the title block, then
 * one heading per section with its placeholder under it. Users restyle it in Word
 * rather than starting from a blank page. Each placeholder is one text run, so Word
 * shows it whole.
 */

const FONT = "Calibri";

/** Placeholders of the title block; every other one gets a section of its own. */
const TITLE_BLOCK: TemplatePlaceholderTag[] = ["acronym", "title", "version", "status", "study_type", "start_date", "end_date"];

const tag = (name: TemplatePlaceholderTag) => `[[${name}]]`;

function line(text: string, options: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}): Paragraph {
  return new Paragraph({ children: [new TextRun({ text, font: FONT, ...options })], spacing: { after: 120 } });
}

export function buildStarterDocument(t: (key: string) => string): Document {
  const label = (name: TemplatePlaceholderTag) => t(TEMPLATE_PLACEHOLDERS.find((p) => p.tag === name)!.descKey);
  const sections = TEMPLATE_PLACEHOLDERS.filter((p) => !TITLE_BLOCK.includes(p.tag));
  const field = (name: TemplatePlaceholderTag) => t("sd.templates.starterField").replace("{label}", label(name)).replace("{value}", tag(name));

  return new Document({
    creator: "Study Designer",
    title: t("sd.templates.starterName"),
    sections: [
      {
        children: [
          line(t("sd.templates.starterNote"), { italics: true, color: "71717A", size: 20 }),
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [new TextRun({ text: tag("acronym"), font: FONT }), new TextRun({ text: " — ", font: FONT }), new TextRun({ text: tag("title"), font: FONT })],
          }),
          line(field("version")),
          line(field("status")),
          line(field("study_type")),
          line(`${field("start_date")} · ${field("end_date")}`),
          ...sections.flatMap((p) => [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t(p.descKey), font: FONT })] }),
            line(tag(p.tag)),
          ]),
        ],
      },
    ],
  });
}

export function buildStarterTemplate(t: (key: string) => string): Promise<ArrayBuffer> {
  return Packer.toArrayBuffer(buildStarterDocument(t));
}
