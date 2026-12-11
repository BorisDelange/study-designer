import { describe, expect, it } from "vitest";
import { getPresetMapping } from "@/components/study-designer/schema/SchemaPresets";
import {
  createSchemaPreset,
  findExistingPreset,
  mappingOfPreset,
  migrateSchemaPresets,
  presetAsCopy,
  presetAsReplacement,
  uniqueEntityId,
} from "./schema-presets";

describe("uniqueEntityId", () => {
  it("slugifies and numbers a taken id", () => {
    expect(uniqueEntityId("Mon schéma", [])).toBe("mon-schema");
    expect(uniqueEntityId("Mon schéma", ["mon-schema", "mon-schema-2"])).toBe("mon-schema-3");
  });
});

describe("migrateSchemaPresets", () => {
  it("gives a schema saved before lineages its id as lineage and a readable id", () => {
    const mapping = getPresetMapping("omop-5.4");
    const presets = migrateSchemaPresets([
      { id: "a", label: "Local OMOP", mapping },
      { id: "b", label: "Local OMOP", mapping },
      { id: "c", label: "Kept", mapping, entityId: "kept", lineageId: "lin-c" },
    ]);
    expect(presets.map((p) => [p.lineageId, p.entityId])).toEqual([
      ["a", "local-omop"],
      ["b", "local-omop-2"],
      ["lin-c", "kept"],
    ]);
  });

  it("reads a missing list as empty", () => {
    expect(migrateSchemaPresets(undefined)).toEqual([]);
  });
});

describe("createSchemaPreset", () => {
  it("copies the mapping under a new identity", () => {
    const mapping = getPresetMapping("mimic-iv");
    const preset = createSchemaPreset("MIMIC local", mapping, [], "  notes ");
    expect(preset).toMatchObject({ label: "MIMIC local", entityId: "mimic-local", parentLineageId: null, description: "notes", version: "0.1.0" });
    expect(preset.lineageId).not.toBe(preset.id);
    expect(preset.mapping).toEqual(mapping);
    expect(preset.mapping).not.toBe(mapping);
  });
});

describe("import conflicts", () => {
  const mapping = getPresetMapping("omop-5.4");
  const local = { ...createSchemaPreset("OMOP", mapping, []), lineageId: "lin-1", entityId: "omop" };

  it("matches on lineage, then on readable id", () => {
    expect(findExistingPreset([local], { lineageId: "lin-1", entityId: "other" })).toBe(local);
    expect(findExistingPreset([local], { lineageId: "lin-2", entityId: "omop" })).toBe(local);
    expect(findExistingPreset([local], { lineageId: "lin-2", entityId: "other" })).toBeUndefined();
  });

  it("Replace keeps the local id; Keep both makes a schema of its own", () => {
    const incoming = { ...createSchemaPreset("OMOP v2", mapping, []), lineageId: "lin-1", entityId: "omop" };
    const replaced = presetAsReplacement(incoming, local);
    expect(replaced).toMatchObject({ id: local.id, label: "OMOP v2", lineageId: "lin-1" });
    expect(replaced.mapping.presetId).toBe(local.id);

    const copy = presetAsCopy(incoming, [local], "copy");
    expect(copy.id).not.toBe(incoming.id);
    expect(copy).toMatchObject({ label: "OMOP v2 (copy)", entityId: "omop-2", parentLineageId: "lin-1" });
    expect(copy.lineageId).not.toBe("lin-1");
    expect(copy.mapping.presetId).toBe(copy.id);
  });
});

describe("mappingOfPreset", () => {
  it("names the protocol's copy after the saved schema", () => {
    const preset = createSchemaPreset("Mine", getPresetMapping("omop-5.4"), []);
    const mapping = mappingOfPreset(preset);
    expect(mapping.presetId).toBe(preset.id);
    expect(mapping.presetLabel).toBe("Mine");
    expect(mapping.eventTables).not.toBe(preset.mapping.eventTables);
  });
});
