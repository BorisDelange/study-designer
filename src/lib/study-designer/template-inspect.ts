import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { TEMPLATE_DELIMITERS, TEMPLATE_PLACEHOLDERS } from "./template-placeholders";
import { checkZip } from "./zip-guard";

/**
 * What a `.docx` holds for the template export: whether Study Designer can fill it,
 * and which `[[placeholders]]` it uses. Docxtemplater parses it as the export will,
 * so a placeholder Word split across several runs is still found. Tags are collected
 * through its `parser` option (its InspectModule needs lodash, not a dependency here).
 */
export type DocxInspection =
  | {
      ok: true;
      /** Every placeholder the document uses, in the order first met. */
      placeholders: string[];
      /** The ones Study Designer has no value for: they come out empty. */
      unknown: string[];
    }
  | {
      ok: false;
      /** `unreadable`: not a ZIP at all. `not-docx`: a ZIP but not a Word document. `bad-placeholders`: a malformed `[[…]]`. */
      reason: "unreadable" | "too-large" | "not-docx" | "bad-placeholders";
      /** The malformed placeholders, as docxtemplater words them. */
      details?: string[];
    };

const KNOWN = new Set<string>(TEMPLATE_PLACEHOLDERS.map((p) => p.tag));

interface TemplateErrorLike {
  properties?: { errors?: { properties?: { explanation?: string; xtag?: string } }[] };
}

/** `known`: the tags of the template the file is for (its fields' own), known besides the app's. */
export function inspectDocx(data: ArrayBuffer | Uint8Array, known: ReadonlySet<string> = new Set()): DocxInspection {
  let zip: PizZip;
  try {
    zip = new PizZip(data);
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  try {
    checkZip(zip);
  } catch {
    return { ok: false, reason: "too-large" };
  }
  if (!zip.file("word/document.xml")) return { ok: false, reason: "not-docx" };

  const seen = new Set<string>();
  try {
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: TEMPLATE_DELIMITERS,
      parser: (tag) => {
        seen.add(tag.trim());
        return { get: () => "" };
      },
    });
    doc.render({});
  } catch (err) {
    const errors = (err as TemplateErrorLike).properties?.errors ?? [];
    const details = errors
      .map((e) => e.properties?.explanation ?? e.properties?.xtag)
      .filter((d): d is string => Boolean(d));
    return { ok: false, reason: "bad-placeholders", ...(details.length ? { details } : {}) };
  }

  const placeholders = [...seen].filter(Boolean);
  // `fields.<id>` and `pages.<id>` name a template's own fields and pages: known to the template, not
  // here; `report.<key>` the app's document's sections (`wordFragments`).
  return { ok: true, placeholders, unknown: placeholders.filter((p) => !KNOWN.has(p) && !known.has(p) && !/^(fields|pages|report)\./.test(p)) };
}
