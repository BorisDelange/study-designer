import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { getPresetMapping } from "@/components/study-designer/schema/SchemaPresets";
import { canonicalSchemaMapping } from "./linkr-format";
import {
  PresetImportError,
  buildLinkrPresetZip,
  linkrPresetFiles,
  parseLinkrPresetFiles,
  parsePresetJson,
  pickLocalized,
  readZipTextFiles,
} from "./linkr-preset-io";
import { createSchemaPreset } from "./schema-presets";
import { validateSchemaPresetTree } from "./testing/linkr-validator";

type Obj = Record<string, unknown>;

/** A preset as Linkr's catalog publishes it (trimmed MIMIC-III): v1 mapping, DDL beside it. */
function catalogFiles(): Record<string, string> {
  return {
    "entity.json": JSON.stringify({
      entityId: "mimic-iii",
      type: "schema-preset",
      name: { en: "MIMIC-III", fr: "MIMIC-III" },
      description: { en: "MIMIC-III v1.4 native schema.", fr: "Schéma natif MIMIC-III v1.4." },
      createdAt: "2026-08-10T11:24:04.076Z",
      createdBy: "A. Author",
      organization: { id: "org-1", name: { en: "RiCDC" } },
      lineageId: "f9c208ba-9ac0-499c-9f5b-5dff107a6390",
      version: "0.1.0",
      license: { id: "MIT" },
      appVersion: "2.3.3",
    }),
    "mapping.json": JSON.stringify({
      patientTable: { table: "patients", idColumn: "subject_id", birthDateColumn: "dob", genderColumn: "gender", deathDateColumn: "dod" },
      visitTable: { table: "admissions", idColumn: "hadm_id", patientIdColumn: "subject_id", startDateColumn: "admittime", endDateColumn: "dischtime" },
      eventTables: {
        "Lab events": { table: "labevents", conceptIdColumn: "itemid", conceptDictionaryKey: "d_labitems", patientIdColumn: "subject_id", dateColumn: "charttime", valueColumn: "valuenum" },
      },
      genderValues: { male: "M", female: "F" },
      knownTables: ["patients", "admissions", "labevents"],
    }),
    "schema.ddl": "CREATE TABLE patients (subject_id INTEGER);\n",
  };
}

const errors = (files: Record<string, string>) => validateSchemaPresetTree(files).filter((i) => i.severity === "error");

describe("linkrPresetFiles", () => {
  it("writes a schema made here in Linkr 2.4.7's preset layout", () => {
    const preset = createSchemaPreset("Mon OMOP", getPresetMapping("omop-5.4"), [], "Entrepôt local");
    const files = linkrPresetFiles(preset);
    expect(Object.keys(files).sort()).toEqual(["entity.json", "mapping.json"]);

    const manifest = JSON.parse(files["entity.json"]) as Obj;
    expect(Object.keys(manifest)).toEqual([
      "entityId", "type", "name", "description", "createdAt", "lineageId", "parentLineageId", "version", "appVersion", "minAppVersion",
    ]);
    expect(manifest).toMatchObject({
      entityId: "mon-omop",
      type: "schema-preset",
      name: { en: "Mon OMOP", fr: "Mon OMOP" },
      description: { en: "Entrepôt local", fr: "Entrepôt local" },
      lineageId: preset.lineageId,
      parentLineageId: null,
      version: "0.1.0",
      appVersion: "2.4.7",
      minAppVersion: "2.4.3",
    });

    const mapping = JSON.parse(files["mapping.json"]) as Obj;
    expect(mapping.formatVersion).toBe(2);
    expect(mapping).not.toHaveProperty("presetId");
    expect(mapping).not.toHaveProperty("presetLabel");
    expect(files["mapping.json"]).toBe(JSON.stringify(canonicalSchemaMapping(mapping), null, 2));
    // Linkr's validator accepts it with nothing to report.
    expect(validateSchemaPresetTree(files)).toEqual([]);
  });

  it("gives back a Linkr preset as it came: mapping, DDL, author, organization, license", () => {
    const { preset } = parseLinkrPresetFiles(catalogFiles(), "fr");
    const files = linkrPresetFiles(preset);
    const source = catalogFiles();
    expect(files["schema.ddl"]).toBe(source["schema.ddl"]);
    expect(JSON.parse(files["mapping.json"])).toEqual(canonicalSchemaMapping(JSON.parse(source["mapping.json"])));
    const manifest = JSON.parse(files["entity.json"]) as Obj;
    expect(Object.keys(manifest)).toEqual([
      "entityId", "type", "name", "description", "createdAt", "createdBy", "organization",
      "lineageId", "parentLineageId", "version", "license", "appVersion", "minAppVersion",
    ]);
    expect(manifest).toMatchObject({
      entityId: "mimic-iii",
      name: { en: "MIMIC-III", fr: "MIMIC-III" },
      createdBy: "A. Author",
      organization: { id: "org-1", name: { en: "RiCDC" } },
      license: { id: "MIT" },
      lineageId: "f9c208ba-9ac0-499c-9f5b-5dff107a6390",
      appVersion: "2.4.7",
    });
    // A v1 mapping still imports in Linkr (it converts it); only warnings.
    expect(errors(files)).toEqual([]);
  });

  it("names a renamed schema by its new name", () => {
    const { preset } = parseLinkrPresetFiles(catalogFiles(), "fr");
    const manifest = JSON.parse(linkrPresetFiles({ ...preset, label: "MIMIC-III local" })["entity.json"]) as Obj;
    expect(manifest.name).toEqual({ en: "MIMIC-III local", fr: "MIMIC-III local" });
  });
});

describe("parseLinkrPresetFiles", () => {
  it("reads a catalog preset: identity, label in the page language, mapping, kept source", () => {
    const { preset, unsupported } = parseLinkrPresetFiles(catalogFiles(), "fr");
    expect(preset).toMatchObject({
      label: "MIMIC-III",
      entityId: "mimic-iii",
      lineageId: "f9c208ba-9ac0-499c-9f5b-5dff107a6390",
      parentLineageId: null,
      description: "Schéma natif MIMIC-III v1.4.",
      version: "0.1.0",
    });
    expect(preset.mapping.presetId).toBe(preset.id);
    expect(preset.mapping.eventTables["Lab events"].table).toBe("labevents");
    expect(preset.linkr?.ddl).toBe(catalogFiles()["schema.ddl"]);
    expect(unsupported).toEqual([]);
  });

  it("round-trips a schema made here", () => {
    const original = createSchemaPreset("Local", getPresetMapping("omop-5.3"), []);
    const { preset } = parseLinkrPresetFiles(linkrPresetFiles(original), "en");
    expect(preset).toMatchObject({ label: "Local", entityId: original.entityId, lineageId: original.lineageId });
    expect(preset.mapping.patientTable).toEqual(original.mapping.patientTable);
    expect(preset.mapping.eventTables.Measurement).toEqual(original.mapping.eventTables.Measurements);
  });

  it("carries who saved the schema to Linkr and back", () => {
    const authored = {
      createdBy: "Ada Lovelace",
      createdByDetails: { firstName: "Ada", lastName: "Lovelace", affiliation: "CHU de Rennes", orcid: "0000-0002-1825-0097" },
    };
    const original = createSchemaPreset("Local", getPresetMapping("omop-5.3"), [], "", authored);
    const files = linkrPresetFiles(original);
    expect(JSON.parse(files["entity.json"])).toMatchObject({
      createdBy: "Ada Lovelace",
      createdByDetails: { firstName: "Ada", affiliation: { en: "CHU de Rennes", fr: "CHU de Rennes" } },
    });
    expect(errors(files)).toEqual([]);
    expect(parseLinkrPresetFiles(files, "fr").preset).toMatchObject(authored);
  });

  it("reads a tree published before entity.json, with the mapping inline", () => {
    const mapping = JSON.parse(catalogFiles()["mapping.json"]);
    const { preset } = parseLinkrPresetFiles(
      { "preset.json": JSON.stringify({ presetId: "old", mapping: { ...mapping, presetLabel: { en: "Old" } } }) },
      "fr",
    );
    expect(preset.label).toBe("Old");
    expect(preset.entityId).toBe("old");
    expect(preset.lineageId).toEqual(expect.any(String));
  });

  it("refuses another kind of Linkr export, a newer format, and a tree with no mapping", () => {
    const project = { "entity.json": JSON.stringify({ entityId: "p", type: "project", name: { en: "P" } }) };
    expect(() => parseLinkrPresetFiles(project, "en")).toThrow(expect.objectContaining({ code: "wrong-type" }));
    const tooNew = { ...catalogFiles(), "entity.json": JSON.stringify({ entityId: "x", type: "schema-preset", name: { en: "X" }, minAppVersion: "9.0.0" }) };
    expect(() => parseLinkrPresetFiles(tooNew, "en")).toThrow(expect.objectContaining({ code: "too-new", detail: "9.0.0" }));
    const noMapping = { "entity.json": JSON.stringify({ entityId: "x", type: "schema-preset", name: { en: "X" } }) };
    expect(() => parseLinkrPresetFiles(noMapping, "en")).toThrow(PresetImportError);
    expect(() => parseLinkrPresetFiles({ "entity.json": "{" }, "en")).toThrow(expect.objectContaining({ code: "invalid" }));
  });
});

describe("parsePresetJson", () => {
  it("reads what Study Designer exported before (label and mapping)", () => {
    const mapping = getPresetMapping("mimic-iv");
    const { preset } = parsePresetJson(JSON.stringify({ label: "My MIMIC", mapping }), "schema-preset-My_MIMIC.json", "en");
    expect(preset.label).toBe("My MIMIC");
    expect(preset.entityId).toBe("my-mimic");
    expect(preset.lineageId).toEqual(expect.any(String));
    expect(preset.mapping.eventTables).toEqual(mapping.eventTables);
    expect(preset.linkr).toBeUndefined();
  });

  it("names a bare mapping after its file, and refuses anything else", () => {
    const { preset } = parsePresetJson(JSON.stringify({ formatVersion: 2 }), "warehouse.json", "en");
    expect(preset.label).toBe("warehouse");
    expect(() => parsePresetJson(JSON.stringify({ version: 2, projects: [] }), "backup.json", "en")).toThrow(PresetImportError);
  });
});

describe("ZIP", () => {
  it("exports `<entityId>.zip` and reads it back", async () => {
    const original = createSchemaPreset("Zip test", getPresetMapping("mimic-iv"), []);
    const { blob, filename } = await buildLinkrPresetZip(original);
    expect(filename).toBe("zip-test.zip");
    const files = await readZipTextFiles(await blob.arrayBuffer());
    expect(Object.keys(files).sort()).toEqual(["entity.json", "mapping.json"]);
    expect(parseLinkrPresetFiles(files, "en").preset.lineageId).toBe(original.lineageId);
  });

  it("strips a single root folder, as a forge's download has", async () => {
    const zip = new JSZip();
    for (const [path, content] of Object.entries(catalogFiles())) zip.file(`mimic-iii-main/${path}`, content);
    zip.file("__MACOSX/mimic-iii-main/._entity.json", "junk");
    const files = await readZipTextFiles(await zip.generateAsync({ type: "uint8array" }));
    expect(Object.keys(files).sort()).toEqual(["entity.json", "mapping.json", "schema.ddl"]);
  });
});

describe("pickLocalized", () => {
  it("prefers the language, then English, then any", () => {
    expect(pickLocalized({ en: "Hello", fr: "Bonjour" }, "fr")).toBe("Bonjour");
    expect(pickLocalized({ en: "Hello" }, "fr")).toBe("Hello");
    expect(pickLocalized({ de: "Hallo" }, "fr")).toBe("Hallo");
    expect(pickLocalized("plain", "fr")).toBe("plain");
    expect(pickLocalized(undefined, "fr")).toBe("");
  });
});
