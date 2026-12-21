import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localProtocolStore } from "./storage/protocol-store";
import { createExampleProtocol } from "./example-study";
import {
  customSectionsMarkdown,
  exportProjectsJson,
  exportSingleProjectJson,
  CORRUPT_KEY_PREFIX,
  importProjectsJson,
  loadState,
  mayOverwriteStored,
  ProtocolFileError,
  readState,
  readStoredProtocols,
  updateStoredProtocols,
} from "./persistence";
import { DATA_MODEL_LIBRARY_KEY, parseDataModelLibrary } from "./data-model-library";
import { legacyMimicIv } from "./testing/legacy-mappings";

const STORAGE_KEY = "linkr-study-designer";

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

describe("import / export", () => {
  it("round-trips a protocol unchanged", () => {
    const protocol = createExampleProtocol();
    expect(importProjectsJson(exportProjectsJson([protocol]))).toEqual([protocol]);
    expect(importProjectsJson(exportSingleProjectJson(protocol))).toEqual([protocol]);
  });

  it("keeps the mapping of a protocol saved on a model Study Designer no longer ships", () => {
    const protocol = { ...createExampleProtocol(), schema: legacyMimicIv() };
    const [p] = importProjectsJson(exportProjectsJson([protocol]));
    expect(p.schema).toEqual(legacyMimicIv());
    expect(p.schema.presetId).toBe("mimic-iv");
  });

  it("accepts a bare array of projects", () => {
    const protocol = createExampleProtocol();
    expect(importProjectsJson(JSON.stringify([protocol]))).toEqual([protocol]);
  });

  it("migrates the v1 `ethics` section to `regulatory`", () => {
    const [project] = importProjectsJson(JSON.stringify({ version: 1, projects: [{ id: "p", ethics: { content: "IRB" } }] }));
    expect(project).toMatchObject({ id: "p", lineageId: "p", regulatory: { content: "IRB" } });
    expect(project).not.toHaveProperty("ethics");
  });

  it("moves the custom sections of a protocol of before to the end of its README, each under its title", () => {
    const old = {
      ...createExampleProtocol(),
      readme: "# Study\n",
      customSections: [
        { id: "b", title: "Dissemination", content: "Articles.", order: 1 },
        { id: "a", title: "Data management plan", content: "See ![plan](attachments/plan.png).", order: 0 },
        { id: "c", title: "", content: "", order: 2 },
      ],
    };
    const [p] = importProjectsJson(JSON.stringify({ projects: [old] }));
    expect(p).not.toHaveProperty("customSections");
    // A README of before stands for both languages: the sections join each.
    const joined = "# Study\n\n## Data management plan\n\nSee ![plan](attachments/plan.png).\n\n## Dissemination\n\nArticles.";
    expect(p.readme).toEqual({ fr: joined, en: joined });
    // Empty ones leave the README as it was, or without one.
    const [q] = importProjectsJson(JSON.stringify({ projects: [{ ...createExampleProtocol(), customSections: [{ id: "c", title: "", content: " ", order: 0 }] }] }));
    expect(q).not.toHaveProperty("customSections");
    expect(q.readme).toEqual(createExampleProtocol().readme);
    expect(customSectionsMarkdown([{ title: "", content: "Untitled text" }, "x"])).toBe("Untitled text");
  });

  it("gives protocols saved before the description field an empty one", () => {
    const protocol = createExampleProtocol();
    const { description: _, ...legacyInfo } = protocol.generalInfo;
    const [project] = importProjectsJson(JSON.stringify({ version: 2, projects: [{ ...protocol, generalInfo: legacyInfo }] }));
    expect(project.generalInfo.description).toBe("");
  });

  it("gives protocols saved by an older version the sections and fields added since", () => {
    const old = createExampleProtocol() as unknown as Record<string, unknown>;
    delete old.references;
    delete old.anchors;
    delete (old.objectives as Record<string, unknown>).secondaryEndpoints;
    const [p] = importProjectsJson(JSON.stringify({ projects: [old] }));
    expect(p.references).toEqual([]);
    expect(p.anchors).toEqual([]);
    expect(p.objectives.secondaryEndpoints).toEqual([]);
    expect(p.objectives.primaryObjective).toBe(createExampleProtocol().objectives.primaryObjective);
  });

  it("gives protocols saved before the Data collection page the default columns", () => {
    const old = createExampleProtocol() as unknown as Record<string, unknown>;
    delete old.dataCollection;
    const [p] = importProjectsJson(JSON.stringify({ version: 2, projects: [old] }));
    expect(p.dataCollection.columns.map((c) => c.name)).toEqual([
      "patient_id",
      "hospitalization_id",
      "unit_stay_id",
      "birth_date",
      "hosp_admission_dt",
      "hosp_discharge_dt",
      "unit_admission_dt",
      "unit_discharge_dt",
    ]);
    expect(p.dataCollection.columns[0]).toMatchObject({ kind: "patient_id", label: "", builtIn: "patientId" });
  });

  it("keeps a protocol's own data collection columns, and repairs a malformed one", () => {
    const protocol = createExampleProtocol();
    const columns = [
      { id: "c1", name: "person_id", label: "Patient", kind: "patient_id" },
      { id: "c2", name: "care_site", kind: "unknown" },
    ];
    const [p] = importProjectsJson(JSON.stringify({ projects: [{ ...protocol, dataCollection: { columns } }] }));
    expect(p.dataCollection.columns).toEqual([
      { id: "c1", name: "person_id", label: "Patient", kind: "patient_id" },
      { id: "c2", name: "care_site", label: "", kind: "other" },
    ]);
  });

  it("still imports a full backup written at version 1 (`ethics`) and at version 2", () => {
    const protocol = createExampleProtocol();
    const { regulatory, ...rest } = protocol;
    const v1 = { version: 1, projects: [{ ...rest, ethics: regulatory }] };
    const v2 = { version: 2, projects: [protocol] };
    expect(importProjectsJson(JSON.stringify(v1))).toEqual([protocol]);
    expect(importProjectsJson(JSON.stringify(v2))).toEqual([protocol]);
  });

  it("imports a file of the previous Study Designer as one protocol", () => {
    const projects = importProjectsJson(JSON.stringify({ metadata: { title: "Old", acronym: "OLD" }, inclusion: [], exclusion: [] }));
    expect(projects).toHaveLength(1);
    expect(projects[0].generalInfo.acronym).toBe("OLD");
  });

  it("rejects a file that holds no project list", () => {
    expect(() => importProjectsJson(JSON.stringify({ foo: 1 }))).toThrow("Invalid import format");
    expect(() => importProjectsJson("not json")).toThrow();
  });

  it("drops what is no protocol, and refuses a list that holds none", () => {
    const protocol = createExampleProtocol();
    expect(importProjectsJson(JSON.stringify({ version: 2, projects: ["x", 3, null, protocol] }))).toEqual([protocol]);
    expect(() => importProjectsJson(JSON.stringify({ projects: ["x", 3] }))).toThrow(ProtocolFileError);
    expect(importProjectsJson(JSON.stringify({ projects: [] }))).toEqual([]);
  });

  it("gives a protocol with no id, or an id another one took, an id of its own", () => {
    const a = createExampleProtocol();
    const { id: _id, lineageId: _l, ...noId } = createExampleProtocol();
    const [first, second, third] = importProjectsJson(JSON.stringify([a, { ...a, lineageId: undefined, name: "dup" }, noId]));
    expect(first.id).toBe(a.id);
    expect(second.id).not.toBe(a.id);
    // A repeated id with no lineage is not taken for the first protocol.
    expect(second.lineageId).not.toBe(a.lineageId);
    expect(third.id).toEqual(expect.any(String));
    expect(third.lineageId).toBe(third.id);
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);
  });

  it("refuses a backup a later Study Designer wrote", () => {
    const err = (() => {
      try {
        importProjectsJson(JSON.stringify({ version: 99, projects: [createExampleProtocol()] }));
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ProtocolFileError);
    expect(err).toMatchObject({ code: "too-new", detail: "99" });
  });

  it("repairs a criteria tree the app could not walk: lists, string ids, bad nodes dropped", () => {
    const protocol = createExampleProtocol();
    const criteria = {
      kind: "group",
      id: 7,
      children: [
        { kind: "group", id: "g", label: 3, children: { not: "a list" } },
        { kind: "criterion", id: "c", type: "text", config: { description: "free" } },
        { kind: "criterion", id: "c", type: "age" },
        { kind: "criterion" },
        "junk",
        null,
      ],
    };
    const [p] = importProjectsJson(JSON.stringify([{ ...protocol, criteria, texts: { fr: { "criteria.c.description": "libre" } } }]));
    expect(p.criteria.id).toBe("7");
    expect(p.criteria.children.map((c) => c.kind)).toEqual(["group", "criterion", "criterion"]);
    const [group, text, age] = p.criteria.children;
    expect(group).toMatchObject({ id: "g", children: [] });
    expect(group).not.toHaveProperty("label");
    expect(text).toMatchObject({ id: "c", config: { description: "free" } });
    expect(age.id).not.toBe("c");
    expect(age).toMatchObject({ config: {} });
    expect(p.texts?.fr?.["criteria.c.description"]).toBe("libre");
  });

  it("gives a section of the wrong kind its default", () => {
    const [p] = importProjectsJson(JSON.stringify([{ ...createExampleProtocol(), generalInfo: "x", variables: { a: 1 }, anchors: [1, null], analysis: { analyses: "no" } }]));
    expect(p.generalInfo).toMatchObject({ title: "", description: "" });
    expect(p.variables).toEqual([]);
    expect(p.anchors).toEqual([]);
    expect(p.analysis.analyses).toEqual([]);
  });

  it("keeps an attachment's file name a name alone, unique, with a type, a safe name keeping its own", () => {
    const base = { size: 3, description: "", createdAt: "" };
    const [p] = importProjectsJson(JSON.stringify([{
      ...createExampleProtocol(),
      attachments: [
        { ...base, id: "a", fileName: "../../etc/fig 1.png" },
        { ...base, id: "b", fileName: "fig-1.png", mimeType: "image/png", translations: { en: { description: "Figure" } } },
        { ...base, id: "a", fileName: "again.pdf" },
        { ...base, fileName: "no-id.pdf" },
      ],
    }]));
    expect(p.attachments).toEqual([
      { ...base, id: "a", fileName: "fig-1-2.png", mimeType: "image/png" },
      { ...base, id: "b", fileName: "fig-1.png", mimeType: "image/png", translations: { en: { description: "Figure" } } },
    ]);
  });
});

describe("local storage", () => {
  beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it("starts with the protocols installed by default when nothing is stored: IMPACT, then the call's example", () => {
    const state = loadState();
    expect(state.projects.map((p) => p.generalInfo.acronym)).toEqual(["IMPACT", "READMIT"]);
    // Each under a new local id; the call's example on its template, its budget with it.
    expect(new Set(state.projects.map((p) => p.id)).size).toBe(2);
    expect(state.projects[1].template?.lineageId).toBe("sd-demo-call-digital-health-2027");
    expect(state.projects[1].budget?.lines.length).toBeGreaterThan(3);
    expect(state.view).toBe("dashboard");
  });

  it("reads and rewrites the stored protocols for a page outside the app, keeping the rest", () => {
    expect(readStoredProtocols()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, "{oops");
    expect(readStoredProtocols()).toEqual([]);
    const protocol = createExampleProtocol();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, projects: [protocol], editMode: true }));
    const raw = localStorage.getItem(STORAGE_KEY);
    updateStoredProtocols((projects) => projects);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    updateStoredProtocols((projects) => projects.map((p) => ({ ...p, badges: [] })));
    expect(readStoredProtocols()[0].badges).toEqual([]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).editMode).toBe(true);
  });

  it("keeps a stored value that is no state aside, shows no protocols and lets nothing overwrite it", () => {
    for (const raw of ["{oops", JSON.stringify({ projects: "nope" })]) {
      localStorage.clear();
      localStorage.setItem(STORAGE_KEY, raw);
      const load = readState();
      expect(load).toMatchObject({ source: "unreadable", raw });
      expect(load.state.projects).toEqual([]);
      expect(load.keptAside?.startsWith(CORRUPT_KEY_PREFIX)).toBe(true);
      expect(localStorage.getItem(load.keptAside!)).toBe(raw);
      // The stored value itself is untouched, and a second load reuses the copy.
      expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
      expect(readState().keptAside).toBe(load.keptAside);
      expect(localStorage.length).toBe(2);
    }
  });

  it("never lets a state it could neither read nor copy aside be overwritten", () => {
    localStorage.setItem(STORAGE_KEY, "{oops");
    const setItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k: string, v: string) => {
      if (k.startsWith(CORRUPT_KEY_PREFIX)) throw new Error("QuotaExceededError");
      setItem(k, v);
    };
    const load = readState();
    expect(load.keptAside).toBeNull();
    expect(mayOverwriteStored(load)).toBe(false);
    expect(mayOverwriteStored({ ...load, keptAside: "k" })).toBe(true);
    expect(mayOverwriteStored({ state: load.state, source: "stored", skipped: 0 })).toBe(true);
  });

  it("keeps the readable protocols of a stored state when one cannot be read, and copies the state aside", () => {
    const good = createExampleProtocol();
    const raw = JSON.stringify({ version: 2, projects: [null, good, "x", { ...createExampleProtocol(), id: "other", criteria: { kind: "group", id: "r", children: "oops" } }] });
    localStorage.setItem(STORAGE_KEY, raw);
    const load = readState();
    expect(load.source).toBe("stored");
    expect(load.skipped).toBe(2);
    expect(load.state.projects.map((p) => p.id)).toEqual([good.id, "other"]);
    // The repaired criteria tree walks.
    expect(load.state.projects[1].criteria.children).toEqual([]);
    expect(localStorage.getItem(load.keptAside!)).toBe(raw);
    expect(mayOverwriteStored(load)).toBe(true);
  });

  it("keeps a state a later Study Designer wrote aside before reading it", () => {
    const raw = JSON.stringify({ version: 99, projects: [createExampleProtocol()] });
    localStorage.setItem(STORAGE_KEY, raw);
    const load = readState();
    expect(load.state.projects).toHaveLength(1);
    expect(localStorage.getItem(load.keptAside!)).toBe(raw);
  });

  it("says when the browser refuses to save", async () => {
    const state = loadState();
    await expect(localProtocolStore.save(state)).resolves.toBeUndefined();
    localStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    await expect(localProtocolStore.save(state)).rejects.toThrow("QuotaExceededError");
  });

  it("reopens on the dashboard with the saved projects", async () => {
    const state = loadState();
    await localProtocolStore.save({ ...state, view: "editor", projects: [...state.projects, createExampleProtocol()] });
    const reloaded = loadState();
    expect(reloaded.view).toBe("dashboard");
    expect(reloaded.projects).toHaveLength(3);
  });

  it("gives a protocol stored before the Data collection page the default columns on load", () => {
    const state = loadState();
    const { dataCollection: _, ...old } = state.projects[0];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, projects: [old] }));
    expect(loadState().projects[0].dataCollection.columns).toHaveLength(8);
  });

  it("moves the data models of an older state to their own key, with a lineage and a readable id", async () => {
    const state = loadState();
    const mapping = state.projects[0].schema;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, customSchemaPresets: [{ id: "old-1", label: "Entrepôt", mapping }] }));
    const loaded = loadState();
    expect("customSchemaPresets" in loaded).toBe(false);
    const [model] = parseDataModelLibrary(localStorage.getItem(DATA_MODEL_LIBRARY_KEY));
    expect(model).toMatchObject({ id: "old-1", label: "Entrepôt", lineageId: "old-1", entityId: "entrepot" });
    // Saved again, the state no longer carries them; the library keeps them.
    await localProtocolStore.save(loaded);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).customSchemaPresets).toBeUndefined();
    expect(parseDataModelLibrary(localStorage.getItem(DATA_MODEL_LIBRARY_KEY))).toHaveLength(1);
  });

  it("keeps the library already stored over an older state's list", () => {
    const state = loadState();
    const mapping = state.projects[0].schema;
    localStorage.setItem(DATA_MODEL_LIBRARY_KEY, JSON.stringify({ version: 1, models: [{ id: "new", label: "Newer", mapping, entityId: "newer", lineageId: "lin-new" }] }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, customSchemaPresets: [{ id: "old-1", label: "Older", mapping }] }));
    expect("customSchemaPresets" in loadState()).toBe(false);
    expect(parseDataModelLibrary(localStorage.getItem(DATA_MODEL_LIBRARY_KEY)).map((m) => m.label)).toEqual(["Newer"]);
  });

  it("keeps an older state's data models when the browser refuses to store them elsewhere", () => {
    const state = loadState();
    const mapping = state.projects[0].schema;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, customSchemaPresets: [{ id: "old-1", label: "Entrepôt", mapping }] }));
    const storage = localStorage;
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (k: string, v: string) => {
      if (k === DATA_MODEL_LIBRARY_KEY) throw new Error("QuotaExceededError");
      setItem(k, v);
    };
    const loaded = loadState() as unknown as { customSchemaPresets?: unknown[] };
    expect(loaded.customSchemaPresets).toHaveLength(1);
  });
});
