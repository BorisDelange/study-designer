import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultCostTables, defaultLibraryTemplates, defaultProtocolFiles, templatesOf } from "./default-content";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { preferredTemplateId } from "./template-picking";
import { defaultContentFileUrl } from "./default-template-files";
import { costLibraryOf, costLibraryStore, COST_REFERENCES_KEY } from "./cost-references";
import { PROTOCOL_TEMPLATES_KEY, templateLibraryOf, templateLibraryStore } from "./protocol-template-library";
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

  it("marks the template its content prefers, one at most, which new protocols then start with", () => {
    const file = (id: string) => ({ template: { ...structuredClone(DEFAULT_TEMPLATE), id, lineageId: `lin-${id}` } });
    const library = templatesOf({ templates: [{ folder: "a", file: file("a") }, { folder: "b", preferred: true, file: file("b") }, { folder: "c", preferred: true, file: file("c") }] });
    expect(library.map((e) => e.preferred ?? false)).toEqual([false, true, false]);
    expect(preferredTemplateId(library)).toBe("b");
    expect(defaultLibraryTemplates().some((e) => e.preferred)).toBe(false);
  });

  it("stands for a library never stored, and goes once the library is stored without it", async () => {
    expect((await costLibraryStore.read()).map((e) => e.table.lineageId)).toEqual(["sd-demo-cost-grid"]);
    expect(await templateLibraryStore.read()).toHaveLength(1);
    await costLibraryStore.write([]);
    await templateLibraryStore.write([]);
    expect(await costLibraryStore.read()).toEqual([]);
    expect(await templateLibraryStore.read()).toEqual([]);
    // Reset: the keys gone, the content is back.
    localStorage.removeItem(COST_REFERENCES_KEY);
    localStorage.removeItem(PROTOCOL_TEMPLATES_KEY);
    expect(await costLibraryStore.read()).toHaveLength(1);
    expect(costLibraryOf("")).toEqual([]);
    expect(templateLibraryOf(null)).toHaveLength(1);
  });

  it("gives the call's example a budget copied from the demo grid, up to date with it", () => {
    const readmit = defaultProtocols().find((p) => p.generalInfo.acronym === "READMIT")!;
    const lines = readmit.budget!.lines;
    expect(lines.every((l) => l.source?.tableLineageId === "sd-demo-cost-grid")).toBe(true);
    expect(budgetUpdates(readmit.budget!, defaultCostTables().map((e) => e.table))).toEqual([]);
  });
});
