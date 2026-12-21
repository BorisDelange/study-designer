/**
 * A Word file that opens without Word asking to update its fields ("This document contains fields
 * that may refer to other files…"). Word asks when the settings say to update every field on
 * opening (`<w:updateFields/>`) or when a field is marked dirty (`w:dirty="true"`), which the
 * contents of a document made by the `docx` library are. Both go, and the contents are written
 * instead: each heading the table lists, linked to its heading, as Word would write it, but
 * without page numbers, which only Word's layout knows. Updating the table in Word (right-click,
 * *Update field*) adds them.
 */

/** The settings, without the request to update every field on opening. */
export function withoutUpdateFields(settingsXml: string): string {
  return settingsXml.replace(/<w:updateFields\b[^>]*\/>/g, "").replace(/<w:updateFields\b[^>]*>[\s\S]*?<\/w:updateFields>/g, "");
}

/** The style ids of the headings, by level: Word's built-in names (`heading 1`), whatever the id (`Heading1`, `Titre1`). */
export function headingStyles(stylesXml: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of stylesXml.matchAll(/<w:style\b[^>]*\bw:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
    const [, id, body] = m;
    const name = body.match(/<w:name\s+w:val="([^"]*)"/)?.[1] ?? "";
    const byName = name.match(/^heading\s*([1-9])$/i);
    const byOutline = body.match(/<w:outlineLvl\s+w:val="(\d)"/);
    const level = byName ? Number(byName[1]) : byOutline ? Number(byOutline[1]) + 1 : 0;
    if (level >= 1 && level <= 9) out.set(id, level);
  }
  // A document without styles.xml still names its headings the usual way.
  for (let n = 1; n <= 9; n++) if (![...out.values()].includes(n)) out.set(`Heading${n}`, n);
  return out;
}

/** The levels a TOC instruction lists: `\o "1-2"`, Word's default 1 to 3 otherwise. */
export function tocLevels(instruction: string): [number, number] {
  const m = instruction.replace(/&quot;/g, '"').match(/\\o\s*"(\d)\s*-\s*(\d)"/);
  return m ? [Number(m[1]), Number(m[2])] : [1, 3];
}

const PARAGRAPH = /<w:p\b(?:[^>]*[^/>])?>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g;

/** A paragraph's text, as its runs write it (already escaped, as XML holds it). */
function paragraphText(xml: string): string {
  return [...xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>|<w:tab\/>/g)].map((m) => m[1] ?? " ").join("").replace(/\s+/g, " ").trim();
}

interface Field {
  /** Where the paragraph holding the field's start begins, and where the one holding its end ends. */
  from: number;
  to: number;
  instruction: string;
  /** The runs that open the field (begin, instruction, separate) and close it, as they were. */
  open: string;
  close: string;
}

/** The document's table of contents: the first TOC field, from its first paragraph to its last. */
function tocField(xml: string): Field | undefined {
  const instr = /<w:instrText\b[^>]*>\s*TOC\b([^<]*)<\/w:instrText>/.exec(xml);
  if (!instr) return undefined;
  const begin = xml.lastIndexOf('w:fldCharType="begin"', instr.index);
  if (begin < 0) return undefined;
  // Its end: the `end` that closes it, past the fields it holds (each entry's page number).
  const chars = /<w:fldChar\b[^>]*w:fldCharType="(begin|separate|end)"[^>]*\/>/g;
  chars.lastIndex = xml.lastIndexOf("<w:fldChar", begin);
  let depth = 0;
  let separate = -1;
  let end = -1;
  let endTag = "";
  for (let m = chars.exec(xml); m; m = chars.exec(xml)) {
    if (m[1] === "begin") depth++;
    else if (m[1] === "separate" && depth === 1 && separate < 0) separate = m.index + m[0].length;
    else if (m[1] === "end" && --depth === 0) {
      end = m.index;
      endTag = m[0];
      break;
    }
  }
  if (separate < 0 || end < 0) return undefined;
  const from = Math.max(xml.lastIndexOf("<w:p>", begin), xml.lastIndexOf("<w:p ", begin));
  const closeAt = xml.indexOf("</w:p>", end);
  if (from < 0 || closeAt < 0) return undefined;
  const runStart = xml.lastIndexOf("<w:r>", begin) > xml.lastIndexOf("<w:r ", begin) ? xml.lastIndexOf("<w:r>", begin) : xml.lastIndexOf("<w:r ", begin);
  const open = `${xml.slice(runStart, separate)}</w:r>`;
  // A field opened across paragraphs is left as it is: only its dirty mark goes.
  if (runStart < from || /<\/?w:p[ >]/.test(open)) return undefined;
  return { from, to: closeAt + "</w:p>".length, instruction: instr[1], open, close: `<w:r>${endTag}</w:r>` };
}

/**
 * The document's XML, its fields no longer dirty and its table of contents written: every heading
 * of the levels it lists, linked to a bookmark set on that heading.
 */
export function withTableOfContents(documentXml: string, headings: Map<string, number>): string {
  let xml = documentXml.replace(/(<w:fldChar\b[^>]*?)\s+w:dirty="[^"]*"/g, "$1");
  const field = tocField(xml);
  if (!field) return xml;
  const [low, high] = tocLevels(field.instruction);

  // The headings, past the table itself, each given a bookmark its entry links to.
  const entries: { level: number; text: string; anchor: string }[] = [];
  let n = 0;
  const before = xml.slice(0, field.from);
  const after = xml.slice(field.to).replace(PARAGRAPH, (p) => {
    const style = p.match(/<w:pStyle\s+w:val="([^"]+)"/)?.[1];
    const level = style ? headings.get(style) : undefined;
    if (!level || level < low || level > high) return p;
    const text = paragraphText(p);
    if (!text) return p;
    const anchor = `_TocSD${++n}`;
    entries.push({ level, text, anchor });
    const mark = `<w:bookmarkStart w:id="${900000 + n}" w:name="${anchor}"/><w:bookmarkEnd w:id="${900000 + n}"/>`;
    const pPrEnd = p.indexOf("</w:pPr>");
    const at = pPrEnd >= 0 ? pPrEnd + "</w:pPr>".length : p.indexOf(">") + 1;
    return p.slice(0, at) + mark + p.slice(at);
  });

  const entry = (e: (typeof entries)[number], i: number) => {
    const runs = `<w:hyperlink w:anchor="${e.anchor}" w:history="1"><w:r><w:t xml:space="preserve">${e.text}</w:t></w:r></w:hyperlink>`;
    const first = i === 0 ? field.open : "";
    const last = i === entries.length - 1 ? field.close : "";
    return `<w:p><w:pPr><w:pStyle w:val="TOC${e.level}"/><w:spacing w:after="60"/><w:ind w:left="${(e.level - low) * 240}"/></w:pPr>${first}${runs}${last}</w:p>`;
  };
  const table = entries.length ? entries.map(entry).join("") : `<w:p>${field.open}${field.close}</w:p>`;
  return before + table + after;
}

/** A Word file's parts, read and written as text (a PizZip). */
interface WordZip {
  file(name: string): { asText(): string } | null;
  file(name: string, data: string): unknown;
}

/** A Word file settled: no field to update on opening, its contents written (see the module's comment). */
export function settleWordFields(zip: WordZip): void {
  const settings = zip.file("word/settings.xml");
  if (settings) zip.file("word/settings.xml", withoutUpdateFields(settings.asText()));
  const doc = zip.file("word/document.xml");
  if (!doc) return;
  const headings = headingStyles(zip.file("word/styles.xml")?.asText() ?? "");
  zip.file("word/document.xml", withTableOfContents(doc.asText(), headings));
}
