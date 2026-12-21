import type { ProtocolAttachment, SectionId, StudyProtocol } from "./types";
import { pageFields, protocolTemplate } from "./protocol-template";

/**
 * Files attached to a protocol, as Linkr's README attachments: a Markdown text names one
 * `attachments/<fileName>` (an image with `![…](…)`, any other file with a link), and the
 * app shows it from the bytes kept in this browser. The protocol holds each file's details
 * (`ProtocolAttachment`); the bytes live in IndexedDB (`attachment-store.ts`), under the
 * attachment's id. Pure: the store and the screens use these.
 */

/** The folder a Markdown text names attachments in, and their folder in a backup ZIP. */
export const ATTACHMENTS_FOLDER = "attachments/";

/** The attachments of a protocol (none on one saved before attachments). */
export function protocolAttachments(protocol: Pick<StudyProtocol, "attachments"> | null | undefined): ProtocolAttachment[] {
  return protocol?.attachments ?? [];
}

function splitExtension(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return [name, ""];
  return [name.slice(0, dot), name.slice(dot).toLowerCase()];
}

/**
 * A file's name made safe for a Markdown link and a ZIP path, unique among `taken`
 * (case aside): spaces become dashes, anything but letters, digits, `.`, `_` and `-`
 * is dropped, and `-2`, `-3`… goes before the extension when the name is taken.
 */
export function attachmentFileName(name: string, taken: readonly string[]): string {
  // A path's folders are dropped: only the file's own name counts.
  const base = name.normalize("NFC").split(/[\\/]/).pop() ?? "";
  const [rawStem, rawExt] = splitExtension(base.trim());
  const clean = (s: string) =>
    s
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}._-]/gu, "")
      .replace(/-{2,}/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "");
  const stem = clean(rawStem) || "file";
  const ext = clean(rawExt.slice(1)) ? `.${clean(rawExt.slice(1))}` : "";
  const used = new Set(taken.map((t) => t.toLowerCase()));
  let candidate = `${stem}${ext}`;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${stem}-${i}${ext}`;
  return candidate;
}

/** A new attachment's details, its name made unique among the protocol's. */
export function newAttachment(
  file: { name: string; type: string; size: number },
  existing: readonly ProtocolAttachment[],
  id: string,
  now = new Date(),
): ProtocolAttachment {
  return {
    id,
    fileName: attachmentFileName(file.name, existing.map((a) => a.fileName)),
    mimeType: file.type || mimeTypeFromName(file.name),
    size: file.size,
    description: "",
    createdAt: now.toISOString(),
  };
}

const MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".json": "application/json",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".zip": "application/zip",
};

/** A file's type from its extension, for a file the browser or a ZIP gives none. */
export function mimeTypeFromName(name: string): string {
  return MIME_BY_EXTENSION[splitExtension(name.toLowerCase())[1]] ?? "application/octet-stream";
}

export function isImageAttachment(a: Pick<ProtocolAttachment, "mimeType">): boolean {
  return a.mimeType.startsWith("image/");
}

/** Whether a browser shows the file in a tab (else a link downloads it). */
export function opensInBrowser(a: Pick<ProtocolAttachment, "mimeType">): boolean {
  return isImageAttachment(a) || a.mimeType === "application/pdf" || a.mimeType.startsWith("text/");
}

/** How a Markdown text names the file: an image shown in place, any other file as a link. */
export function attachmentMarkdown(a: Pick<ProtocolAttachment, "fileName" | "mimeType">): string {
  const path = `${ATTACHMENTS_FOLDER}${a.fileName}`;
  if (isImageAttachment(a)) return `![${splitExtension(a.fileName)[0].replace(/[-_]+/g, " ")}](${path})`;
  return `[${a.fileName}](${path})`;
}

/**
 * The attachment a link or an image of a Markdown text names, or null for any other
 * address. The Markdown parser percent-encodes a name with accents; it is decoded.
 */
export function attachmentNameFromUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const path = url.startsWith("./") ? url.slice(2) : url;
  if (!path.startsWith(ATTACHMENTS_FOLDER)) return null;
  const name = path.slice(ATTACHMENTS_FOLDER.length);
  if (!name || name.includes("/")) return null;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** A size in bytes as people read it. */
export function formatFileSize(bytes: number, locale = "fr"): string {
  const units = locale === "en" ? ["B", "KB", "MB", "GB"] : ["o", "Ko", "Mo", "Go"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${value.toLocaleString(locale === "en" ? "en" : "fr", { maximumFractionDigits: digits })} ${units[unit]}`;
}

/** The protocol's fields that hold text, and the section each is edited in. */
const TEXT_FIELDS: [keyof StudyProtocol, SectionId][] = [
  ["readme", "summary"],
  ["generalInfo", "general-info"],
  ["context", "context"],
  ["objectives", "objectives"],
  ["dataSources", "data-sources"],
  ["conceptSets", "concept-sets"],
  ["criteria", "criteria"],
  ["variables", "variables"],
  ["anchors", "variables"],
  ["dataCollection", "data-collection"],
  ["sampleSize", "sample-size"],
  ["missingData", "missing-data"],
  ["analysis", "analysis"],
  ["timeline", "timeline"],
  ["regulatory", "regulatory"],
  ["references", "references"],
];

/** The sections whose text shows or links the file, in sidebar order, each once. */
export function attachmentUsage(protocol: StudyProtocol, fileName: string): string[] {
  const plain = `${ATTACHMENTS_FOLDER}${fileName}`;
  const encoded = `${ATTACHMENTS_FOLDER}${encodeURI(fileName)}`;
  const cites = (value: unknown) => {
    const text = JSON.stringify(value);
    return text.includes(plain) || text.includes(encoded);
  };
  const out: string[] = [];
  for (const [field, section] of TEXT_FIELDS) {
    const value = protocol[field];
    if (value === undefined || out.includes(section)) continue;
    if (cites(value)) out.push(section);
  }
  // The template's own pages: their fields' values, a Markdown text citing it or an expected
  // file given as it.
  const attachment = protocolAttachments(protocol).find((a) => a.fileName === fileName);
  const holds = (v: unknown) => cites(v) || (!!attachment && JSON.stringify(v).includes(`"id":"${attachment.id}"`));
  const pages = protocolTemplate(protocol).sections;
  for (const page of pages) {
    if (page.kind !== "fields") continue;
    const values = pageFields(page).map((f) => protocol.fields?.[f.id]);
    if (values.some((v) => v !== undefined && holds(v))) out.push(page.id);
  }
  // A text written in each language (`protocol-texts.ts`): the language the page does not show may
  // be the one citing it.
  for (const texts of Object.values(protocol.texts ?? {})) {
    for (const [key, value] of Object.entries(texts ?? {})) {
      if (!cites(value)) continue;
      const section = textSection(key, pages);
      if (section && !out.includes(section)) out.push(section);
    }
  }
  return out;
}

/** The page a text of `texts` is edited on, from its key (`context.content`, `fields.<id>…`, `budget.<line>.note`). */
function textSection(key: string, pages: ReturnType<typeof protocolTemplate>["sections"]): string | undefined {
  const [head, id] = key.split(".");
  const pageWith = (match: (f: ReturnType<typeof pageFields>[number]) => boolean) => pages.find((p) => p.kind === "fields" && pageFields(p).some(match))?.id;
  if (head === "fields") return pageWith((f) => f.id === id);
  if (head === "budget") return pageWith((f) => f.type === "block" && f.block === "budget");
  if (head === "tasks") return "summary";
  return TEXT_FIELDS.find(([field]) => field === head)?.[1];
}

/** Every attachment id these protocols hold: the bytes to keep. */
export function attachmentIds(projects: readonly StudyProtocol[]): Set<string> {
  const ids = new Set<string>();
  for (const p of projects) for (const a of protocolAttachments(p)) ids.add(a.id);
  return ids;
}

/**
 * The attachments no protocol holds any more after a change (an attachment or a protocol
 * deleted, a protocol replaced by an import): their bytes can go. Only ids held before
 * are considered, so bytes another tab has just written are never touched.
 */
export function releasedAttachmentIds(before: readonly StudyProtocol[], after: readonly StudyProtocol[]): string[] {
  const kept = attachmentIds(after);
  return [...attachmentIds(before)].filter((id) => !kept.has(id));
}
