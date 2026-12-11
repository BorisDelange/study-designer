import type { Authored } from "@/lib/user-profile";
import { createDefaultSchema } from "./defaults";
import { createSchemaPreset, mappingOfPreset, migrateSchemaPresets } from "./schema-presets";
import type { SchemaMapping, SchemaPresetSaved } from "./types";

/**
 * The user's data models (Linkr's schema presets): where a warehouse keeps patients,
 * visits, events and concepts. Managed on their own page (created, imported, or
 * installed from Linkr's catalog), chosen by each protocol, which keeps a copy of the
 * mapping (`StudyProtocol.schema`) for the SQL builder and for its backups to stay
 * complete on another computer. A new protocol starts on the default OMOP CDM v5.4
 * mapping (`createDefaultSchema`); the app ships no other model.
 *
 * Kept in `localStorage` `linkr-sd-data-models` as `{ version: 1, models }`, read by
 * the data models page and the protocol app alike (`useDataModelLibrary`): one source
 * of truth, followed across tabs. Until this key existed, they were the app state's
 * `customSchemaPresets`; `adoptLegacyDataModels` moves them here.
 */

export const DATA_MODEL_LIBRARY_KEY = "linkr-sd-data-models";
/** Sent on `window` when the library is saved, so every screen of this tab follows. */
export const DATA_MODEL_LIBRARY_CHANGED_EVENT = "study-designer:data-models-changed";
export const DATA_MODEL_LIBRARY_VERSION = 1;
/** The protocol app's state (`persistence.ts`), where the models were kept before. */
const APP_STATE_KEY = "linkr-study-designer";

function modelsOf(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as { models?: unknown }).models)) {
    return (parsed as { models: unknown[] }).models;
  }
  return null;
}

function isModel(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.label === "string" && !!v.mapping && typeof v.mapping === "object";
}

/** The stored library; empty when nothing (or nothing readable) is stored. */
export function parseDataModelLibrary(raw: string | null): SchemaPresetSaved[] {
  if (!raw) return [];
  try {
    return migrateSchemaPresets((modelsOf(JSON.parse(raw)) ?? []).filter(isModel));
  } catch {
    return [];
  }
}

export function serializeDataModelLibrary(models: SchemaPresetSaved[]): string {
  return JSON.stringify({ version: DATA_MODEL_LIBRARY_VERSION, models });
}

/** The models still in the app's state, from before they had their own key. */
function readLegacyModels(): unknown {
  try {
    const raw = localStorage.getItem(APP_STATE_KEY);
    return raw ? (JSON.parse(raw) as { customSchemaPresets?: unknown })?.customSchemaPresets : undefined;
  } catch {
    return undefined;
  }
}

/** The library as stored; the app state's older list while the move has not happened yet. */
export function loadDataModelLibrary(): SchemaPresetSaved[] {
  try {
    const raw = localStorage.getItem(DATA_MODEL_LIBRARY_KEY);
    if (raw !== null) return parseDataModelLibrary(raw);
    const legacy = readLegacyModels();
    return Array.isArray(legacy) ? migrateSchemaPresets(legacy.filter(isModel)) : [];
  } catch {
    return [];
  }
}

/** Throws when the browser refuses to store (private browsing, quota). */
export function saveDataModelLibrary(models: SchemaPresetSaved[]): void {
  localStorage.setItem(DATA_MODEL_LIBRARY_KEY, serializeDataModelLibrary(models));
  window.dispatchEvent(new Event(DATA_MODEL_LIBRARY_CHANGED_EVENT));
}

export function clearDataModelLibrary(): void {
  try {
    localStorage.removeItem(DATA_MODEL_LIBRARY_KEY);
    window.dispatchEvent(new Event(DATA_MODEL_LIBRARY_CHANGED_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Moves the models of an older app state (`customSchemaPresets`) to the library's own
 * key, unless the library is already stored there (it wins: it is newer). True when
 * the older list can be dropped from the state: moved, already moved, or empty; false
 * when the browser refused to store it, so nothing is lost.
 */
export function adoptLegacyDataModels(legacy: unknown): boolean {
  try {
    if (localStorage.getItem(DATA_MODEL_LIBRARY_KEY) !== null) return true;
    if (!Array.isArray(legacy) || legacy.length === 0) return true;
    localStorage.setItem(DATA_MODEL_LIBRARY_KEY, serializeDataModelLibrary(migrateSchemaPresets(legacy.filter(isModel))));
    return true;
  } catch {
    return false;
  }
}

/** `adoptLegacyDataModels` from the stored app state, for a page that does not load it. True when it wrote. */
export function adoptStoredLegacyDataModels(): boolean {
  try {
    if (localStorage.getItem(DATA_MODEL_LIBRARY_KEY) !== null) return false;
    const legacy = readLegacyModels();
    if (!Array.isArray(legacy) || legacy.length === 0) return false;
    return adoptLegacyDataModels(legacy);
  } catch {
    return false;
  }
}

// ── Comparing and editing ──

/** A value with its object keys sorted, so two mappings compare whatever their key order. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>).sort().map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** Same tables and columns: the name and id a mapping carries are left out. */
export function sameMapping(a: SchemaMapping, b: SchemaMapping): boolean {
  const strip = ({ presetId: _id, presetLabel: _label, ...rest }: SchemaMapping) => canonical(rest);
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}

/**
 * The model with a new mapping, edited on the data models page. A model imported
 * from Linkr then exports this mapping instead of the Linkr file it came with (whose
 * parts Study Designer cannot show are dropped); its manifest and DDL are kept.
 */
export function withMapping(model: SchemaPresetSaved, mapping: SchemaMapping, now = new Date()): SchemaPresetSaved {
  const next: SchemaPresetSaved = {
    ...model,
    mapping: { ...structuredClone(mapping), presetId: model.id as SchemaMapping["presetId"], presetLabel: model.label },
    updatedAt: now.toISOString(),
  };
  if (model.linkr) {
    const { mapping: _dropped, ...rest } = model.linkr;
    next.linkr = rest;
  }
  return next;
}

/** The model under a new name and description; the mapping carries the name too. */
export function renameDataModel(model: SchemaPresetSaved, label: string, description: string, now = new Date()): SchemaPresetSaved {
  const { description: _old, ...rest } = model;
  const trimmed = description.trim();
  return {
    ...rest,
    label: label.trim(),
    ...(trimmed ? { description: trimmed } : {}),
    mapping: { ...model.mapping, presetLabel: label.trim() },
    updatedAt: now.toISOString(),
  };
}

/**
 * A copy of a model: a model of its own, with a new lineage that records where it
 * came from, and no Linkr files.
 */
export function duplicateDataModel(
  source: { label: string; mapping: SchemaMapping; description?: string; lineageId?: string },
  models: SchemaPresetSaved[],
  copyLabel: string,
  authored?: Authored,
): SchemaPresetSaved {
  const copy = createSchemaPreset(`${source.label} (${copyLabel})`, source.mapping, models, source.description ?? "", authored);
  return { ...copy, mapping: mappingOfPreset(copy), parentLineageId: source.lineageId ?? null };
}

/** A new model from a mapping (a protocol's own, or a blank start), its mapping named after it. */
export function newDataModel(
  label: string,
  mapping: SchemaMapping,
  models: SchemaPresetSaved[],
  description = "",
  authored?: Authored,
): SchemaPresetSaved {
  const model = createSchemaPreset(label.trim(), mapping, models, description, authored);
  return { ...model, mapping: mappingOfPreset(model) };
}

/** The library with `model` in place of the one of the same id, or added. */
export function upsertDataModel(models: SchemaPresetSaved[], model: SchemaPresetSaved): SchemaPresetSaved[] {
  return models.some((m) => m.id === model.id) ? models.map((m) => (m.id === model.id ? model : m)) : [...models, model];
}

/** By name, as a list reads. */
export function sortDataModels(models: SchemaPresetSaved[]): SchemaPresetSaved[] {
  return [...models].sort((a, b) => a.label.localeCompare(b.label));
}

/** Every word of the search in the model's name, description or tables. Accents and case are ignored. */
export function matchesDataModelSearch(model: { label: string; description?: string; mapping: SchemaMapping }, search: string): boolean {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const m = model.mapping;
  const text = fold(
    [model.label, model.description, m.patientTable.table, m.visitTable.table, ...Object.keys(m.eventTables), ...Object.values(m.eventTables).map((e) => e.table)]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((w) => text.includes(w));
}

// ── A protocol's data model ──

export interface DataModelRef {
  id: string;
  label: string;
  mapping: SchemaMapping;
}

/** The id of the mapping a new protocol starts on (`createDefaultSchema`). */
export const DEFAULT_DATA_MODEL_ID = "omop-5.4";

/** The default OMOP CDM v5.4 mapping, untouched. */
export function isDefaultMapping(schema: SchemaMapping): boolean {
  return schema.presetId === DEFAULT_DATA_MODEL_ID && sameMapping(schema, createDefaultSchema());
}

export type ProtocolDataModel =
  /** The default OMOP CDM v5.4 mapping a new protocol starts on, untouched. */
  | { kind: "default" }
  /** A model of the library: `outdated` when the model changed since the protocol took it. */
  | { kind: "library"; model: DataModelRef; outdated: boolean }
  /** A mapping edited in the protocol itself (before data models had their page). */
  | { kind: "custom" }
  /**
   * A model the library does not hold: deleted, from another browser, or one of the
   * models Study Designer once shipped (`omop-5.3`, `mimic-iv`, `mimic-iii`, an edited
   * `omop-5.4`), whose copy the protocol keeps unchanged.
   */
  | { kind: "missing" };

/**
 * Which data model a protocol uses, from the copy it keeps (`schema.presetId`):
 * one of the library, the untouched default, a mapping of its own, or a model this
 * browser does not hold.
 */
export function protocolDataModel(schema: SchemaMapping, models: SchemaPresetSaved[]): ProtocolDataModel {
  if (schema.presetId === "custom") return { kind: "custom" };
  const saved = models.find((m) => m.id === schema.presetId);
  if (!saved) return isDefaultMapping(schema) ? { kind: "default" } : { kind: "missing" };
  return {
    kind: "library",
    model: { id: saved.id, label: saved.label, mapping: mappingOfPreset(saved) },
    outdated: !sameMapping(saved.mapping, schema),
  };
}

/** What a mapping covers, for a summary: its tables, in the order the SQL reads them. */
export function mappingSummary(mapping: SchemaMapping): {
  patient: string;
  visit: string;
  events: { label: string; table: string }[];
  concepts: string[];
} {
  return {
    patient: mapping.patientTable.table,
    visit: mapping.visitTable.table,
    events: Object.entries(mapping.eventTables).map(([label, e]) => ({ label, table: e.table })),
    concepts: mapping.conceptTables.map((c) => c.table).filter(Boolean),
  };
}
