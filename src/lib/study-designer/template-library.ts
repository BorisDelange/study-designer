import JSZip from "jszip";
import { loadZip } from "./zip-guard";
import { fileSlug } from "./backup";
import { generateId } from "./defaults";
import type { AuthorDetails, Authored } from "@/lib/user-profile";

/**
 * The user's Word templates (`.docx` with `[[placeholders]]`, see
 * `template-placeholders.ts`), kept in this browser (`template-store.ts`).
 *
 * A template has a local `id` and a `lineageId`, its identity across browsers, as
 * protocols do (`import-merge.ts`): minted once, kept through edits, file
 * replacements, the library file and imports. A duplicate gets a new one and records
 * its source in `parentLineageId`.
 */

/** Who made the template: the profile at the time (`user-profile.ts`), as on protocols. */
export type TemplateAuthorDetails = AuthorDetails;

export interface TemplateMeta {
  id: string;
  lineageId: string;
  parentLineageId?: string;
  name: string;
  description: string;
  /** Name of the `.docx` file as the user gave it, used when downloading it back. */
  fileName: string;
  /** Size of the file, in bytes. */
  size: number;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  createdByDetails?: TemplateAuthorDetails;
}

export interface DocxTemplate extends TemplateMeta {
  data: ArrayBuffer;
}

const DOCX_EXT = /\.docx$/i;

export function isDocxName(fileName: string): boolean {
  return DOCX_EXT.test(fileName);
}

export function isZipName(fileName: string): boolean {
  return /\.zip$/i.test(fileName);
}

/** A template's name from its file name: no folder, no extension, underscores as spaces. */
export function templateNameFromFile(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  return base.replace(DOCX_EXT, "").replace(/_+/g, " ").trim() || base;
}

/** An independent copy of the bytes: IndexedDB and JSZip may hold on to the buffer they are given. */
function copyBytes(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  const view = data instanceof Uint8Array ? data : new Uint8Array(data);
  return view.slice().buffer;
}

export function newTemplate(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
  options: { name?: string; description?: string; now?: Date; authored?: Authored } = {},
): DocxTemplate {
  const now = (options.now ?? new Date()).toISOString();
  const bytes = copyBytes(data);
  return {
    id: generateId(),
    lineageId: generateId(),
    name: options.name?.trim() || templateNameFromFile(fileName),
    description: options.description?.trim() ?? "",
    fileName,
    size: bytes.byteLength,
    createdAt: now,
    updatedAt: now,
    ...options.authored,
    data: bytes,
  };
}

/** The template with another file; name, description and identity stay. */
export function withReplacedFile(template: DocxTemplate, data: ArrayBuffer | Uint8Array, fileName: string, now = new Date()): DocxTemplate {
  const bytes = copyBytes(data);
  return { ...template, data: bytes, fileName, size: bytes.byteLength, updatedAt: now.toISOString() };
}

/** "Name (copy)", then "Name (copy 2)"…: a name no other template has. `copyLabel` is the localized word. */
export function copyName(templates: TemplateMeta[], source: string, copyLabel: string): string {
  const base = source.trim();
  const taken = new Set(templates.map((t) => t.name.trim().toLowerCase()));
  let candidate = `${base} (${copyLabel})`;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} (${copyLabel} ${i})`;
  return candidate;
}

/** `base`, or "base 2", "base 3"… when another template has it. */
export function freeName(templates: TemplateMeta[], base: string): string {
  const taken = new Set(templates.map((t) => t.name.trim().toLowerCase()));
  let candidate = base;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} ${i}`;
  return candidate;
}

/**
 * A template of its own made from another: new id and lineage, recording the source's.
 * `authored` signs the copy for whoever made it (the source's author is dropped, as for
 * protocols); without it the copy keeps the source's.
 */
export function duplicateTemplate(
  source: DocxTemplate,
  templates: TemplateMeta[],
  copyLabel: string,
  now = new Date(),
  authored?: Authored,
): DocxTemplate {
  const stamp = now.toISOString();
  const { createdBy, createdByDetails, ...rest } = source;
  return {
    ...rest,
    ...(authored ?? { ...(createdBy ? { createdBy } : {}), ...(createdByDetails ? { createdByDetails } : {}) }),
    id: generateId(),
    lineageId: generateId(),
    parentLineageId: source.lineageId,
    name: copyName(templates, source.name, copyLabel),
    data: copyBytes(source.data),
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/** A file size as people read it: "850 o", "24 Ko", "1,2 Mo" (French) or "850 B", "24 KB", "1.2 MB". */
export function formatFileSize(bytes: number, locale: string): string {
  const fr = locale === "fr";
  const [b, kb, mb] = fr ? ["o", "Ko", "Mo"] : ["B", "KB", "MB"];
  const fmt = (n: number, digits: number) => n.toLocaleString(fr ? "fr-FR" : "en-US", { maximumFractionDigits: digits });
  if (bytes < 1024) return `${bytes} ${b}`;
  if (bytes < 1024 * 1024) return `${fmt(bytes / 1024, 0)} ${kb}`;
  return `${fmt(bytes / (1024 * 1024), 1)} ${mb}`;
}

/** Words of a search, all found in the template's name, description or file name. */
export function matchesTemplateSearch(template: TemplateMeta, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const text = `${template.name} ${template.description} ${template.fileName}`.toLowerCase();
  return words.every((w) => text.includes(w));
}

/** Most recently changed first, then by name. */
export function sortTemplates<T extends TemplateMeta>(templates: T[]): T[] {
  return [...templates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
}

// ── Import: conflicts by lineage ──

export interface TemplateConflict {
  incoming: DocxTemplate;
  existing: DocxTemplate;
}

/** Split imported templates into ones to add as they are and ones already here (same lineage). */
export function partitionTemplateImport(
  templates: DocxTemplate[],
  incoming: DocxTemplate[],
): { fresh: DocxTemplate[]; conflicts: TemplateConflict[] } {
  const fresh: DocxTemplate[] = [];
  const conflicts: TemplateConflict[] = [];
  const seen = new Set<string>();
  for (const t of incoming) {
    const existing = templates.find((x) => x.lineageId === t.lineageId);
    if (existing) conflicts.push({ incoming: t, existing });
    // The same template twice in one import (two copies of a library): the second becomes a template of its own.
    else if (seen.has(t.lineageId)) fresh.push({ ...t, lineageId: generateId(), parentLineageId: t.lineageId });
    else fresh.push(t);
    seen.add(t.lineageId);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported version takes the local one's place, under the local id. */
export function templateAsReplacement(incoming: DocxTemplate, existing: DocxTemplate): DocxTemplate {
  return { ...incoming, id: existing.id, lineageId: existing.lineageId };
}

/** "Keep both": the imported version arrives as a copy, with an identity and a name of its own. */
export function templateAsCopy(incoming: DocxTemplate, templates: TemplateMeta[], copyLabel: string, now = new Date()): DocxTemplate {
  // An imported copy keeps whoever wrote it.
  return duplicateTemplate(incoming, templates, copyLabel, now);
}

// ── The library file: every template in one ZIP ──

/** Marks a ZIP as a template library written by Study Designer. */
export const TEMPLATE_LIBRARY_FORMAT = "study-designer-templates";
export const TEMPLATE_LIBRARY_VERSION = 1;
export const TEMPLATE_MANIFEST = "manifest.json";

export interface TemplateManifestEntry extends Omit<TemplateMeta, "id" | "size"> {
  /** Path of the `.docx` inside the ZIP. */
  path: string;
}

export interface TemplateManifest {
  format: typeof TEMPLATE_LIBRARY_FORMAT;
  version: number;
  exportedAt: string;
  templates: TemplateManifestEntry[];
}

/** File name of the library, dated so successive exports don't overwrite each other. */
export function libraryFileName(now = new Date()): string {
  return `study-designer-templates-${now.toISOString().slice(0, 10)}.zip`;
}

/** The name a template downloads under. */
export function templateDownloadName(template: Pick<TemplateMeta, "fileName" | "name">): string {
  return isDocxName(template.fileName) ? template.fileName : `${fileSlug(template.name || "template")}.docx`;
}

/**
 * Writes templates into `zip` as a library: the `.docx` files under `root + folder` and
 * `root + manifest.json`, whose paths are relative to `root`. The library file is
 * `root = ""`, `folder = "templates/"`; the archive of everything puts the same library
 * in its `templates/` folder (`archive.ts`).
 */
export function writeTemplateLibrary(
  zip: JSZip,
  templates: DocxTemplate[],
  options: { now?: Date; root?: string; folder?: string } = {},
): TemplateManifestEntry[] {
  const { now = new Date(), root = "", folder = "templates/" } = options;
  const used = new Set<string>();
  const entries: TemplateManifestEntry[] = [];
  for (const t of templates) {
    const stem = templateDownloadName(t).replace(DOCX_EXT, "");
    let path = `${folder}${stem}.docx`;
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `${folder}${stem}-${i}.docx`;
    used.add(path.toLowerCase());
    zip.file(`${root}${path}`, t.data);
    const { id: _id, size: _size, data: _data, ...meta } = t;
    entries.push({ ...meta, path });
  }
  const manifest: TemplateManifest = {
    format: TEMPLATE_LIBRARY_FORMAT,
    version: TEMPLATE_LIBRARY_VERSION,
    exportedAt: now.toISOString(),
    templates: entries,
  };
  zip.file(`${root}${TEMPLATE_MANIFEST}`, JSON.stringify(manifest, null, 2));
  return entries;
}

/** Every template as one ZIP: the `.docx` files under `templates/` and a manifest of their metadata. */
export async function packTemplateLibrary(templates: DocxTemplate[], now = new Date()): Promise<ArrayBuffer> {
  const zip = new JSZip();
  writeTemplateLibrary(zip, templates, { now });
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function authorDetails(value: unknown): TemplateAuthorDetails | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const details: TemplateAuthorDetails = {};
  for (const key of ["firstName", "lastName", "email", "affiliation", "profession", "orcid"] as const) {
    const s = str(v[key]);
    if (s) details[key] = s;
  }
  return Object.keys(details).length ? details : undefined;
}

/** True when the ZIP is a Word document rather than a library (a `.docx` is itself a ZIP). */
function isWordPackage(zip: JSZip): boolean {
  return zip.file("word/document.xml") !== null;
}

async function readZipJson(zip: JSZip, path: string): Promise<unknown> {
  const file = zip.file(path);
  return file ? JSON.parse(await file.async("string")) : undefined;
}

const listsTemplates = (manifest: unknown): manifest is { templates: unknown[] } =>
  !!manifest && typeof manifest === "object" && Array.isArray((manifest as { templates?: unknown }).templates);

/**
 * The library a ZIP holds under `root`: its `manifest.json` and the `.docx` files it
 * names (paths relative to `root`), metadata and lineage restored. With `loose`, every
 * other `.docx` of the ZIP too, named after its file.
 */
export async function readTemplateLibrary(
  zip: JSZip,
  options: { now?: Date; root?: string; loose?: boolean } = {},
): Promise<{ templates: DocxTemplate[]; missing: string[] }> {
  const { now = new Date(), root = "", loose = false } = options;
  const templates: DocxTemplate[] = [];
  const missing: string[] = [];
  const claimed = new Set<string>();

  const manifest = await readZipJson(zip, `${root}${TEMPLATE_MANIFEST}`);
  for (const raw of listsTemplates(manifest) ? manifest.templates : []) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const path = str(e.path);
    if (!path) continue;
    claimed.add(`${root}${path}`);
    const file = zip.file(`${root}${path}`);
    if (!file) {
      missing.push(str(e.name) || path);
      continue;
    }
    const bytes = await file.async("uint8array");
    const fileName = str(e.fileName) || path.split("/").pop() || path;
    const base = newTemplate(bytes, fileName, { name: str(e.name), description: str(e.description), now });
    const createdBy = str(e.createdBy);
    const createdByDetails = authorDetails(e.createdByDetails);
    templates.push({
      ...base,
      lineageId: str(e.lineageId) || base.lineageId,
      ...(str(e.parentLineageId) ? { parentLineageId: str(e.parentLineageId) } : {}),
      createdAt: str(e.createdAt) || base.createdAt,
      updatedAt: str(e.updatedAt) || base.updatedAt,
      ...(createdBy ? { createdBy } : {}),
      ...(createdByDetails ? { createdByDetails } : {}),
    });
  }

  if (loose) {
    const others = Object.values(zip.files).filter(
      (f) => !f.dir && isDocxName(f.name) && !claimed.has(f.name) && !f.name.split("/").some((part) => part.startsWith(".") || part === "__MACOSX"),
    );
    for (const f of others) {
      const fileName = f.name.split("/").pop() ?? f.name;
      templates.push(newTemplate(await f.async("uint8array"), fileName, { now }));
    }
  }
  return { templates, missing };
}

/**
 * Reads a ZIP of templates: a library written by `packTemplateLibrary` (metadata
 * restored from its manifest), the archive of everything (whose `templates/` folder is
 * such a library), or any ZIP of `.docx` files (named after each file).
 * Templates get new local ids; the lineage is the manifest's, so a template already
 * here is recognized. Files the manifest names but the ZIP lacks are reported missing.
 */
export async function unpackTemplateLibrary(
  data: ArrayBuffer | Uint8Array,
  now = new Date(),
): Promise<{ templates: DocxTemplate[]; missing: string[] }> {
  const zip = await loadZip(data);
  if (isWordPackage(zip)) throw new Error("not-a-library");
  const nested =
    !listsTemplates(await readZipJson(zip, TEMPLATE_MANIFEST)) && listsTemplates(await readZipJson(zip, `templates/${TEMPLATE_MANIFEST}`));
  return readTemplateLibrary(zip, { now, root: nested ? "templates/" : "", loose: true });
}
