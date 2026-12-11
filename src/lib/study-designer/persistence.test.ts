import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createExampleProtocol } from "./example-study";
import {
  exportProjectsJson,
  exportSingleProjectJson,
  importProjectsJson,
  loadState,
  saveState,
} from "./persistence";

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

  it("accepts a bare array of projects", () => {
    const protocol = createExampleProtocol();
    expect(importProjectsJson(JSON.stringify([protocol]))).toEqual([protocol]);
  });

  it("migrates the v1 `ethics` section to `regulatory`", () => {
    const [project] = importProjectsJson(JSON.stringify({ version: 1, projects: [{ id: "p", ethics: { content: "IRB" } }] }));
    expect(project).toMatchObject({ id: "p", lineageId: "p", regulatory: { content: "IRB" } });
    expect(project).not.toHaveProperty("ethics");
  });

  it("gives protocols saved before the description field an empty one", () => {
    const protocol = createExampleProtocol();
    const { description: _, ...legacyInfo } = protocol.generalInfo;
    const [project] = importProjectsJson(JSON.stringify({ version: 2, projects: [{ ...protocol, generalInfo: legacyInfo }] }));
    expect(project.generalInfo.description).toBe("");
  });

  it("gives protocols saved by an older version the sections and fields added since", () => {
    const old = createExampleProtocol() as unknown as Record<string, unknown>;
    delete old.customSections;
    delete old.references;
    delete old.anchors;
    delete (old.objectives as Record<string, unknown>).secondaryEndpoints;
    const [p] = importProjectsJson(JSON.stringify({ projects: [old] }));
    expect(p.customSections).toEqual([]);
    expect(p.references).toEqual([]);
    expect(p.anchors).toEqual([]);
    expect(p.objectives.secondaryEndpoints).toEqual([]);
    expect(p.objectives.primaryObjective).toBe(createExampleProtocol().objectives.primaryObjective);
  });

  it("rejects a file that holds no project list", () => {
    expect(() => importProjectsJson(JSON.stringify({ foo: 1 }))).toThrow("Invalid import format");
    expect(() => importProjectsJson("not json")).toThrow();
  });
});

describe("local storage", () => {
  beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it("starts with the example study when nothing is stored", () => {
    const state = loadState();
    expect(state.projects).toHaveLength(1);
    expect(state.view).toBe("dashboard");
  });

  it("falls back to the initial state on corrupt data", () => {
    localStorage.setItem(STORAGE_KEY, "{oops");
    expect(loadState().projects).toHaveLength(1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects: "nope" }));
    expect(loadState().projects).toHaveLength(1);
  });

  it("reopens on the dashboard with the saved projects", () => {
    const state = loadState();
    saveState({ ...state, view: "editor", projects: [...state.projects, createExampleProtocol()] });
    const reloaded = loadState();
    expect(reloaded.view).toBe("dashboard");
    expect(reloaded.projects).toHaveLength(2);
  });

  it("gives schemas saved before lineages a lineage and a readable id", () => {
    const state = loadState();
    const mapping = state.projects[0].schema;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, customSchemaPresets: [{ id: "old-1", label: "Entrepôt", mapping }] }));
    const [preset] = loadState().customSchemaPresets;
    expect(preset).toMatchObject({ id: "old-1", label: "Entrepôt", lineageId: "old-1", entityId: "entrepot" });
  });
});
