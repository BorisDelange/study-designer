import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { exportOutline } from "./export-starters";
import { localizedText, type ProtocolTemplate } from "./protocol-template";

/** Each placeholder is one text run, so Word shows it whole and finds it. */

const FONT = "Calibri";

function line(text: string, options: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}): Paragraph {
  return new Paragraph({ children: [new TextRun({ text, font: FONT, ...options })], spacing: { after: 120 } });
}

/**
 * A template's Word export to start from: its title block, then page after page a heading and
 * each item's tag under its name (`exportOutline`, lists as plain text: Word has no loops here),
 * to download, lay out in Word and put back.
 */
export function buildTemplateWordStarter(template: ProtocolTemplate, t: (key: string) => string, locale: string): Promise<ArrayBuffer> {
  const pages = exportOutline(template, t, locale, false);
  const doc = new Document({
    creator: "Study Designer",
    title: localizedText(template.name, locale),
    sections: [
      {
        children: [
          line(t("sd.templates.starterNote"), { italics: true, color: "71717A", size: 20 }),
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [new TextRun({ text: "[[acronym]]", font: FONT }), new TextRun({ text: " — ", font: FONT }), new TextRun({ text: "[[title]]", font: FONT })],
          }),
          ...pages.flatMap((page) => [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: page.title, font: FONT })] }),
            ...page.items.flatMap((item) =>
              item.kind === "fact"
                ? [line(t("sd.templates.starterField").replace("{label}", item.label).replace("{value}", `[[${item.tag}]]`))]
                : [new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: item.label, font: FONT })] }), line(`[[${item.tag}]]`)],
            ),
          ]),
        ],
      },
    ],
  });
  return Packer.toArrayBuffer(doc);
}
