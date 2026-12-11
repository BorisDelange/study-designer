import type { Authored } from "@/lib/user-profile";
import { generateId } from "./defaults";
import { slugify } from "./linkr-format";
import type { SchemaMapping, SchemaPresetSaved } from "./types";

/**
 * A user's saved schemas, on the model of Linkr's schema presets: a readable
 * `entityId` and a `lineageId` that survives renames, exports and imports, so
 * importing a schema already here is recognized and asked about (replace it or
 * keep both), as for a protocol (`import-merge.ts`).
 */

/** `base`, or `base-2`, `base-3`… : the first one no saved schema uses. */
export function uniqueEntityId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const root = slugify(base);
  let id = root;
  for (let n = 2; used.has(id); n++) id = `${root}-${n}`;
  return id;
}

/**
 * A schema saved before lineages: its id becomes its lineage (as for a protocol)
 * and its label its readable id. Mutates and returns `preset`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrateSchemaPreset(preset: any, takenEntityIds: Set<string>): SchemaPresetSaved {
  if (typeof preset.lineageId !== "string" || !preset.lineageId) {
    preset.lineageId = typeof preset.id === "string" ? preset.id : generateId();
  }
  if (typeof preset.entityId !== "string" || !preset.entityId) {
    preset.entityId = uniqueEntityId(preset.label || "schema", takenEntityIds);
  }
  takenEntityIds.add(preset.entityId);
  return preset as SchemaPresetSaved;
}

/** Every saved schema migrated (see `migrateSchemaPreset`). */
export function migrateSchemaPresets(presets: unknown): SchemaPresetSaved[] {
  if (!Array.isArray(presets)) return [];
  const taken = new Set<string>(
    presets.map((p) => (p && typeof p.entityId === "string" ? p.entityId : "")).filter(Boolean),
  );
  return presets.filter((p) => p && typeof p === "object").map((p) => migrateSchemaPreset(p, taken));
}

/** A new saved schema from a protocol's current mapping. */
export function createSchemaPreset(
  label: string,
  mapping: SchemaMapping,
  presets: SchemaPresetSaved[],
  description = "",
  authored?: Authored,
): SchemaPresetSaved {
  const id = generateId();
  return {
    id,
    label,
    mapping: structuredClone(mapping),
    entityId: uniqueEntityId(label, presets.map((p) => p.entityId)),
    lineageId: generateId(),
    parentLineageId: null,
    ...(description.trim() ? { description: description.trim() } : {}),
    version: "0.1.0",
    createdAt: new Date().toISOString(),
    ...authored,
  };
}

/** The mapping a protocol takes when it uses a saved schema: a copy, named after it. */
export function mappingOfPreset(preset: SchemaPresetSaved): SchemaMapping {
  return { ...structuredClone(preset.mapping), presetId: preset.id as SchemaMapping["presetId"], presetLabel: preset.label };
}

/** The saved schema an imported one is a version of: same lineage, else same readable id. */
export function findExistingPreset(
  presets: SchemaPresetSaved[],
  incoming: Pick<SchemaPresetSaved, "lineageId" | "entityId">,
): SchemaPresetSaved | undefined {
  return (
    presets.find((p) => incoming.lineageId && p.lineageId === incoming.lineageId)
    ?? presets.find((p) => incoming.entityId && p.entityId === incoming.entityId)
  );
}

/** Split imported schemas into ones to add as they are and ones already saved (`findExistingPreset`). */
export function partitionPresetImport(
  presets: SchemaPresetSaved[],
  incoming: SchemaPresetSaved[],
): { fresh: SchemaPresetSaved[]; conflicts: { incoming: SchemaPresetSaved; existing: SchemaPresetSaved }[] } {
  const fresh: SchemaPresetSaved[] = [];
  const conflicts: { incoming: SchemaPresetSaved; existing: SchemaPresetSaved }[] = [];
  for (const p of incoming) {
    const existing = findExistingPreset(presets, p);
    if (existing) conflicts.push({ incoming: p, existing });
    // The same schema twice in one import: the second becomes a schema of its own.
    else if (findExistingPreset(fresh, p)) {
      fresh.push({ ...p, entityId: uniqueEntityId(p.entityId, [...presets, ...fresh].map((x) => x.entityId)), lineageId: generateId(), parentLineageId: p.lineageId });
    } else fresh.push(p);
  }
  return { fresh, conflicts };
}

/** "Replace": the file's version, under the local id. */
export function presetAsReplacement(incoming: SchemaPresetSaved, existing: SchemaPresetSaved): SchemaPresetSaved {
  return {
    ...incoming,
    id: existing.id,
    mapping: { ...incoming.mapping, presetId: existing.id as SchemaMapping["presetId"] },
  };
}

/**
 * "Keep both": the file's version as a schema of its own: new id, readable id and
 * lineage, recording the lineage it was copied from.
 */
export function presetAsCopy(
  incoming: SchemaPresetSaved,
  presets: SchemaPresetSaved[],
  copyLabel: string,
): SchemaPresetSaved {
  const id = generateId();
  const label = `${incoming.label} (${copyLabel})`;
  return {
    ...incoming,
    id,
    label,
    mapping: { ...incoming.mapping, presetId: id as SchemaMapping["presetId"], presetLabel: label },
    entityId: uniqueEntityId(incoming.entityId || label, presets.map((p) => p.entityId)),
    lineageId: generateId(),
    parentLineageId: incoming.lineageId,
  };
}
