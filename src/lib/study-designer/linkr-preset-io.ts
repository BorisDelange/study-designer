import JSZip from "jszip";
import { loadZip } from "./zip-guard";
import { generateId } from "./defaults";
import {
  CONTENT_FILE,
  ENTITY_MANIFEST,
  LEGACY_MANIFEST,
  LINKR_TARGET_VERSION,
  canonicalSchemaMapping,
  isAppTooOld,
  linkrAuthorDetails,
  slugify,
  versionStamp,
  withProvenanceLast,
} from "./linkr-format";
import { fromLinkrMapping, toLinkrMapping } from "./linkr-schema";
import type { SchemaPresetSaved } from "./types";
import type { AuthorDetails } from "@/lib/user-profile";

/**
 * A saved schema as a Linkr schema preset, and back.
 *
 * Linkr's layout (2.4.7), one folder per preset, the same in an export ZIP and in
 * the preset's git repository (the catalog installs from there):
 *   entity.json  — identity and provenance: entityId, type "schema-preset", name,
 *                  description, createdAt…, lineageId, parentLineageId, version,
 *                  license, appVersion, minAppVersion
 *   mapping.json — the mapping, without presetId / presetLabel / description
 *   schema.ddl   — the CREATE TABLE statements, when the preset has them
 * Trees published before `entity.json` name the manifest `preset.json`, some with
 * the mapping inline.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

export type PresetImportErrorCode = "invalid" | "wrong-type" | "too-new";

/** Why a file is not a schema Study Designer can import. */
export class PresetImportError extends Error {
  readonly code: PresetImportErrorCode;
  /** The entity type found (`wrong-type`), or the Linkr version required (`too-new`). */
  readonly detail?: string;

  constructor(code: PresetImportErrorCode, detail?: string) {
    super(code);
    this.name = "PresetImportError";
    this.code = code;
    this.detail = detail;
  }
}

export interface ImportedPreset {
  preset: SchemaPresetSaved;
  /** What the mapping holds that Study Designer cannot show (kept for export). */
  unsupported: string[];
}

/** A localized value (`{ en, fr }`, or a legacy plain string) in `lang`, else English, else any. */
export function pickLocalized(value: unknown, lang: string): string {
  if (typeof value === "string") return value;
  if (!isObj(value)) return "";
  const text = (k: string) => (typeof value[k] === "string" ? (value[k] as string) : "");
  return text(lang) || text("en") || Object.keys(value).map(text).find(Boolean) || "";
}

const json = (data: unknown) => JSON.stringify(data, null, 2);

/** Linkr's `createdByDetails` (affiliation and profession may be bilingual) as a profile's details. */
function authorDetailsFrom(raw: Obj, lang: string): AuthorDetails {
  const out: AuthorDetails = {};
  for (const key of ["firstName", "lastName", "email", "orcid"] as const) {
    if (typeof raw[key] === "string" && raw[key]) out[key] = raw[key] as string;
  }
  for (const key of ["affiliation", "profession"] as const) {
    const v = typeof raw[key] === "string" ? (raw[key] as string) : pickLocalized(raw[key], lang);
    if (v) out[key] = v;
  }
  return out;
}

// ── Export ──

/** The files of a saved schema's Linkr preset folder, by path. */
export function linkrPresetFiles(preset: SchemaPresetSaved): Record<string, string> {
  const source = preset.linkr;
  const sourceName = source?.manifest.name;
  // The source's translations are kept unless the schema was renamed here.
  const name = isObj(sourceName) && Object.values(sourceName).includes(preset.label)
    ? sourceName
    : { en: preset.label, fr: preset.label };
  const description = source?.manifest.description
    ?? (preset.description ? { en: preset.description, fr: preset.description } : null);

  // What Linkr writes beside the name (author, organization, license…), minus what
  // describes the file rather than the schema, or what this export sets itself.
  const {
    entityId: _e, type: _t, name: _n, description: _d, presetId: _p, mapping: _m, id: _i,
    appVersion: _a, minAppVersion: _min, lineageId: _l, parentLineageId: _pl, version: _v,
    ...carried
  } = (source?.manifest ?? {}) as Obj;

  const manifest = {
    entityId: preset.entityId,
    type: "schema-preset",
    name,
    description,
    ...withProvenanceLast({
      ...carried,
      ...(preset.createdAt && !carried.createdAt ? { createdAt: preset.createdAt } : {}),
      ...(preset.createdBy && !carried.createdBy ? { createdBy: preset.createdBy } : {}),
      ...(preset.createdByDetails && !carried.createdByDetails ? { createdByDetails: linkrAuthorDetails(preset.createdByDetails) } : {}),
      lineageId: preset.lineageId,
      parentLineageId: preset.parentLineageId ?? null,
      version: preset.version ?? "0.1.0",
    }),
    ...versionStamp("schema-preset"),
  };

  let mapping: Obj;
  let ddl = source?.ddl;
  if (source?.mapping) {
    const { presetId: _pid, presetLabel: _pl2, description: _desc, templateId: _tpl, ddl: inlineDdl, ...rest } = source.mapping;
    mapping = rest;
    ddl ??= typeof inlineDdl === "string" ? inlineDdl : undefined;
  } else {
    // Saved from a protocol, or a Linkr mapping edited in an older Study Designer.
    mapping = toLinkrMapping(preset.mapping);
  }

  const files: Record<string, string> = {
    [ENTITY_MANIFEST]: json(manifest),
    [CONTENT_FILE.schemaMapping]: json(canonicalSchemaMapping(mapping)),
  };
  if (ddl) files[CONTENT_FILE.schemaDdl] = ddl;
  return files;
}

/** A saved schema as a Linkr preset ZIP, named `<entityId>.zip` as Linkr names it. */
export async function buildLinkrPresetZip(preset: SchemaPresetSaved): Promise<{ blob: Blob; filename: string }> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(linkrPresetFiles(preset))) zip.file(path, content);
  const blob = await zip.generateAsync({ type: "blob" });
  return { blob, filename: `${preset.entityId || "schema"}.zip` };
}

// ── Import ──

function parseJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new PresetImportError("invalid");
  }
}

/**
 * A Linkr schema preset from its files (an export ZIP's, or a repository's), by
 * path. Throws a `PresetImportError` for anything else.
 */
export function parseLinkrPresetFiles(files: Record<string, string>, lang: string): ImportedPreset {
  const manifest = parseJson(files[ENTITY_MANIFEST] ?? files[LEGACY_MANIFEST["schema-preset"]]);
  if (!isObj(manifest)) throw new PresetImportError("invalid");
  if (manifest.type != null && manifest.type !== "schema-preset") {
    throw new PresetImportError("wrong-type", String(manifest.type));
  }
  if (isAppTooOld(manifest.minAppVersion, LINKR_TARGET_VERSION)) {
    throw new PresetImportError("too-new", String(manifest.minAppVersion));
  }
  const mappingFile = parseJson(files[CONTENT_FILE.schemaMapping]);
  const rawMapping = isObj(mappingFile) ? mappingFile : manifest.mapping;
  if (!isObj(rawMapping)) throw new PresetImportError("invalid");

  const label = pickLocalized(manifest.name ?? rawMapping.presetLabel, lang).trim()
    || (typeof manifest.entityId === "string" ? manifest.entityId : "");
  if (!label) throw new PresetImportError("invalid");
  const id = generateId();
  const { mapping, unsupported } = fromLinkrMapping(rawMapping, id, label);
  const entityId = [manifest.entityId, manifest.presetId, rawMapping.presetId]
    .find((v): v is string => typeof v === "string" && v.trim() !== "") ?? slugify(label);
  const description = pickLocalized(manifest.description ?? rawMapping.description, lang);
  const ddl = files[CONTENT_FILE.schemaDdl] ?? (typeof rawMapping.ddl === "string" ? rawMapping.ddl : undefined);
  const { ddl: _inline, ...mappingWithoutDdl } = rawMapping;
  const { mapping: _inlineMapping, ...manifestOnly } = manifest;

  const preset: SchemaPresetSaved = {
    id,
    label,
    mapping,
    entityId,
    // A tree published without a lineage gets one here, as Linkr's install does.
    lineageId: typeof manifest.lineageId === "string" && manifest.lineageId ? manifest.lineageId : generateId(),
    parentLineageId: typeof manifest.parentLineageId === "string" ? manifest.parentLineageId : null,
    ...(description ? { description } : {}),
    ...(typeof manifest.version === "string" ? { version: manifest.version } : {}),
    ...(typeof manifest.createdAt === "string" ? { createdAt: manifest.createdAt } : {}),
    ...(typeof manifest.createdBy === "string" && manifest.createdBy ? { createdBy: manifest.createdBy } : {}),
    ...(isObj(manifest.createdByDetails) ? { createdByDetails: authorDetailsFrom(manifest.createdByDetails, lang) } : {}),
    linkr: { manifest: manifestOnly, mapping: mappingWithoutDdl, ...(ddl ? { ddl } : {}) },
  };
  return { preset, unsupported };
}

/**
 * A schema from a single JSON file: what Study Designer exported before it wrote
 * Linkr's format (`{ label, mapping }`), a bare mapping (Study Designer's or
 * Linkr's `mapping.json`), or a Linkr manifest with its mapping inline.
 */
export function parsePresetJson(text: string, fileName: string, lang: string): ImportedPreset {
  const parsed = parseJson(text);
  if (!isObj(parsed)) throw new PresetImportError("invalid");
  if (parsed.type != null || parsed.entityId != null) {
    return parseLinkrPresetFiles({ [ENTITY_MANIFEST]: text }, lang);
  }
  const rawMapping = isObj(parsed.mapping) ? parsed.mapping : parsed;
  const isMapping = rawMapping.formatVersion === 2 || isObj(rawMapping.patientTable) || isObj(rawMapping.eventTables);
  if (!isMapping) throw new PresetImportError("invalid");
  const label = (typeof parsed.label === "string" && parsed.label.trim())
    || pickLocalized(rawMapping.presetLabel, lang).trim()
    || fileName.replace(/\.json$/i, "");
  const id = generateId();
  const { mapping, unsupported } = fromLinkrMapping(rawMapping, id, label);
  return {
    preset: { id, label, mapping, entityId: slugify(label), lineageId: generateId(), parentLineageId: null, version: "0.1.0" },
    unsupported,
  };
}

/**
 * A ZIP's text files by path. A single root folder (a ZIP of a folder, a forge's
 * "Download ZIP") is stripped, and macOS resource forks are skipped.
 */
export async function readZipTextFiles(data: Blob | ArrayBuffer | Uint8Array): Promise<Record<string, string>> {
  const zip = await loadZip(data);
  const entries = Object.values(zip.files).filter(
    (f) => !f.dir && !f.name.startsWith("__MACOSX/") && !f.name.split("/").pop()!.startsWith("._"),
  );
  const firstSlash = entries[0]?.name.indexOf("/") ?? -1;
  const root = firstSlash > 0 ? entries[0].name.slice(0, firstSlash + 1) : "";
  const strip = root && entries.every((f) => f.name.startsWith(root)) ? root : "";
  const files: Record<string, string> = {};
  for (const f of entries) files[f.name.slice(strip.length)] = await f.async("string");
  return files;
}

/** A schema from a file the user picked: a Linkr preset ZIP or a JSON file. */
export async function parsePresetFile(file: File, lang: string): Promise<ImportedPreset> {
  if (/\.json$/i.test(file.name)) return parsePresetJson(await file.text(), file.name, lang);
  let files: Record<string, string>;
  try {
    files = await readZipTextFiles(await file.arrayBuffer());
  } catch {
    throw new PresetImportError("invalid");
  }
  return parseLinkrPresetFiles(files, lang);
}
