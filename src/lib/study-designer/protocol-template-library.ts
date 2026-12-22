import JSZip from "jszip";
import { loadZip } from "./zip-guard";
import { generateId } from "./defaults";
import { fileSlug } from "./backup";
import DEFAULT_TEMPLATE_SOURCE_FILE from "./default-template/source.json" with { type: "json" };
import { DEFAULT_TEMPLATE, localizedText, pageFields, parseProtocolTemplate, type ExportTemplate, type LocalizedText, type ProtocolTemplate } from "./protocol-template";
import type { Authored } from "@/lib/user-profile";
import type { DocxTemplate } from "./template-library";
import type { StudyProtocol } from "./types";
import { LOCKED_PAGE } from "./template-edit";
import { defaultLibraryTemplates } from "./default-content";
import { IDENTITY_BLOCK } from "./template-builtins";
import { readAttachmentFiles, writeAttachmentFiles, type EntityAttachmentBytes, type HeldAttachmentIds } from "./entity-attachments";
import { readmeWithFiles, writeReadmeFiles } from "./readme";
import { compareVersions } from "./linkr-format";
import { storedValue } from "./storage/stored-value";

/**
 * The user's protocol templates, kept in this browser (`localStorage`
 * `linkr-sd-protocol-templates`); the Word files of their exports in IndexedDB
 * (`template-store.ts`), by export id. The default template is the app's (`DEFAULT_TEMPLATE`)
 * until the user changes it: then the library holds it under its id, until *Reset*
 * (`defaultTemplateEntry`).
 *
 * A template is edited in place; its version is a number set by hand (major, minor, patch), as
 * Linkr's entities have it: there is no history of versions here, git keeps that. A protocol
 * keeps its own copy, so a change here never moves a protocol under its author
 * (docs/planning/protocol-templates-plan.md).
 */

export interface LibraryTemplate {
  /** The template, as the editor changes it; its `version` is set by hand. */
  template: ProtocolTemplate;
  /**
   * The template a new protocol starts with (*Use by default*), on one entry at most; none means
   * the default template (`preferredTemplateId`, `template-picking.ts`). Kept in the library, so
   * that in server mode the instance's choice is everyone's.
   */
  preferred?: true;
}

export const PROTOCOL_TEMPLATES_KEY = "linkr-sd-protocol-templates";
/** Sent on `window` when the library is saved, so every screen of the tab follows. */
export const PROTOCOL_TEMPLATES_CHANGED_EVENT = "study-designer:protocol-templates-changed";
/** Set once the Word templates of before have been moved into a template. */
export const WORD_MIGRATION_KEY = "linkr-sd-word-templates-moved";

// ── Reading and writing ──

function readEntry(raw: unknown): LibraryTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  // A file of before may list published versions (`versions`): the template is what was being
  // edited, at its number; the list is not kept.
  const template = parseProtocolTemplate(r.template);
  if (!template || !template.id) return null;
  return r.preferred === true ? { template, preferred: true } : { template };
}

export function parseTemplateLibrary(raw: string | null): LibraryTemplate[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.templates) ? parsed.templates : [];
    const out: LibraryTemplate[] = [];
    for (const item of list) {
      const entry = readEntry(item);
      if (entry && !out.some((e) => e.template.id === entry.template.id)) out.push(entry);
    }
    return out;
  } catch {
    return [];
  }
}

/** The library as stored; never stored (or reset), the templates installed by default (`default-content.ts`). */
export function templateLibraryOf(raw: string | null): LibraryTemplate[] {
  return raw === null ? defaultLibraryTemplates() : parseTemplateLibrary(raw);
}

export function serializeTemplateLibrary(list: LibraryTemplate[]): string {
  return JSON.stringify({ version: 1, templates: list });
}

/** The user's protocol templates, where this build keeps them. */
export const templateLibraryStore = storedValue<LibraryTemplate[]>({
  kind: "protocol-templates",
  key: PROTOCOL_TEMPLATES_KEY,
  event: PROTOCOL_TEMPLATES_CHANGED_EVENT,
  parse: templateLibraryOf,
  serialize: serializeTemplateLibrary,
});

// ── Making and changing ──

const stamp = (now: Date) => now.toISOString();

/**
 * What a template started empty is made from: the two pages every template needs, the study's
 * identity (its acronym and title, `IDENTITY_BLOCK`, alone on its page) and *Backup & export*
 * (`LOCKED_PAGE`), each in its group; nothing else: no other field, no export, no README. It comes
 * from no template (no lineage).
 */
export function emptyTemplateSource(): ProtocolTemplate {
  const { readme: _r, attachments: _a, options: _o, ...rest } = structuredClone(DEFAULT_TEMPLATE);
  const identity = rest.sections.find((s) => pageFields(s).some((f) => f.block === IDENTITY_BLOCK));
  const locked = rest.sections.find((s) => s.id === LOCKED_PAGE);
  const sections = [
    ...(identity ? [{ ...identity, tabs: undefined, fields: pageFields(identity).filter((f) => f.block === IDENTITY_BLOCK) }] : []),
    ...(locked ? [locked] : []),
  ];
  const groups = rest.groups.filter((g) => sections.some((s) => s.group === g.id));
  return { ...rest, id: "", lineageId: "", description: {}, groups, sections, exports: [] };
}

/** The template with a new identity, made from `source` (the default, or another): recorded as its parent. */
export function newLibraryTemplate(
  source: ProtocolTemplate,
  name: LocalizedText,
  options: { now?: Date; authored?: Authored; description?: LocalizedText } = {},
): LibraryTemplate {
  const now = stamp(options.now ?? new Date());
  const id = generateId();
  const { createdBy: _by, createdByDetails: _details, ...rest } = structuredClone(source);
  // The default template's README speaks of its repository, not of a template made from it.
  if (source.lineageId === DEFAULT_TEMPLATE.lineageId) delete rest.readme;
  return {
    template: {
      ...rest,
      id,
      lineageId: generateId(),
      // A template started empty comes from none.
      ...(source.lineageId ? { parentLineageId: source.lineageId } : { parentLineageId: undefined }),
      version: "1.0.0",
      name,
      description: options.description ?? source.description,
      createdAt: now,
      updatedAt: now,
      ...options.authored,
    },
  };
}

/** "Name (copy)", then "Name (copy 2)"…, in each language, a name no other template has there. */
export function templateCopyName(list: LibraryTemplate[], source: LocalizedText, copyLabel: LocalizedText): LocalizedText {
  const out: LocalizedText = {};
  for (const lang of ["fr", "en"] as const) {
    const base = localizedText(source, lang);
    const taken = new Set([DEFAULT_TEMPLATE, ...list.map((e) => e.template)].map((t) => localizedText(t.name, lang).toLowerCase()));
    const word = copyLabel[lang] ?? "copy";
    let candidate = `${base} (${word})`;
    for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} (${word} ${i})`;
    out[lang] = candidate;
  }
  return out;
}

/** The entry with its template changed (dated), its identity kept. */
export function updateDraft(entry: LibraryTemplate, template: ProtocolTemplate, now = new Date()): LibraryTemplate {
  return { ...entry, template: { ...template, id: entry.template.id, lineageId: entry.template.lineageId, updatedAt: stamp(now) } };
}

/** Where the default template shipped with the app comes from: its repository, the tag, the commit, its version. */
export const DEFAULT_TEMPLATE_SOURCE = DEFAULT_TEMPLATE_SOURCE_FILE as { url: string; ref: string; commit?: string; version: string };

/** The default template as the app ships it, as an entry of the library. */
export const BUILT_IN_ENTRY: LibraryTemplate = { template: DEFAULT_TEMPLATE };

/**
 * The default template, as this browser has it: the user's changes to it (the library's entry
 * of its id, kept until *Reset*), else the app's.
 */
export function defaultTemplateEntry(library: readonly LibraryTemplate[]): { entry: LibraryTemplate; changed: boolean; edited: boolean } {
  const stored = library.find((e) => e.template.id === DEFAULT_TEMPLATE.id);
  // `changed`: kept here (edited, or another version installed), so it can be reset;
  // `edited`: it differs from the one the app ships.
  return stored ? { entry: stored, changed: true, edited: templateFingerprint(stored.template) !== templateFingerprint(DEFAULT_TEMPLATE) } : { entry: BUILT_IN_ENTRY, changed: false, edited: false };
}

/** The library's templates other than the default one. */
export function ownTemplates(library: readonly LibraryTemplate[]): LibraryTemplate[] {
  return library.filter((e) => e.template.id !== DEFAULT_TEMPLATE.id);
}

/** The list with `entry` in place of the one of the same id, or added. */
export function upsertLibraryTemplate(list: LibraryTemplate[], entry: LibraryTemplate): LibraryTemplate[] {
  return list.some((e) => e.template.id === entry.template.id) ? list.map((e) => (e.template.id === entry.template.id ? entry : e)) : [...list, entry];
}

/** The template new protocols take: the library's, as it is, at its version. */
export function currentVersion(entry: LibraryTemplate): ProtocolTemplate {
  return entry.template;
}

/** A version number one more than another: `major`, `minor` or `patch`. */
export function bumpVersion(version: string, part: "major" | "minor" | "patch"): string {
  const [a, b, c] = version.split(".").map((n) => Number.parseInt(n, 10) || 0);
  return part === "major" ? `${a + 1}.0.0` : part === "minor" ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

/**
 * What a template says, as one short string: two templates with the same fingerprint have the
 * same structure and exports (dates, authorship and the local id aside). It tells whether
 * "the same version" of a template holds the same content (plan, *A protocol's template on import*).
 */
export function templateFingerprint(template: ProtocolTemplate): string {
  const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _b, createdByDetails: _d, ...content } = template;
  const text = JSON.stringify(content, Object.keys(flatKeys(content)).sort());
  // FNV-1a, 32 bits, twice with different seeds: short, stable, enough to tell contents apart.
  const hash = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  };
  return hash(0x811c9dc5) + hash(0x01234567);
}

/** Every key of a value, nested, so `JSON.stringify` writes them in one order whatever the source's. */
function flatKeys(value: unknown, out: Record<string, true> = {}): Record<string, true> {
  if (Array.isArray(value)) value.forEach((v) => flatKeys(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out[k] = true;
      flatKeys(v, out);
    }
  }
  return out;
}

/** The protocols that follow a template: those whose copy has its lineage. */
export function protocolsUsing(lineageId: string, protocols: readonly StudyProtocol[]): StudyProtocol[] {
  return protocols.filter((p) => (p.template?.lineageId ?? DEFAULT_TEMPLATE.lineageId) === lineageId);
}

/** The Word exports' ids templates hold: their files are in IndexedDB. */
export function docxExportIds(templates: readonly ProtocolTemplate[]): Set<string> {
  const ids = new Set<string>();
  for (const t of templates) for (const e of t.exports ?? []) if (e.format === "docx") ids.add(e.id);
  return ids;
}

/** Every template the library holds. */
export function libraryTemplateList(list: readonly LibraryTemplate[]): ProtocolTemplate[] {
  return list.map((e) => e.template);
}

// ── The Word templates of before ──

/**
 * The Word templates of the library of before, moved into a template of their own: a copy
 * of the default template, *Default template (my exports)*, whose Word exports are those
 * files (the same ids: the files stay where they are). Null when there are none.
 */
export function wordTemplatesAsTemplate(docx: readonly Pick<DocxTemplate, "id" | "name" | "description" | "fileName" | "size">[], name: LocalizedText, now = new Date()): LibraryTemplate | null {
  if (!docx.length) return null;
  const entry = newLibraryTemplate(DEFAULT_TEMPLATE, name, { now });
  entry.template.exports = [
    ...structuredClone(DEFAULT_TEMPLATE.exports ?? []),
    ...docx.map((d): ExportTemplate => ({
      id: d.id,
      format: "docx",
      name: { fr: d.name, en: d.name },
      ...(d.description ? { description: { fr: d.description, en: d.description } } : {}),
      fileName: d.fileName,
      size: d.size,
    })),
  ];
  return entry;
}

// ── The template as a folder (Linkr's entity tree) ──

export const TEMPLATE_ENTITY_TYPE = "protocol-template";
export const TEMPLATE_ENTITY_FILE = "entity.json";
export const TEMPLATE_STRUCTURE_FILE = "template.json";

/** The folder name a template takes in a ZIP. */
export function templateSlug(template: ProtocolTemplate): string {
  return fileSlug(localizedText(template.name, "en") || localizedText(template.name, "fr") || "template") || "template";
}

/** The download name of a template's ZIP. */
export function templateZipName(template: ProtocolTemplate): string {
  return `study-designer-template-${templateSlug(template)}.zip`;
}

/**
 * Writes a template under `root` as Linkr's entity tree: `entity.json` (type, identity,
 * version, authorship), `template.json` (the template), its README in each language (`README.md`,
 * `README.fr.md`), each Word export's file
 * in `exports/` (from `files`, by export id) and its README's files in `attachments/` (from
 * `attachmentBytes`, by attachment id; one missing is left out). Returns the ids of the Word
 * files it lacked.
 */
export function writeTemplateFolder(zip: JSZip, root: string, entry: LibraryTemplate, files: Map<string, ArrayBuffer>, appVersion = "", attachmentBytes: EntityAttachmentBytes = new Map()): string[] {
  const attachments = writeAttachmentFiles(zip, root, entry.template.attachments, attachmentBytes);
  const { attachments: _all, ...rest } = entry.template;
  const t: ProtocolTemplate = attachments.length ? { ...rest, attachments } : rest;
  const missing: string[] = [];
  zip.file(
    `${root}${TEMPLATE_ENTITY_FILE}`,
    JSON.stringify(
      {
        type: TEMPLATE_ENTITY_TYPE,
        entityId: templateSlug(t),
        name: t.name,
        description: t.description,
        lineageId: t.lineageId,
        parentLineageId: t.parentLineageId ?? null,
        version: t.version,
        ...(t.license ? { license: t.license } : {}),
        ...(t.createdBy ? { createdBy: t.createdBy } : {}),
        ...(t.createdByDetails ? { createdByDetails: t.createdByDetails } : {}),
        ...(t.createdAt ? { createdAt: t.createdAt } : {}),
        ...(t.updatedAt ? { updatedAt: t.updatedAt } : {}),
        ...(appVersion ? { appVersion } : {}),
      },
      null,
      2,
    ),
  );
  zip.file(`${root}${TEMPLATE_STRUCTURE_FILE}`, JSON.stringify({ template: t }, null, 2));
  writeReadmeFiles(zip, root, t.readme);
  for (const id of docxExportIds(libraryTemplateList([entry]))) {
    const bytes = files.get(id);
    if (bytes) zip.file(`${root}exports/${id}.docx`, bytes);
    else missing.push(id);
  }
  return missing;
}

/** A template read from its folder, its Word files by export id, its README's files by attachment id. */
export interface ReadTemplate {
  entry: LibraryTemplate;
  files: Map<string, ArrayBuffer>;
  attachmentFiles: Map<string, Uint8Array>;
}

/**
 * A template read from a folder written by `writeTemplateFolder`, with its Word files and its
 * README's files. It gets a new local id; its lineage is the file's. Null when the folder holds none.
 */
export async function readTemplateFolder(zip: JSZip, root: string, held: HeldAttachmentIds = new Set()): Promise<ReadTemplate | null> {
  const file = zip.file(`${root}${TEMPLATE_STRUCTURE_FILE}`);
  if (!file) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.async("string"));
  } catch {
    return null;
  }
  const raw = parsed as { template?: { id?: unknown } } | null;
  const entry = readEntry(raw && typeof raw === "object" && raw.template ? { ...raw, template: { ...raw.template, id: generateId() } } : null);
  if (!entry) return null;
  const files = new Map<string, ArrayBuffer>();
  for (const id of docxExportIds(libraryTemplateList([entry]))) {
    const f = zip.file(`${root}exports/${id}.docx`);
    if (f) files.set(id, (await f.async("uint8array")).slice().buffer);
  }
  const readme = await readmeWithFiles(zip, root, entry.template.readme);
  if (readme) entry.template.readme = readme;
  const { kept, files: attachmentFiles } = await readAttachmentFiles(zip, root, entry.template.attachments, held);
  if (entry.template.attachments) {
    if (kept.length) entry.template.attachments = kept;
    else delete entry.template.attachments;
  }
  return { entry, files, attachmentFiles };
}

/** One template as a ZIP: its folder at the root. */
export async function packTemplate(entry: LibraryTemplate, files: Map<string, ArrayBuffer>, appVersion = "", attachmentBytes: EntityAttachmentBytes = new Map()): Promise<{ data: ArrayBuffer; missing: string[] }> {
  const zip = new JSZip();
  const missing = writeTemplateFolder(zip, "", entry, files, appVersion, attachmentBytes);
  return { data: await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }), missing };
}

/**
 * The templates a ZIP holds: one at its root, or one per folder (`<slug>/template.json`, the
 * archive's `templates/<slug>/`). Throws `not-a-template` when it holds none.
 */
export async function unpackTemplates(data: ArrayBuffer | Uint8Array, held: HeldAttachmentIds = new Set()): Promise<ReadTemplate[]> {
  const zip = await loadZip(data);
  const roots = Object.keys(zip.files)
    .filter((p) => p === TEMPLATE_STRUCTURE_FILE || p.endsWith(`/${TEMPLATE_STRUCTURE_FILE}`))
    .map((p) => p.slice(0, p.length - TEMPLATE_STRUCTURE_FILE.length));
  const out = [];
  for (const root of roots) {
    const read = await readTemplateFolder(zip, root, held);
    if (read) out.push(read);
  }
  if (!out.length) throw new Error("not-a-template");
  return out;
}

// ── Import: conflicts by lineage ──

export interface TemplateImportConflict {
  incoming: LibraryTemplate;
  existing: LibraryTemplate;
}

/** Split imported templates into ones to add and ones already here (same lineage). */
export function partitionTemplateImport(list: LibraryTemplate[], incoming: LibraryTemplate[]): { fresh: LibraryTemplate[]; conflicts: TemplateImportConflict[] } {
  const fresh: LibraryTemplate[] = [];
  const conflicts: TemplateImportConflict[] = [];
  for (const entry of incoming) {
    const existing = list.find((e) => e.template.lineageId === entry.template.lineageId);
    if (existing) conflicts.push({ incoming: entry, existing });
    else fresh.push(entry);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported template takes the local one's place, under its id. */
export function templateAsReplacement(incoming: LibraryTemplate, existing: LibraryTemplate): LibraryTemplate {
  return { ...incoming, template: { ...incoming.template, id: existing.template.id } };
}

/** "Keep both": the imported template arrives as one of its own, recording where it came from. */
export function templateAsCopy(incoming: LibraryTemplate, list: LibraryTemplate[], copyLabel: LocalizedText): LibraryTemplate {
  return {
    template: {
      ...incoming.template,
      id: generateId(),
      lineageId: generateId(),
      parentLineageId: incoming.template.lineageId,
      name: templateCopyName(list, incoming.template.name, copyLabel),
    },
  };
}

// ── A protocol and its template ──

/** -1, 0 or 1 as version `a` is older than, the same as, or newer than `b`: the one comparison of versions (`linkr-format.ts`). */
export { compareVersions };

/** A newer version of the protocol's template in the library (a higher number), if there is one. */
export function newerVersion(protocolTemplate: ProtocolTemplate | undefined, library: readonly LibraryTemplate[]): ProtocolTemplate | null {
  if (!protocolTemplate) return null;
  const entry = library.find((e) => e.template.lineageId === protocolTemplate.lineageId);
  if (!entry) return null;
  const latest = currentVersion(entry);
  return compareVersions(latest.version, protocolTemplate.version) > 0 ? latest : null;
}

/** A template's page ids and field ids. */
function structureIds(t: ProtocolTemplate): { pages: string[]; fields: string[] } {
  return {
    pages: t.sections.map((s) => s.id),
    fields: t.sections.flatMap((s) => (s.kind === "fields" ? (s.tabs ? s.tabs.flatMap((x) => x.fields) : (s.fields ?? [])).map((f) => f.id) : [])),
  };
}

/**
 * What changing a protocol's template from `from` to `to` does: the pages it gains and loses
 * (their ids), and the fields written in the protocol that `to` does not have (their values
 * stay in the protocol, shown apart: never dropped).
 */
export function templateChange(from: ProtocolTemplate, to: ProtocolTemplate, values: Record<string, unknown> | undefined): { added: string[]; removed: string[]; orphaned: string[] } {
  const a = structureIds(from);
  const b = structureIds(to);
  const written = Object.keys(values ?? {});
  return {
    added: b.pages.filter((id) => !a.pages.includes(id)),
    removed: a.pages.filter((id) => !b.pages.includes(id)),
    orphaned: written.filter((id) => !b.fields.includes(id)),
  };
}

/** The values a protocol holds for fields its template does not have (a field removed, a template changed). */
export function orphanFieldIds(template: ProtocolTemplate, values: Record<string, unknown> | undefined): string[] {
  const { fields } = structureIds(template);
  return Object.keys(values ?? {}).filter((id) => !fields.includes(id));
}

/**
 * The templates of imported protocols that the library lacks (decided 2026-12-12): each added,
 * its version published, so that new protocols can use it. One entry per lineage, the newest
 * version found.
 */
export function templatesToAdopt(protocols: readonly StudyProtocol[], library: readonly LibraryTemplate[], now = new Date()): LibraryTemplate[] {
  const out: LibraryTemplate[] = [];
  for (const p of protocols) {
    const t = p.template;
    if (!t || t.lineageId === DEFAULT_TEMPLATE.lineageId || library.some((e) => e.template.lineageId === t.lineageId)) continue;
    const known = out.find((e) => e.template.lineageId === t.lineageId);
    if (known && compareVersions(t.version, known.template.version) <= 0) continue;
    const copy = { ...structuredClone(t), id: generateId() };
    const entry: LibraryTemplate = { template: copy };
    if (known) out.splice(out.indexOf(known), 1, entry);
    else out.push(entry);
  }
  return out;
}

/** Adds to the stored library the templates of these protocols it lacks; how many were added. */
export async function adoptProtocolTemplates(protocols: readonly StudyProtocol[]): Promise<number> {
  const library = await templateLibraryStore.read();
  const adopted = templatesToAdopt(protocols, library);
  if (adopted.length) await templateLibraryStore.write([...library, ...adopted]);
  return adopted.length;
}

/** A template read from its files (a catalog's repository): as `readTemplateFolder` reads a ZIP. */
export async function readTemplateFiles(files: Record<string, string | ArrayBuffer>): Promise<ReadTemplate | null> {
  const zip = new JSZip();
  for (const [path, data] of Object.entries(files)) zip.file(path, data);
  return readTemplateFolder(zip, "");
}
