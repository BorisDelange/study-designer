import type JSZip from "jszip";
import type { Authored } from "@/lib/user-profile";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { AUTHOR_LIBRARY_FORMAT, parseAuthorLibraryFile, parseDirectoryOrganizations } from "./author-library";
import { readCostTableFolder, COST_TABLE_FILE } from "./cost-references";
import { readOrganizations } from "./organization-library";
import { parseBadgeCategories } from "./badge-categories";
import { parseLinkrPresetFiles, parsePresetJson, PresetImportError, readZipTextFiles } from "./linkr-preset-io";
import { ENTITY_MANIFEST, LEGACY_MANIFEST } from "./linkr-format";
import { isLegacyStudyFile } from "./legacy-import";
import { importProjectsJson, ProtocolFileError } from "./persistence";
import { PROTOCOL_FILE, readProtocolFolder } from "./protocol-backup";
import { inspectDocx } from "./template-inspect";
import { newTemplate, readTemplateLibrary, TEMPLATE_LIBRARY_FORMAT, type DocxTemplate } from "./template-library";
import { readTemplateFolder, TEMPLATE_STRUCTURE_FILE, wordTemplatesAsTemplate } from "./protocol-template-library";
import { loadZip, ZipLimitError } from "./zip-guard";
import {
  ARCHIVE_FORMAT,
  ARCHIVE_MANIFEST,
  ARCHIVE_VERSION,
  ArchiveError,
  archivedCostTable,
  archivedTemplate,
  emptyContents,
  totalCount,
  type ArchiveContents,
  type ArchiveManifest,
  type ArchiveManifestEntry,
  type ArchiveProblem,
} from "./archive";
import type { HeldAttachmentIds } from "./protocol-shape";
import type { StudyProtocol } from "./types";

/**
 * Reading a file picked on the versioning page's Import tab (`readImportFile`): the archive of
 * everything (`archive.ts`), or a file one of the app's pages writes. Each element is read by its
 * own page's parser.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * The archive manifest, checked: our format, a version this Study Designer knows.
 * Throws `unrecognized` for another file, `too-new` for a later format version,
 * `invalid` for a malformed manifest.
 */
export function parseArchiveManifest(raw: unknown): ArchiveManifest {
  if (!isObj(raw) || raw.format !== ARCHIVE_FORMAT) throw new ArchiveError("unrecognized");
  const version = raw.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) throw new ArchiveError("invalid");
  if (version > ARCHIVE_VERSION) throw new ArchiveError("too-new", String(version));
  const contents = isObj(raw.contents) ? raw.contents : {};
  const entries = (list: unknown): ArchiveManifestEntry[] =>
    (Array.isArray(list) ? list : [])
      .filter(isObj)
      .map((e) => ({ name: str(e.name), lineageId: str(e.lineageId), path: str(e.path) }))
      .filter((e) => e.path !== "");
  return {
    format: ARCHIVE_FORMAT,
    version,
    createdAt: str(raw.createdAt),
    appVersion: str(raw.appVersion),
    contents: {
      protocols: entries(contents.protocols),
      authors: entries(contents.authors),
      // Absent from an archive written before organisations were in it.
      organizations: entries(contents.organizations),
      templates: entries(contents.templates),
      schemas: entries(contents.schemas),
      costReferences: entries(contents.costReferences),
      // Absent from an archive written before categories were in it.
      badgeCategories: entries(contents.badgeCategories),
    },
  };
}

/**
 * Protocols of a backup file, checked and migrated as the dashboard's import reads them
 * (`importProjectsJson`: anything that is not a protocol dropped, ids minted where missing or
 * taken). A file of the previous Study Designer is converted too, its added labels in `lang`.
 */
function protocolParser(lang: string): (text: string) => StudyProtocol[] {
  const labels = getStudyDesignerLabels(lang === "en" ? "en" : "fr");
  return (text) => importProjectsJson(text, (key) => labels[key] ?? key);
}

/** The protocols of a backup in the ZIP, with their attachments; a file it lacks is a problem. */
async function readZippedProtocols(zip: JSZip, path: string, lang: string, into: ImportedFile, held: HeldAttachmentIds): Promise<void> {
  const read = await readProtocolFolder(zip, path, protocolParser(lang), held);
  into.contents.protocols.push(...read.projects);
  for (const [id, data] of read.files) into.attachmentFiles.set(id, data);
  for (const name of read.missing) into.problems.push({ kind: "protocols", name, problem: "missing" });
}

/** Word templates that the export can fill; the others are reported. */
function checkTemplates(templates: DocxTemplate[], problems: ArchiveProblem[]): DocxTemplate[] {
  return templates.filter((t) => {
    const inspection = inspectDocx(t.data);
    if (inspection.ok) return true;
    problems.push({ kind: "templates", name: t.name, problem: inspection.reason === "bad-placeholders" ? "bad-placeholders" : "unreadable" });
    return false;
  });
}

/**
 * Word templates of before (an archive of version 2, the Word library, a `.docx`), as one
 * protocol template holding them: a copy of the default template, as the Templates page
 * moves them on its first visit.
 */
function wordTemplatesInto(into: ImportedFile, docx: DocxTemplate[], now: Date): void {
  const labels = { fr: getStudyDesignerLabels("fr")["sd.ptpl.importedWord"], en: getStudyDesignerLabels("en")["sd.ptpl.importedWord"] };
  const entry = wordTemplatesAsTemplate(docx, labels, now);
  if (!entry) return;
  into.contents.templates.push(archivedTemplate(entry));
  for (const d of docx) into.templateFiles.set(d.id, d.data);
}

async function readArchive(zip: JSZip, manifest: ArchiveManifest, now: Date, lang: string, held: HeldAttachmentIds): Promise<ImportedFile> {
  const result: ImportedFile = { source: "archive", contents: emptyContents(), problems: [], attachmentFiles: new Map(), templateFiles: new Map(), createdAt: manifest.createdAt, appVersion: manifest.appVersion };
  const { contents, problems } = result;

  for (const entry of manifest.contents.protocols) {
    if (!zip.file(entry.path)) {
      problems.push({ kind: "protocols", name: entry.name || entry.path, problem: "missing" });
      continue;
    }
    try {
      await readZippedProtocols(zip, entry.path, lang, result, held);
    } catch (err) {
      const tooNew = err instanceof ProtocolFileError && err.code === "too-new";
      problems.push({ kind: "protocols", name: entry.name || entry.path, problem: tooNew ? "too-new" : "unreadable" });
    }
  }

  for (const entry of manifest.contents.authors) {
    const file = zip.file(entry.path);
    if (!file) {
      problems.push({ kind: "authors", name: entry.name || entry.path, problem: "missing" });
      continue;
    }
    try {
      contents.authors.push(...parseAuthorLibraryFile(await file.async("string"), now));
    } catch {
      problems.push({ kind: "authors", name: entry.name || entry.path, problem: "unreadable" });
    }
  }
  for (const entry of manifest.contents.organizations) {
    const file = zip.file(entry.path);
    if (!file) {
      problems.push({ kind: "organizations", name: entry.name || entry.path, problem: "missing" });
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(await file.async("string"));
      const read = readOrganizations(isObj(parsed) ? parsed.organizations : parsed, now);
      if (!read.length) throw new Error("no organization");
      contents.organizations.push(...read);
    } catch {
      problems.push({ kind: "organizations", name: entry.name || entry.path, problem: "unreadable" });
    }
  }

  if (manifest.version < 3) {
    // Version 2: the Word library, whose own manifest is the authority on its files.
    try {
      const { templates, missing } = await readTemplateLibrary(zip, { now, root: "templates/" });
      for (const name of missing) problems.push({ kind: "templates", name, problem: "missing" });
      wordTemplatesInto(result, checkTemplates(templates, problems), now);
    } catch {
      problems.push({ kind: "templates", name: "templates/", problem: "unreadable" });
    }
  } else {
    for (const entry of manifest.contents.templates) {
      const folder = entry.path.endsWith("/") ? entry.path : `${entry.path}/`;
      const read = await readTemplateFolder(zip, folder, held);
      if (!read) {
        problems.push({ kind: "templates", name: entry.name || entry.path, problem: zip.file(`${folder}${TEMPLATE_STRUCTURE_FILE}`) ? "unreadable" : "missing" });
        continue;
      }
      contents.templates.push(archivedTemplate(read.entry));
      for (const [id, data] of read.files) result.templateFiles.set(id, data);
      for (const [id, data] of read.attachmentFiles) result.attachmentFiles.set(id, data);
    }
  }

  for (const entry of manifest.contents.schemas) {
    const folder = entry.path.endsWith("/") ? entry.path : `${entry.path}/`;
    const files: Record<string, string> = {};
    for (const f of Object.values(zip.files)) {
      if (!f.dir && f.name.startsWith(folder)) files[f.name.slice(folder.length)] = await f.async("string");
    }
    if (!Object.keys(files).length) {
      problems.push({ kind: "schemas", name: entry.name || entry.path, problem: "missing" });
      continue;
    }
    try {
      contents.schemas.push(parseLinkrPresetFiles(files, lang).preset);
    } catch (err) {
      const tooNew = err instanceof PresetImportError && err.code === "too-new";
      problems.push({ kind: "schemas", name: entry.name || entry.path, problem: tooNew ? "too-new" : "unreadable" });
    }
  }

  for (const entry of manifest.contents.costReferences) {
    const folder = entry.path.endsWith("/") ? entry.path : `${entry.path}/`;
    const read = zip.file(`${folder}${COST_TABLE_FILE}`) ? await readCostTableFolder(zip, folder, held) : null;
    if (read) {
      contents.costReferences.push(archivedCostTable(read.entry));
      for (const [id, data] of read.attachmentFiles) result.attachmentFiles.set(id, data);
    } else problems.push({ kind: "costReferences", name: entry.name || entry.path, problem: zip.file(`${folder}${COST_TABLE_FILE}`) ? "unreadable" : "missing" });
  }

  // The categories the manifest lists, from their one file.
  const categoryEntries = manifest.contents.badgeCategories;
  for (const path of new Set(categoryEntries.map((e) => e.path))) {
    const listed = categoryEntries.filter((e) => e.path === path);
    const file = zip.file(path);
    if (!file) {
      for (const e of listed) problems.push({ kind: "badgeCategories", name: e.name || path, problem: "missing" });
      continue;
    }
    const wanted = new Set(listed.map((e) => e.lineageId));
    const categories = parseBadgeCategories(await file.async("string")).filter((c) => wanted.has(c.id));
    if (!categories.length) problems.push({ kind: "badgeCategories", name: path, problem: "unreadable" });
    contents.badgeCategories.push(...categories);
  }

  return result;
}

/** Which kind of file was read. */
export type ImportSource = "archive" | "protocols" | "authors" | "templates" | "schema";

export interface ImportedFile {
  source: ImportSource;
  contents: ArchiveContents;
  problems: ArchiveProblem[];
  /** The bytes of the protocols' attachments, by attachment id. */
  attachmentFiles: Map<string, Uint8Array>;
  /** The Word files of the templates' exports, by export id. */
  templateFiles: Map<string, ArrayBuffer>;
  /** For an archive: when, and by which Study Designer version, it was written. */
  createdAt?: string;
  appVersion?: string;
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

async function readJsonFile(text: string, name: string, now: Date, lang: string): Promise<ImportedFile> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ArchiveError("unrecognized");
  }
  const contents = emptyContents();
  if (isObj(parsed) && parsed.format === AUTHOR_LIBRARY_FORMAT) {
    contents.authors = parseAuthorLibraryFile(text, now);
    contents.organizations = parseDirectoryOrganizations(text, now);
    return { source: "authors", contents, problems: [], attachmentFiles: new Map(), templateFiles: new Map() };
  }
  if (Array.isArray(parsed) || (isObj(parsed) && Array.isArray(parsed.projects)) || isLegacyStudyFile(parsed)) {
    try {
      contents.protocols = protocolParser(lang)(text);
    } catch (err) {
      if (err instanceof ProtocolFileError && err.code === "too-new") throw new ArchiveError("too-new", err.detail);
      throw new ArchiveError("unrecognized");
    }
    return { source: "protocols", contents, problems: [], attachmentFiles: new Map(), templateFiles: new Map() };
  }
  if (isObj(parsed) && parsed.format === ARCHIVE_FORMAT) {
    // The manifest alone, taken out of its archive: its files are not here.
    parseArchiveManifest(parsed);
    throw new ArchiveError("unrecognized");
  }
  try {
    contents.schemas = [parsePresetJson(text, name, lang).preset];
  } catch (err) {
    if (err instanceof PresetImportError && err.code === "too-new") throw new ArchiveError("too-new", err.detail);
    throw new ArchiveError("unrecognized");
  }
  return { source: "schema", contents, problems: [], attachmentFiles: new Map(), templateFiles: new Map() };
}

async function readZipFile(data: ArrayBuffer, name: string, now: Date, lang: string, authored: Authored | undefined, held: HeldAttachmentIds): Promise<ImportedFile> {
  let zip: JSZip;
  try {
    zip = await loadZip(data);
  } catch (err) {
    throw new ArchiveError(err instanceof ZipLimitError ? "too-large" : "unrecognized");
  }
  const contents = emptyContents();
  const problems: ArchiveProblem[] = [];

  // A Word document is itself a ZIP: one Word template, into a protocol template of its own.
  if (zip.file("word/document.xml")) {
    const result: ImportedFile = { source: "templates", contents, problems, attachmentFiles: new Map(), templateFiles: new Map() };
    wordTemplatesInto(result, checkTemplates([newTemplate(data, name, { now, authored })], problems), now);
    return result;
  }

  // A protocol template, as the Templates page exports it (its folder at the root).
  if (zip.file(TEMPLATE_STRUCTURE_FILE)) {
    const read = await readTemplateFolder(zip, "", held);
    if (!read) throw new ArchiveError("unrecognized");
    contents.templates = [archivedTemplate(read.entry)];
    return { source: "templates", contents, problems, attachmentFiles: read.attachmentFiles, templateFiles: read.files };
  }

  // A protocol's backup: the protocol and its attachments.
  if (zip.file(PROTOCOL_FILE)) {
    const result: ImportedFile = { source: "protocols", contents, problems, attachmentFiles: new Map(), templateFiles: new Map() };
    try {
      await readZippedProtocols(zip, PROTOCOL_FILE, lang, result, held);
    } catch (err) {
      if (err instanceof ProtocolFileError && err.code === "too-new") throw new ArchiveError("too-new", err.detail);
      throw new ArchiveError("unrecognized");
    }
    return result;
  }

  const manifestFile = zip.file(ARCHIVE_MANIFEST);
  let manifest: unknown;
  if (manifestFile) {
    try {
      manifest = JSON.parse(await manifestFile.async("string"));
    } catch {
      manifest = undefined;
    }
  }
  if (isObj(manifest) && manifest.format === ARCHIVE_FORMAT) {
    return readArchive(zip, parseArchiveManifest(manifest), now, lang, held);
  }

  // A Linkr schema preset (its folder zipped, or a forge's download of it).
  const presetManifests = [ENTITY_MANIFEST, LEGACY_MANIFEST["schema-preset"]];
  const isPresetManifest = (path: string) => {
    const parts = path.split("/");
    return parts.length <= 2 && presetManifests.includes(parts[parts.length - 1]);
  };
  if (Object.keys(zip.files).some(isPresetManifest)) {
    const textFiles = await readZipTextFiles(data);
    try {
      contents.schemas = [parseLinkrPresetFiles(textFiles, lang).preset];
    } catch (err) {
      if (err instanceof PresetImportError && err.code === "too-new") throw new ArchiveError("too-new", err.detail);
      throw new ArchiveError("unrecognized");
    }
    return { source: "schema", contents, problems, attachmentFiles: new Map(), templateFiles: new Map() };
  }

  // The Word library of before, or a plain ZIP of Word documents.
  const isLibrary = isObj(manifest) && manifest.format === TEMPLATE_LIBRARY_FORMAT;
  const { templates, missing } = await readTemplateLibrary(zip, { now, loose: true });
  if (!isLibrary && templates.length === 0) throw new ArchiveError("unrecognized");
  for (const m of missing) problems.push({ kind: "templates", name: m, problem: "missing" });
  const result: ImportedFile = { source: "templates", contents, problems, attachmentFiles: new Map(), templateFiles: new Map() };
  wordTemplatesInto(result, checkTemplates(templates, problems), now);
  return result;
}

/**
 * Reads a file picked on the versioning page's Import tab: the archive, or a file
 * another page writes (a protocol backup, the author directory, the templates
 * library, a Word document, a schema). Throws an `ArchiveError` when there is nothing
 * to import; an element that cannot be read is a `problem`, the others are kept.
 * `authored` signs a lone Word document, as the templates page does. `held`: the attachment ids
 * this browser already keeps; a protocol's attachment of one of them is read under a new id
 * (`readProtocolFolder`).
 */
export async function readImportFile(
  file: { name: string; data: ArrayBuffer },
  options: { lang: string; now?: Date; authored?: Authored; held?: HeldAttachmentIds },
): Promise<ImportedFile> {
  const { lang, now = new Date(), authored, held = new Set<string>() } = options;
  const result = isZipBytes(new Uint8Array(file.data, 0, Math.min(4, file.data.byteLength)))
    ? await readZipFile(file.data, file.name, now, lang, authored, held)
    : await readJsonFile(new TextDecoder().decode(file.data), file.name, now, lang);
  if (totalCount(result.contents) === 0 && result.problems.length === 0) throw new ArchiveError("empty");
  return result;
}
