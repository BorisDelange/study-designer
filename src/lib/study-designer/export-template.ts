import PizZip from "pizzip";
import { checkZip } from "./zip-guard";
import Docxtemplater from "docxtemplater";
import type { StudyProtocol } from "./types";
import { TEMPLATE_DELIMITERS } from "./template-placeholders";
import { buildTemplateData } from "./export-data";
import { wordFragments, wordTitleTags } from "./export-word";
import { exportLabelTags } from "./report/render-html";
import { protocolTemplate } from "./protocol-template";
import { settleWordFields } from "./word-fields";

export { TEMPLATE_PLACEHOLDERS } from "./template-placeholders";

// ── Main export function ──

export async function exportFromTemplate(
  protocol: StudyProtocol,
  t: (key: string) => string,
  templateArrayBuffer: ArrayBuffer,
  /** The language of the labels written in each (variables, anchors). */
  locale = "fr",
): Promise<Blob> {
  const zip = new PizZip(templateArrayBuffer);
  // A stored template was checked when it was added; one of before is held to the same bounds.
  checkZip(zip);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: TEMPLATE_DELIMITERS,
    // A placeholder with no value (a section with nothing to write, a tag of another template) writes nothing.
    nullGetter: () => "",
  });

  // The values, the titles and words in the page's language (`report.<key>.title`, `report.label.*`),
  // and the app's Word document cut into its sections (`[[@report.<key>]]`, as OOXML).
  const template = protocolTemplate(protocol);
  const data = {
    ...buildTemplateData(protocol, t, locale),
    ...exportLabelTags(template, t, locale),
    ...wordTitleTags(template, t, locale),
    ...(await wordFragments(protocol, t, locale, new Set(doc.getFullText().match(/report\.page\.[A-Za-z0-9_-]+/g) ?? []))),
  };
  doc.render(data);
  // Opened without Word asking to update its fields, its contents written from its headings.
  settleWordFields(doc.getZip());

  return doc.getZip().generate({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
