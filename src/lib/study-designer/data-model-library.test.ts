import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultSchema } from "./defaults";
import {
  DATA_MODEL_LIBRARY_CHANGED_EVENT,
  DATA_MODEL_LIBRARY_KEY,
  adoptLegacyDataModels,
  adoptStoredLegacyDataModels,
  isDefaultMapping,
  dataModelStore,
  mappingSummary,
  matchesDataModelSearch,
  newDataModel,
  parseDataModelLibrary,
  protocolDataModel,
  sameMapping,
  serializeDataModelLibrary,
  upsertDataModel,
} from "./data-model-library";
import { parseLinkrPresetFiles } from "./linkr-preset-io";
import { mappingOfPreset, presetAsReplacement } from "./schema-presets";
import { legacyMimicIv } from "./testing/legacy-mappings";

const APP_STATE_KEY = "linkr-study-designer";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

const omop = () => createDefaultSchema();

describe("storage", () => {
  let events: number;
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    const target = new EventTarget();
    events = 0;
    target.addEventListener(DATA_MODEL_LIBRARY_CHANGED_EVENT, () => events++);
    vi.stubGlobal("window", target);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("round-trips the library and tells the other screens", async () => {
    const model = newDataModel("Entrepôt", omop(), []);
    await dataModelStore.write([model]);
    expect(events).toBe(1);
    expect((await dataModelStore.read())).toEqual([model]);
    expect(JSON.parse(localStorage.getItem(DATA_MODEL_LIBRARY_KEY)!).version).toBe(1);
  });

  it("reads nothing readable as an empty library, and drops entries that are not models", () => {
    expect(parseDataModelLibrary(null)).toEqual([]);
    expect(parseDataModelLibrary("{oops")).toEqual([]);
    expect(parseDataModelLibrary(JSON.stringify({ version: 1, models: [{ id: "x" }, null] }))).toEqual([]);
  });

  it("reads a bare list and gives a model saved before lineages its id as lineage", () => {
    const [m] = parseDataModelLibrary(JSON.stringify([{ id: "a", label: "Local OMOP", mapping: omop() }]));
    expect(m).toMatchObject({ lineageId: "a", entityId: "local-omop" });
  });

  it("reads an older app state's models until they are moved", async () => {
    localStorage.setItem(APP_STATE_KEY, JSON.stringify({ projects: [], customSchemaPresets: [{ id: "a", label: "Old", mapping: omop() }] }));
    expect((await dataModelStore.read()).map((m) => m.label)).toEqual(["Old"]);
    expect(localStorage.getItem(DATA_MODEL_LIBRARY_KEY)).toBeNull();
    expect(adoptStoredLegacyDataModels()).toBe(true);
    expect(parseDataModelLibrary(localStorage.getItem(DATA_MODEL_LIBRARY_KEY)).map((m) => m.label)).toEqual(["Old"]);
    // Done once: the library's key now wins.
    expect(adoptStoredLegacyDataModels()).toBe(false);
  });

  it("adopts nothing over a stored library, and an empty list needs no move", async () => {
    await dataModelStore.write([]);
    expect(adoptLegacyDataModels([{ id: "a", label: "Old", mapping: omop() }])).toBe(true);
    expect((await dataModelStore.read())).toEqual([]);
    localStorage.clear();
    expect(adoptLegacyDataModels(undefined)).toBe(true);
    expect(adoptLegacyDataModels([])).toBe(true);
    expect(localStorage.getItem(DATA_MODEL_LIBRARY_KEY)).toBeNull();
  });

  it("serializes as { version, models }", () => {
    expect(JSON.parse(serializeDataModelLibrary([]))).toEqual({ version: 1, models: [] });
  });
});

describe("storing", () => {
  it("names a new model's mapping after it", () => {
    const m = newDataModel("  Entrepôt  ", omop(), []);
    expect(m.label).toBe("Entrepôt");
    expect(m.mapping).toMatchObject({ presetId: m.id, presetLabel: "Entrepôt" });
    expect(m.entityId).toBe("entrepot");
  });

  it("starts a model from the default mapping, as a model of its own", () => {
    const m = newDataModel("Mon OMOP", createDefaultSchema(), []);
    expect(m.mapping.presetId).toBe(m.id);
    expect(m.parentLineageId).toBeNull();
    expect(sameMapping(m.mapping, createDefaultSchema())).toBe(true);
    expect(isDefaultMapping(m.mapping)).toBe(false);
  });

  it("replaces a model of the same id, else adds it", () => {
    const a = newDataModel("A", omop(), []);
    const b = newDataModel("B", omop(), [a]);
    expect(upsertDataModel([a], { ...a, label: "A2" }).map((m) => m.label)).toEqual(["A2"]);
    expect(upsertDataModel([a], b)).toHaveLength(2);
  });

  it("searches names, descriptions and tables, accents aside", () => {
    const m = newDataModel("Entrepôt du CHU", legacyMimicIv(), [], "Réanimation");
    expect(matchesDataModelSearch(m, "entrepot chu")).toBe(true);
    expect(matchesDataModelSearch(m, "reanimation")).toBe(true);
    expect(matchesDataModelSearch(m, "labevents")).toBe(true);
    expect(matchesDataModelSearch(m, "omop")).toBe(false);
    expect(matchesDataModelSearch(m, "  ")).toBe(true);
  });
});

describe("sameMapping", () => {
  it("leaves out the name and id, and the order of keys", () => {
    const a = omop();
    const b = { ...structuredClone(a), presetId: "custom" as const, presetLabel: "Other" };
    expect(sameMapping(a, b)).toBe(true);
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as typeof a;
    expect(sameMapping(a, reordered)).toBe(true);
    expect(sameMapping(a, { ...a, patientTable: { ...a.patientTable, table: "patients" } })).toBe(false);
  });

  it("tells the untouched default mapping apart", () => {
    expect(isDefaultMapping(createDefaultSchema())).toBe(true);
    expect(isDefaultMapping({ ...createDefaultSchema(), presetLabel: "Renamed" })).toBe(true);
    expect(isDefaultMapping({ ...createDefaultSchema(), presetId: "omop-5.3" })).toBe(false);
    expect(isDefaultMapping({ ...createDefaultSchema(), patientTable: { ...createDefaultSchema().patientTable, table: "patients" } })).toBe(false);
  });
});

describe("protocolDataModel", () => {
  const saved = newDataModel("Entrepôt", omop(), []);

  it("reads a new protocol's untouched mapping as the default", () => {
    expect(protocolDataModel(createDefaultSchema(), [])).toEqual({ kind: "default" });
    expect(protocolDataModel(createDefaultSchema(), [saved])).toEqual({ kind: "default" });
  });

  it("recognizes a model of the library, renamed or changed since", () => {
    const copy = mappingOfPreset(saved);
    expect(protocolDataModel(copy, [saved])).toMatchObject({ kind: "library", outdated: false });
    expect(protocolDataModel(copy, [{ ...saved, label: "Renamed" }])).toMatchObject({ kind: "library", outdated: false, model: { label: "Renamed" } });
    // A newer version imported over it ("Replace", or a catalog update).
    const { preset: incoming } = parseLinkrPresetFiles({
      "entity.json": JSON.stringify({ entityId: "entrepot", type: "schema-preset", name: { en: "Entrepôt" }, lineageId: saved.lineageId, version: "0.2.0" }),
      "mapping.json": JSON.stringify({ formatVersion: 2, patient: { from: { table: "person", alias: "p" }, fields: { patient_id: "p.person_id" } } }),
    }, "en");
    const changed = presetAsReplacement(incoming, saved);
    const status = protocolDataModel(copy, [changed]);
    expect(status).toMatchObject({ kind: "library", outdated: true });
    expect(status.kind === "library" && status.model.mapping.eventTables).toEqual({});
  });

  it("tells a mapping of the protocol's own from a model this browser does not hold", () => {
    expect(protocolDataModel({ ...omop(), presetId: "custom" }, [saved])).toEqual({ kind: "custom" });
    expect(protocolDataModel(mappingOfPreset(saved), [])).toEqual({ kind: "missing" });
  });

  it("reads a model Study Designer once shipped as one this browser does not hold", () => {
    const edited = { ...createDefaultSchema(), visitTable: { ...createDefaultSchema().visitTable, table: "visits" } };
    expect(protocolDataModel(edited, [saved])).toEqual({ kind: "missing" });
    expect(protocolDataModel({ ...createDefaultSchema(), presetId: "omop-5.3", presetLabel: "OMOP CDM v5.3" }, [])).toEqual({ kind: "missing" });
    expect(protocolDataModel(legacyMimicIv(), [saved])).toEqual({ kind: "missing" });
    expect(protocolDataModel({ ...legacyMimicIv(), presetId: "mimic-iii", presetLabel: "MIMIC-III" }, [])).toEqual({ kind: "missing" });
  });
});

describe("mappingSummary", () => {
  it("lists the tables the SQL reads", () => {
    const s = mappingSummary(omop());
    expect(s.patient).toBe("person");
    expect(s.visit).toBe("visit_occurrence");
    expect(s.events.find((e) => e.label === "Measurements")?.table).toBe("measurement");
    expect(s.concepts).toEqual(["concept"]);
  });
});
