import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import type { StudyProtocol } from "./types";
import { TEMPLATE_DELIMITERS } from "./template-placeholders";
import { buildTemplateData } from "./export-data";
import { wordFragments } from "./export-word";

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
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: TEMPLATE_DELIMITERS,
    // A placeholder with no value (a section with nothing to write, a tag of another template) writes nothing.
    nullGetter: () => "",
  });

  // The values, and the app's Word document cut into its sections (`[[@report.<key>]]`, as OOXML).
  const data = { ...buildTemplateData(protocol, t, locale), ...(await wordFragments(protocol, t, locale)) };
  doc.render(data);

  return doc.getZip().generate({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
