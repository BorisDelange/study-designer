import JSZip from "jszip";
import type { Authored } from "@/lib/user-profile";
import { APP_VERSION } from "@/lib/version";
import { getStudyDesignerLabels } from "@/lib/i18n";
import {
  AUTHOR_LIBRARY_FORMAT,
  exportAuthorLibrary,
  libraryAuthorName,
  parseAuthorLibraryFile,
  parseDirectoryOrganizations,
  type LibraryAuthor,
} from "./author-library";
import { fileSlug } from "./backup";
import { costTableName, costTableSlug, readCostTableFolder, writeCostTableFolder, COST_TABLE_FILE, type LibraryCostTable } from "./cost-references";
import { organizationName, readOrganizations, serializeOrganizationLibrary, type Organization } from "./organization-library";
import { categoryBothNames, parseBadgeCategories, serializeBadgeCategories, type BadgeCategory } from "./badge-categories";
import { generateId } from "./defaults";
import { linkrPresetFiles, parseLinkrPresetFiles, parsePresetJson, PresetImportError, readZipTextFiles } from "./linkr-preset-io";
import { ENTITY_MANIFEST, LEGACY_MANIFEST } from "./linkr-format";
import { isLegacyStudyFile } from "./legacy-import";
import { importProjectsJson } from "./persistence";
import { PROTOCOL_FILE, readProtocolFolder, writeProtocolFolder, type AttachmentBytes } from "./protocol-backup";
import { projectDisplayName } from "./project-names";
import { inspectDocx } from "./template-inspect";
import { newTemplate, readTemplateLibrary, TEMPLATE_LIBRARY_FORMAT, type DocxTemplate } from "./template-library";
import { localizedText } from "./protocol-template";
import { readTemplateFolder, TEMPLATE_STRUCTURE_FILE, templateSlug, wordTemplatesAsTemplate, writeTemplateFolder, type LibraryTemplate } from "./protocol-template-library";
import type { SchemaPresetSaved, StudyProtocol } from "./types";

/**
 * The archive of everything: one ZIP the versioning page writes and reads back.
 *
 *   manifest.json                 format, version, createdAt, appVersion, and what the
 *                                 archive holds (kind → name, lineage, path)
 *   protocols/<acronym>/          one protocol backup each, as the dashboard's Import reads
 *     protocol.json                 it zipped: the protocol, and its attached files in
 *     attachments/<file>            `attachments/` (`protocol-backup.ts`). Version 1 had
 *                                   `protocols/<acronym>.json` alone, still read
 *   authors/<name>.json           one author directory file each (a single entry), the
 *                                 authors page reads it
 *   organizations/<name>.json     one organisation each, in its stored format (`{ version,
 *                                 organizations: [it] }`); absent from older archives, and
 *                                 left aside by an older Study Designer
 *   templates/<slug>/             one protocol template each, as the Templates page exports it
 *     entity.json, template.json    (`protocol-template-library.ts`): its entity file, its
 *     exports/<id>.docx             structure and versions, its Word files. Version 2 held the
 *                                   Word template library (`templates/manifest.json` and the
 *                                   `.docx` files), still read: into a template holding them
 *   cost-references/<slug>/       one cost reference table each, as its page exports it
 *     entity.json, cost-table.json  (`cost-references.ts`); absent from older archives
 *   schemas/<entityId>/…          one Linkr schema preset folder each (`entity.json`,
 *                                 `mapping.json`, `schema.ddl`), as the Schemas section
 *                                 and Linkr read it
 *   settings/badge-categories.json  the badge categories picked, in their stored format
 *                                 (Settings > Badges), one file for all
 *
 * Every element is in the file format its own page already reads, so the archive is read
 * back with the same parsers, and a file taken out of it imports on its own page.
 * Vocabularies are left out: they can weigh hundreds of megabytes, and are downloaded
 * again from their source.
 */

export const ARCHIVE_FORMAT = "study-designer-archive";
/** Bump when an older Study Designer would misread an archive; it then refuses it. */
export const ARCHIVE_VERSION = 3;
export const ARCHIVE_MANIFEST = "manifest.json";

export const ARCHIVE_KINDS = ["protocols", "authors", "organizations", "templates", "schemas", "costReferences", "badgeCategories"] as const;
export type ArchiveKind = (typeof ARCHIVE_KINDS)[number];

/** A protocol template in the archive: the library's entry, keyed by its local id. */
export type ArchivedTemplate = LibraryTemplate & { id: string };

export function archivedTemplate(entry: LibraryTemplate): ArchivedTemplate {
  return { ...entry, id: entry.template.id };
}

/** A cost table in the archive: the library's entry, keyed by its local id. */
export type ArchivedCostTable = LibraryCostTable & { id: string };

export function archivedCostTable(entry: LibraryCostTable): ArchivedCostTable {
  return { ...entry, id: entry.table.id };
}

/** Elements of each kind: what is exported, or what a file holds. */
export interface ArchiveContents {
  protocols: StudyProtocol[];
  authors: LibraryAuthor[];
  organizations: Organization[];
  templates: ArchivedTemplate[];
  schemas: SchemaPresetSaved[];
  costReferences: ArchivedCostTable[];
  badgeCategories: BadgeCategory[];
}

/** Where the badge categories go in the archive. */
export const BADGE_CATEGORIES_PATH = "settings/badge-categories.json";

export interface ArchiveManifestEntry {
  name: string;
  lineageId: string;
  /** A file, or for a schema its folder (ending with `/`). */
  path: string;
}

export interface ArchiveManifest {
  format: typeof ARCHIVE_FORMAT;
  version: number;
  createdAt: string;
  /** The Study Designer version that wrote it. */
  appVersion: string;
  contents: Record<ArchiveKind, ArchiveManifestEntry[]>;
}

export type ArchiveErrorCode =
  | "unrecognized" // not a file Study Designer reads here
  | "invalid" // an archive manifest, but malformed
  | "too-new" // written by a later Study Designer, in a format version this one does not know
  | "empty"; // nothing to import in it

/** Why a file cannot be imported at all. */
export class ArchiveError extends Error {
  readonly code: ArchiveErrorCode;
  /** For `too-new`: the format version found. */
  readonly detail?: string;

  constructor(code: ArchiveErrorCode, detail?: string) {
    super(code);
    this.name = "ArchiveError";
    this.code = code;
    this.detail = detail;
  }
}

/** One element of a file that could not be read; the others are still imported. */
export interface ArchiveProblem {
  kind: ArchiveKind;
  name: string;
  problem: "missing" | "unreadable" | "bad-placeholders" | "too-new";
}

export function emptyContents(): ArchiveContents {
  return { protocols: [], authors: [], organizations: [], templates: [], schemas: [], costReferences: [], badgeCategories: [] };
}

/** The archive's file name, dated so successive archives don't overwrite each other. */
export function archiveFileName(now = new Date()): string {
  return `study-designer-archive-${now.toISOString().slice(0, 10)}.zip`;
}

// ── Names, keys, selection ──

type Item<K extends ArchiveKind> = ArchiveContents[K][number];

/** What the user reads for an element. */
export function archiveItemName(kind: ArchiveKind, item: Item<ArchiveKind>, untitled: string): string {
  switch (kind) {
    case "protocols":
      return projectDisplayName(item as StudyProtocol, untitled);
    case "authors":
      return libraryAuthorName(item as LibraryAuthor) || (item as LibraryAuthor).email || untitled;
    case "organizations":
      return organizationName(item as Organization, "fr") || untitled;
    case "templates":
      return localizedText((item as ArchivedTemplate).template.name, "fr") || untitled;
    case "schemas":
      return (item as SchemaPresetSaved).label || untitled;
    case "costReferences":
      return costTableName((item as ArchivedCostTable).table, "fr") || untitled;
    case "badgeCategories":
      return categoryBothNames(item as BadgeCategory) || untitled;
  }
}

/** The element's key in a selection: its local id. */
export function archiveItemKey(item: { id: string }): string {
  return item.id;
}

/** For each kind, the keys of the elements picked. */
export type ArchiveSelection = Record<ArchiveKind, string[]>;

/** Everything picked: the default, as on Linkr's export. */
export function selectAll(contents: ArchiveContents): ArchiveSelection {
  return {
    protocols: contents.protocols.map(archiveItemKey),
    authors: contents.authors.map(archiveItemKey),
    organizations: contents.organizations.map(archiveItemKey),
    templates: contents.templates.map(archiveItemKey),
    schemas: contents.schemas.map(archiveItemKey),
    costReferences: contents.costReferences.map(archiveItemKey),
    badgeCategories: contents.badgeCategories.map(archiveItemKey),
  };
}

/** Only the elements picked, in their order. */
export function selectContents(contents: ArchiveContents, selection: ArchiveSelection): ArchiveContents {
  const keep = <T extends { id: string }>(items: T[], keys: string[]) => {
    const wanted = new Set(keys);
    return items.filter((i) => wanted.has(archiveItemKey(i)));
  };
  return {
    protocols: keep(contents.protocols, selection.protocols),
    authors: keep(contents.authors, selection.authors),
    organizations: keep(contents.organizations, selection.organizations),
    templates: keep(contents.templates, selection.templates),
    schemas: keep(contents.schemas, selection.schemas),
    costReferences: keep(contents.costReferences, selection.costReferences),
    badgeCategories: keep(contents.badgeCategories, selection.badgeCategories),
  };
}

export function countContents(contents: ArchiveContents): Record<ArchiveKind, number> {
  return {
    protocols: contents.protocols.length,
    authors: contents.authors.length,
    organizations: contents.organizations.length,
    templates: contents.templates.length,
    schemas: contents.schemas.length,
    costReferences: contents.costReferences.length,
    badgeCategories: contents.badgeCategories.length,
  };
}

export function totalCount(contents: ArchiveContents): number {
  return ARCHIVE_KINDS.reduce((n, k) => n + contents[k].length, 0);
}

// ── Writing ──

/** `<folder><stem><ext>`, or `<stem>-2`… when an earlier element took it. */
function uniquePath(used: Set<string>, folder: string, stem: string, ext: string): string {
  let path = `${folder}${stem}${ext}`;
  for (let i = 2; used.has(path.toLowerCase()); i++) path = `${folder}${stem}-${i}${ext}`;
  used.add(path.toLowerCase());
  return path;
}

const slugOr = (name: string, fallback: string) => (name.trim() ? fileSlug(name) : fallback);

/** The archive of `contents`, as the bytes of a ZIP. */
export async function buildArchive(
  contents: ArchiveContents,
  options: { now?: Date; appVersion?: string; attachmentFiles?: AttachmentBytes; templateFiles?: Map<string, ArrayBuffer> } = {},
): Promise<ArrayBuffer> {
  const { now = new Date(), appVersion = APP_VERSION, attachmentFiles = new Map(), templateFiles = new Map() } = options;
  const zip = new JSZip();
  const used = new Set<string>();
  const manifest: ArchiveManifest = {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    createdAt: now.toISOString(),
    appVersion,
    contents: { protocols: [], authors: [], organizations: [], templates: [], schemas: [], costReferences: [], badgeCategories: [] },
  };

  for (const p of contents.protocols) {
    const name = projectDisplayName(p, "");
    const folder = uniquePath(used, "protocols/", slugOr(name, "protocol"), "/");
    writeProtocolFolder(zip, folder, p, attachmentFiles);
    manifest.contents.protocols.push({ name, lineageId: p.lineageId, path: `${folder}${PROTOCOL_FILE}` });
  }

  for (const a of contents.authors) {
    const name = archiveItemName("authors", a, "");
    const path = uniquePath(used, "authors/", slugOr(name, "author"), ".json");
    zip.file(path, exportAuthorLibrary([a], now));
    manifest.contents.authors.push({ name, lineageId: a.lineageId, path });
  }

  for (const o of contents.organizations) {
    const name = archiveItemName("organizations", o, "");
    const path = uniquePath(used, "organizations/", slugOr(name, "organization"), ".json");
    zip.file(path, serializeOrganizationLibrary([{ ...o }]));
    manifest.contents.organizations.push({ name, lineageId: o.lineageId, path });
  }

  for (const entry of contents.templates) {
    const folder = uniquePath(used, "templates/", templateSlug(entry.template), "/");
    writeTemplateFolder(zip, folder, entry, templateFiles, appVersion, attachmentFiles);
    manifest.contents.templates.push({ name: archiveItemName("templates", entry, ""), lineageId: entry.template.lineageId, path: folder });
  }

  for (const s of contents.schemas) {
    const folder = uniquePath(used, "schemas/", s.entityId || slugOr(s.label, "schema"), "/");
    for (const [file, text] of Object.entries(linkrPresetFiles(s))) zip.file(`${folder}${file}`, text);
    manifest.contents.schemas.push({ name: s.label, lineageId: s.lineageId, path: folder });
  }

  for (const entry of contents.costReferences) {
    const folder = uniquePath(used, "cost-references/", costTableSlug(entry.table), "/");
    writeCostTableFolder(zip, folder, entry, appVersion, attachmentFiles);
    manifest.contents.costReferences.push({ name: archiveItemName("costReferences", entry, ""), lineageId: entry.table.lineageId, path: folder });
  }

  // Categories have no lineage: their id is their identity, kept by every copy of the file.
  if (contents.badgeCategories.length) {
    zip.file(BADGE_CATEGORIES_PATH, serializeBadgeCategories(contents.badgeCategories));
    manifest.contents.badgeCategories = contents.badgeCategories.map((c) => ({ name: categoryBothNames(c), lineageId: c.id, path: BADGE_CATEGORIES_PATH }));
  }

  zip.file(ARCHIVE_MANIFEST, JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

// ── Reading ──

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
 * Protocols of a backup file, migrated; anything that is not a protocol is dropped.
 * A file of the previous Study Designer is converted too, its added labels in `lang`.
 */
function readProtocols(text: string, lang: string): StudyProtocol[] {
  return protocolParser(lang)(text);
}

function protocolParser(lang: string): (text: string) => StudyProtocol[] {
  const labels = getStudyDesignerLabels(lang === "en" ? "en" : "fr");
  return (text) =>
    importProjectsJson(text, (key) => labels[key] ?? key)
      .filter((p) => isObj(p))
      .map((p) => (typeof p.id === "string" && p.id ? p : { ...p, id: generateId() }));
}

/** The protocols of a backup in the ZIP, with their attachments; a file it lacks is a problem. */
async function readZippedProtocols(zip: JSZip, path: string, lang: string, into: ImportedFile): Promise<void> {
  const read = await readProtocolFolder(zip, path, protocolParser(lang));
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

async function readArchive(zip: JSZip, manifest: ArchiveManifest, now: Date, lang: string): Promise<ImportedFile> {
  const result: ImportedFile = { source: "archive", contents: emptyContents(), problems: [], attachmentFiles: new Map(), templateFiles: new Map(), createdAt: manifest.createdAt, appVersion: manifest.appVersion };
  const { contents, problems } = result;

  for (const entry of manifest.contents.protocols) {
    if (!zip.file(entry.path)) {
      problems.push({ kind: "protocols", name: entry.name || entry.path, problem: "missing" });
      continue;
    }
    try {
      await readZippedProtocols(zip, entry.path, lang, result);
    } catch {
      problems.push({ kind: "protocols", name: entry.name || entry.path, problem: "unreadable" });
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
      const read = await readTemplateFolder(zip, folder);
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

  // The categories the manifest lists, from their one file.
  for (const entry of manifest.contents.costReferences) {
    const folder = entry.path.endsWith("/") ? entry.path : `${entry.path}/`;
    const read = zip.file(`${folder}${COST_TABLE_FILE}`) ? await readCostTableFolder(zip, folder) : null;
    if (read) {
      contents.costReferences.push(archivedCostTable(read.entry));
      for (const [id, data] of read.attachmentFiles) result.attachmentFiles.set(id, data);
    } else problems.push({ kind: "costReferences", name: entry.name || entry.path, problem: zip.file(`${folder}${COST_TABLE_FILE}`) ? "unreadable" : "missing" });
  }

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
    contents.protocols = readProtocols(text, lang);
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

async function readZipFile(data: ArrayBuffer, name: string, now: Date, lang: string, authored?: Authored): Promise<ImportedFile> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ArchiveError("unrecognized");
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
    const read = await readTemplateFolder(zip, "");
    if (!read) throw new ArchiveError("unrecognized");
    contents.templates = [archivedTemplate(read.entry)];
    return { source: "templates", contents, problems, attachmentFiles: read.attachmentFiles, templateFiles: read.files };
  }

  // A protocol's backup: the protocol and its attachments.
  if (zip.file(PROTOCOL_FILE)) {
    const result: ImportedFile = { source: "protocols", contents, problems, attachmentFiles: new Map(), templateFiles: new Map() };
    try {
      await readZippedProtocols(zip, PROTOCOL_FILE, lang, result);
    } catch {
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
    return readArchive(zip, parseArchiveManifest(manifest), now, lang);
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
 * `authored` signs a lone Word document, as the templates page does.
 */
export async function readImportFile(
  file: { name: string; data: ArrayBuffer },
  options: { lang: string; now?: Date; authored?: Authored },
): Promise<ImportedFile> {
  const { lang, now = new Date(), authored } = options;
  const result = isZipBytes(new Uint8Array(file.data, 0, Math.min(4, file.data.byteLength)))
    ? await readZipFile(file.data, file.name, now, lang, authored)
    : await readJsonFile(new TextDecoder().decode(file.data), file.name, now, lang);
  if (totalCount(result.contents) === 0 && result.problems.length === 0) throw new ArchiveError("empty");
  return result;
}
