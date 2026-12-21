import JSZip from "jszip";
import { APP_VERSION } from "@/lib/version";
import { exportAuthorLibrary, libraryAuthorName, type LibraryAuthor } from "./author-library";
import { fileSlug } from "./backup";
import { costTableName, costTableSlug, writeCostTableFolder, type LibraryCostTable } from "./cost-references";
import { organizationName, serializeOrganizationLibrary, type Organization } from "./organization-library";
import { categoryBothNames, serializeBadgeCategories, type BadgeCategory } from "./badge-categories";
import { linkrPresetFiles } from "./linkr-preset-io";
import { PROTOCOL_FILE, writeProtocolFolder, type AttachmentBytes } from "./protocol-backup";
import { projectDisplayName } from "./project-names";
import { localizedText } from "./protocol-template";
import { templateSlug, writeTemplateFolder, type LibraryTemplate } from "./protocol-template-library";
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
 * back with the same parsers (`archive-read.ts`), and a file taken out of it imports on its own page.
 * Vocabularies are left out: they can weigh hundreds of megabytes, and are downloaded
 * again from their source.
 */

export const ARCHIVE_FORMAT = "study-designer-archive";
/**
 * Bump when an older Study Designer would misread an archive; it then refuses it. Version 4:
 * READMEs in each language (`{ fr, en }`), which a reader of version 3 would drop.
 */
export const ARCHIVE_VERSION = 4;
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
  | "empty" // nothing to import in it
  | "too-large"; // a ZIP over the bounds every import is held to (`zip-guard.ts`)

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
