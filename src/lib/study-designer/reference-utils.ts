import type { ReferenceItem, ReferenceType, CitationStyle } from "./types";
import { generateId } from "./defaults";

/** Default/fallback citation format */
export function formatReferenceCitation(ref: ReferenceItem, style: CitationStyle = "vancouver"): string {
  if (!ref.authors && !ref.title) return ref.text || "";

  switch (style) {
    case "vancouver":
      return formatVancouver(ref);
    case "apa":
      return formatApa(ref);
    case "harvard":
      return formatHarvard(ref);
    case "ama":
      return formatAma(ref);
    case "ieee":
      return formatIeee(ref);
    case "chicago":
      return formatChicago(ref);
    case "mla":
      return formatMla(ref);
    case "nature":
      return formatNature(ref);
    default:
      return formatVancouver(ref);
  }
}

/** Vancouver: Authors. Title. Journal. Year;Vol(Issue):Pages. */
function formatVancouver(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(ref.authors);
  if (ref.title) parts.push(ref.title);
  if (ref.journal) {
    let journalPart = ref.journal;
    if (ref.year) journalPart += `. ${ref.year}`;
    const volIssue = [ref.volume, ref.issue ? `(${ref.issue})` : ""].filter(Boolean).join("");
    if (volIssue) journalPart += `;${volIssue}`;
    if (ref.pages) journalPart += `:${ref.pages}`;
    parts.push(journalPart);
  } else {
    if (ref.year) parts.push(ref.year);
  }
  if (ref.doi) parts.push(`doi:${ref.doi}`);
  return parts.join(". ").replace(/\.\./g, ".") + ".";
}

/** APA: Authors (Year). Title. *Journal*, Vol(Issue), Pages. doi */
function formatApa(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) {
    parts.push(ref.year ? `${ref.authors} (${ref.year})` : ref.authors);
  }
  if (ref.title) parts.push(ref.title);
  if (ref.journal) {
    let journalPart = ref.journal;
    const volIssue = [ref.volume, ref.issue ? `(${ref.issue})` : ""].filter(Boolean).join("");
    if (volIssue) journalPart += `, ${volIssue}`;
    if (ref.pages) journalPart += `, ${ref.pages}`;
    parts.push(journalPart);
  }
  if (ref.doi) parts.push(`https://doi.org/${ref.doi}`);
  return parts.join(". ").replace(/\.\./g, ".");
}

/** Harvard: Authors (Year) 'Title', *Journal*, Vol(Issue), pp. Pages. */
function formatHarvard(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) {
    parts.push(ref.year ? `${ref.authors} (${ref.year})` : ref.authors);
  }
  if (ref.title) parts.push(`'${ref.title}'`);
  if (ref.journal) {
    let journalPart = ref.journal;
    const volIssue = [ref.volume, ref.issue ? `(${ref.issue})` : ""].filter(Boolean).join("");
    if (volIssue) journalPart += `, ${volIssue}`;
    if (ref.pages) journalPart += `, pp. ${ref.pages}`;
    parts.push(journalPart);
  }
  if (ref.doi) parts.push(`doi:${ref.doi}`);
  return parts.join(", ").replace(/,\./g, ".");
}

/*
 * The styles below follow each guide's journal-article pattern. Like the three above they write
 * plain text (no italics), and they take the authors as typed: a style that wants another
 * order of names than the one entered does not reorder them.
 */

/** Ends a part with a full stop unless it already ends with one (or with ? or !). */
function stop(s: string): string {
  return /[.?!]$/.test(s) ? s : `${s}.`;
}

/** AMA (11th ed.): Authors. Title. Journal. Year;Vol(Issue):Pages. doi:DOI */
function formatAma(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(stop(ref.authors));
  if (ref.title) parts.push(stop(ref.title));
  if (ref.journal) parts.push(stop(ref.journal));
  let issue = ref.year || "";
  const volIssue = [ref.volume, ref.issue ? `(${ref.issue})` : ""].filter(Boolean).join("");
  if (volIssue) issue += `;${volIssue}`;
  if (ref.pages) issue += `:${ref.pages}`;
  if (issue) parts.push(stop(issue));
  if (ref.doi) parts.push(`doi:${ref.doi}`);
  return parts.join(" ");
}

/** IEEE: Authors, "Title," Journal, vol. V, no. I, pp. P, Year, doi: DOI. */
function formatIeee(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(ref.authors);
  if (ref.title) parts.push(`"${ref.title},"`);
  const rest: string[] = [];
  if (ref.journal) rest.push(ref.journal);
  if (ref.volume) rest.push(`vol. ${ref.volume}`);
  if (ref.issue) rest.push(`no. ${ref.issue}`);
  if (ref.pages) rest.push(`pp. ${ref.pages}`);
  if (ref.year) rest.push(ref.year);
  if (ref.doi) rest.push(`doi: ${ref.doi}`);
  const head = parts.length === 2 ? `${parts[0]}, ${parts[1]}` : parts.join(", ");
  return stop([head, rest.join(", ")].filter(Boolean).join(" "));
}

/** Chicago (17th ed., author-date): Authors. Year. "Title." Journal Vol (Issue): Pages. https://doi.org/DOI. */
function formatChicago(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(stop(ref.authors));
  if (ref.year) parts.push(stop(ref.year));
  if (ref.title) parts.push(`"${stop(ref.title)}"`);
  if (ref.journal) {
    let j = ref.journal;
    if (ref.volume) j += ` ${ref.volume}`;
    if (ref.issue) j += ` (${ref.issue})`;
    if (ref.pages) j += `: ${ref.pages}`;
    parts.push(stop(j));
  }
  if (ref.doi) parts.push(`https://doi.org/${ref.doi}.`);
  return parts.join(" ");
}

/** MLA (9th ed.): Authors. "Title." Journal, vol. V, no. I, Year, pp. P. https://doi.org/DOI. */
function formatMla(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(stop(ref.authors));
  if (ref.title) parts.push(`"${stop(ref.title)}"`);
  const container: string[] = [];
  if (ref.journal) container.push(ref.journal);
  if (ref.volume) container.push(`vol. ${ref.volume}`);
  if (ref.issue) container.push(`no. ${ref.issue}`);
  if (ref.year) container.push(ref.year);
  if (ref.pages) container.push(`pp. ${ref.pages}`);
  if (container.length) parts.push(stop(container.join(", ")));
  if (ref.doi) parts.push(`https://doi.org/${ref.doi}.`);
  return parts.join(" ");
}

/** Nature: Authors. Title. Journal Vol, Pages (Year). */
function formatNature(ref: ReferenceItem): string {
  const parts: string[] = [];
  if (ref.authors) parts.push(stop(ref.authors));
  if (ref.title) parts.push(stop(ref.title));
  let j = ref.journal || "";
  if (ref.volume) j += `${j ? " " : ""}${ref.volume}`;
  if (ref.pages) j += `${j ? ", " : ""}${ref.pages}`;
  if (ref.year) j += `${j ? " " : ""}(${ref.year})`;
  if (j) parts.push(stop(j));
  return parts.join(" ");
}

export async function fetchDoi(doi: string): Promise<Partial<ReferenceItem>> {
  const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//, "").trim();
  const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`DOI not found: ${response.status}`);
  const data = await response.json();
  const item = data.message;

  const authors = (item.author || [])
    .map((a: { family?: string; given?: string }) => `${a.family || ""}${a.given ? ` ${a.given[0]}` : ""}`)
    .join(", ");

  const title = Array.isArray(item.title) ? item.title[0] : item.title || "";
  const journal = Array.isArray(item["container-title"]) ? item["container-title"][0] : item["container-title"] || "";
  const year = item.published?.["date-parts"]?.[0]?.[0]?.toString() || item["published-print"]?.["date-parts"]?.[0]?.[0]?.toString() || "";
  const volume = item.volume || "";
  const issue = item.issue || "";
  const pages = item.page || "";
  const url = item.URL || "";

  return {
    type: "article" as ReferenceType,
    authors,
    title,
    journal,
    year,
    volume,
    issue,
    pages,
    doi: cleanDoi,
    url,
  };
}

export function parseBibtex(text: string): Partial<ReferenceItem>[] {
  const entries: Partial<ReferenceItem>[] = [];
  const entryRegex = /@(\w+)\s*\{[^,]*,([\s\S]*?)(?=\n@|\n*$)/g;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(text)) !== null) {
    const entryType = match[1].toLowerCase();
    const body = match[2];
    const fields: Record<string, string> = {};

    const fieldRegex = /(\w+)\s*=\s*[{"]([^}"]*)[}"]/g;
    let fieldMatch: RegExpExecArray | null;
    while ((fieldMatch = fieldRegex.exec(body)) !== null) {
      fields[fieldMatch[1].toLowerCase()] = fieldMatch[2].trim();
    }

    const typeMap: Record<string, ReferenceType> = {
      article: "article",
      book: "book",
      inbook: "chapter",
      incollection: "chapter",
      inproceedings: "conference",
      conference: "conference",
      phdthesis: "thesis",
      mastersthesis: "thesis",
      techreport: "report",
      misc: "other",
    };

    entries.push({
      type: typeMap[entryType] || "other",
      authors: fields.author?.replace(/ and /g, ", ") || "",
      title: fields.title || "",
      journal: fields.journal || fields.booktitle || "",
      year: fields.year || "",
      volume: fields.volume || "",
      issue: fields.number || "",
      pages: fields.pages?.replace("--", "–") || "",
      doi: fields.doi || "",
      url: fields.url || "",
    });
  }

  return entries;
}

export function parseRis(text: string): Partial<ReferenceItem>[] {
  const entries: Partial<ReferenceItem>[] = [];
  const blocks = text.split(/^ER\s*-/m).filter((b) => b.trim());

  for (const block of blocks) {
    const fields: Record<string, string[]> = {};
    const lines = block.split("\n");

    for (const line of lines) {
      const m = line.match(/^([A-Z][A-Z0-9])\s+-\s+(.*)/);
      if (m) {
        const tag = m[1];
        const val = m[2].trim();
        if (!fields[tag]) fields[tag] = [];
        fields[tag].push(val);
      }
    }

    if (Object.keys(fields).length === 0) continue;

    const typeMap: Record<string, ReferenceType> = {
      JOUR: "article",
      BOOK: "book",
      CHAP: "chapter",
      CONF: "conference",
      THES: "thesis",
      RPRT: "report",
      ELEC: "web",
    };
    const risType = fields.TY?.[0] || "";

    entries.push({
      type: typeMap[risType] || "other",
      authors: (fields.AU || fields.A1 || []).join(", "),
      title: (fields.TI || fields.T1 || [""])[0],
      journal: (fields.JO || fields.JF || fields.T2 || [""])[0],
      year: (fields.PY || fields.Y1 || [""])[0]?.substring(0, 4) || "",
      volume: (fields.VL || [""])[0],
      issue: (fields.IS || [""])[0],
      pages: [fields.SP?.[0], fields.EP?.[0]].filter(Boolean).join("–"),
      doi: (fields.DO || [""])[0],
      url: (fields.UR || [""])[0],
    });
  }

  return entries;
}

export function parseZoteroClipboard(text: string): Partial<ReferenceItem>[] {
  // Zotero clipboard typically pastes as formatted citations, one per line
  // We treat each non-empty line as a raw citation text
  const lines = text.split("\n").filter((l) => l.trim());
  return lines.map((line) => ({
    type: "other" as ReferenceType,
    text: line.trim(),
  }));
}

export function createReferenceFromPartial(
  partial: Partial<ReferenceItem>,
  order: number,
): ReferenceItem {
  return {
    id: generateId(),
    type: partial.type || "other",
    authors: partial.authors || "",
    title: partial.title || "",
    journal: partial.journal || "",
    year: partial.year || "",
    volume: partial.volume || "",
    issue: partial.issue || "",
    pages: partial.pages || "",
    doi: partial.doi || "",
    url: partial.url || "",
    text: partial.text || "",
    order,
  };
}
