import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import PizZip from "pizzip";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { buildWordStarter } from "./export-word";
import { exportFromTemplate } from "./export-template";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { headingStyles, tocLevels, withTableOfContents, withoutUpdateFields } from "./word-fields";

const labels = getStudyDesignerLabels("fr");
const t = (key: string) => labels[key] ?? key;

const TOC = '<w:sdt><w:sdtContent><w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/><w:instrText xml:space="preserve">TOC \\h \\o &quot;1-2&quot;</w:instrText><w:fldChar w:fldCharType="separate"/></w:r></w:p><w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:sdtContent></w:sdt>';
const heading = (style: string, text: string) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

describe("a Word file that opens without asking to update its fields", () => {
  it("drops the request to update every field on opening", () => {
    expect(withoutUpdateFields('<w:settings><w:updateFields/><w:zoom w:percent="100"/></w:settings>')).toBe('<w:settings><w:zoom w:percent="100"/></w:settings>');
    expect(withoutUpdateFields('<w:settings><w:updateFields w:val="true"/></w:settings>')).toBe("<w:settings></w:settings>");
  });

  it("knows the headings by their built-in name, whatever their id, and the levels a TOC lists", () => {
    const styles = headingStyles('<w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Corps"><w:name w:val="Body"/></w:style>');
    expect(styles.get("Titre1")).toBe(1);
    expect(styles.get("Corps")).toBeUndefined();
    expect(tocLevels(' \\h \\o &quot;1-2&quot;')).toEqual([1, 2]);
    expect(tocLevels(" \\h")).toEqual([1, 3]);
  });

  it("writes the contents: each heading of its levels, linked to a bookmark on that heading, the field no longer dirty", () => {
    const xml = `<w:body>${TOC}${heading("Heading1", "Contexte &amp; enjeux")}${heading("Heading2", "Objectif")}${heading("Heading3", "Détail")}</w:body>`;
    const out = withTableOfContents(xml, headingStyles(""));
    expect(out).not.toContain("w:dirty");
    expect(out).toContain('<w:hyperlink w:anchor="_TocSD1" w:history="1"><w:r><w:t xml:space="preserve">Contexte &amp; enjeux</w:t>');
    expect(out).toContain('w:anchor="_TocSD2"');
    // A level the table does not list has no entry.
    expect(out).not.toContain('w:anchor="_TocSD3"');
    expect(out).not.toContain(">Détail</w:t></w:r></w:hyperlink>");
    expect(out).toContain('<w:bookmarkStart w:id="900001" w:name="_TocSD1"/>');
    // The field still opens and closes once, so Word can update it.
    expect(out.match(/fldCharType="begin"/g)).toHaveLength(1);
    expect(out.match(/fldCharType="end"/g)).toHaveLength(1);
    expect(out.indexOf('fldCharType="begin"')).toBeLessThan(out.indexOf("_TocSD1"));
  });

  it("replaces the contents a template already held, its entries' page fields included", () => {
    const held = '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>TOC \\o "1-1"</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>[[old]]</w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/><w:instrText>PAGEREF x</w:instrText><w:fldChar w:fldCharType="separate"/><w:t>3</w:t><w:fldChar w:fldCharType="end"/></w:r></w:p><w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const out = withTableOfContents(`<w:body>${held}${heading("Heading1", "Nouveau")}</w:body>`, headingStyles(""));
    expect(out).not.toContain("[[old]]");
    expect(out).not.toContain("PAGEREF");
    expect(out).toContain(">Nouveau</w:t></w:r></w:hyperlink>");
  });

  it("leaves a document without contents as it is", () => {
    const xml = `<w:body>${heading("Heading1", "A")}</w:body>`;
    expect(withTableOfContents(xml, headingStyles(""))).toBe(xml);
  });

  it("settles a protocol's export, from a starter as from the default template's file of before", async () => {
    const protocol = createExampleProtocol();
    const old = readFileSync(new URL("./default-template/exports/word.docx", import.meta.url));
    for (const bytes of [await buildWordStarter(DEFAULT_TEMPLATE, t, "fr"), new Uint8Array(old).buffer]) {
      const zip = new PizZip(await (await exportFromTemplate(protocol, t, bytes, "fr")).arrayBuffer());
      expect(zip.file("word/settings.xml")!.asText()).not.toContain("updateFields");
      const xml = zip.file("word/document.xml")!.asText();
      expect(xml).not.toContain("w:dirty");
      expect(xml).toMatch(/<w:hyperlink w:anchor="_TocSD1"[^>]*><w:r><w:t xml:space="preserve">[^<]+<\/w:t>/);
    }
  });
});
