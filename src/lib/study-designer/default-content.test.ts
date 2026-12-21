import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultCostTables, defaultLibraryTemplates, defaultProtocolFiles } from "./default-content";
import { defaultContentFileUrl } from "./default-template-files";
import { costLibraryOf, COST_REFERENCES_KEY, loadCostLibrary, saveCostLibrary } from "./cost-references";
import { loadTemplateLibrary, PROTOCOL_TEMPLATES_KEY, saveTemplateLibrary, templateLibraryOf } from "./protocol-template-library";
import { budgetUpdates } from "./budget";
import { defaultProtocols } from "./persistence";

describe("the content installed by default", () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, String(v)), removeItem: (k: string) => data.delete(k), clear: () => data.clear() });
    vi.stubGlobal("window", new EventTarget());
  });

  it("holds the call for projects, the demo cost grid and two protocols, as their repositories have them", () => {
    expect(defaultLibraryTemplates().map((e) => e.template.lineageId)).toEqual(["sd-demo-call-digital-health-2027"]);
    expect(defaultCostTables().map((e) => e.table.lineageId)).toEqual(["sd-demo-cost-grid"]);
    expect(defaultProtocolFiles()).toHaveLength(2);
    // The call's Word export ships with the app.
    const word = defaultLibraryTemplates()[0].template.exports?.find((e) => e.format === "docx");
    expect(word && defaultContentFileUrl(word.id)).toBeTruthy();
  });

  it("stands for a library never stored, and goes once the library is stored without it", () => {
    expect(loadCostLibrary().map((e) => e.table.lineageId)).toEqual(["sd-demo-cost-grid"]);
    expect(loadTemplateLibrary()).toHaveLength(1);
    saveCostLibrary([]);
    saveTemplateLibrary([]);
    expect(loadCostLibrary()).toEqual([]);
    expect(loadTemplateLibrary()).toEqual([]);
    // Reset: the keys gone, the content is back.
    localStorage.removeItem(COST_REFERENCES_KEY);
    localStorage.removeItem(PROTOCOL_TEMPLATES_KEY);
    expect(loadCostLibrary()).toHaveLength(1);
    expect(costLibraryOf("")).toEqual([]);
    expect(templateLibraryOf(null)).toHaveLength(1);
  });

  it("gives the call's example a budget copied from the demo grid, up to date with it", () => {
    const predire = defaultProtocols().find((p) => p.generalInfo.acronym === "PREDIRE")!;
    const lines = predire.budget!.lines;
    expect(lines.every((l) => l.source?.tableLineageId === "sd-demo-cost-grid")).toBe(true);
    expect(budgetUpdates(predire.budget!, defaultCostTables().map((e) => e.table))).toEqual([]);
  });
});
