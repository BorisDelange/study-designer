import { describe, expect, it } from "vitest";
import { studyDesignerReducer } from "./app-reducer";
import { createDefaultProtocol } from "./defaults";
import { protocolTemplate } from "./protocol-template";
import { protocolView, reduceInLanguage, writtenIn } from "./protocol-texts";
import type { StudyDesignerAction, StudyDesignerState, StudyProtocol } from "./types";

const start = (...projects: StudyProtocol[]): StudyDesignerState => ({ projects, activeProjectId: projects[0]?.id ?? null, activeSectionId: "context", sidebarCollapsed: false, view: "editor", editMode: true });
const run = (state: StudyDesignerState, action: StudyDesignerAction, locale = "fr") => reduceInLanguage(studyDesignerReducer, state, action, locale);

/** A protocol written in French, then its context in English. */
function bilingual(): StudyProtocol {
  const p = writtenIn({ ...createDefaultProtocol(), context: { content: "Le contexte." } }, "fr");
  return run(start(p), { type: "UPDATE_SECTION", projectId: p.id, section: "context", data: { content: "The context." } }, "en").projects[0];
}

describe("the protocol app's reducer", () => {
  it("duplicates a protocol with its texts in each language", () => {
    const p = bilingual();
    const s = run(start(p), { type: "DUPLICATE_PROJECT", projectId: p.id, copyLabel: "copie" });
    const copy = s.projects[1];
    expect(copy.id).not.toBe(p.id);
    expect(copy.texts).toEqual(p.texts);
    expect(protocolView(copy, "fr").context.content).toBe("Le contexte.");
    expect(protocolView(copy, "en").context.content).toBe("The context.");
  });

  it("keeps the other language of a template field when the page changes the protocol's template", () => {
    const base = createDefaultProtocol();
    const page = { kind: "fields" as const, id: "extra", group: "g", label: { fr: "Extra" }, fields: [{ id: "aims", type: "text" as const, label: { fr: "Buts" } }] };
    let p = writtenIn({ ...base, template: { ...protocolTemplate(base), sections: [...protocolTemplate(base).sections, page] }, fields: { aims: "Soigner" } } as StudyProtocol, "fr");
    p = run(start(p), { type: "UPDATE_SECTION", projectId: p.id, section: "fields", data: { aims: "To heal" } }, "en").projects[0];
    const view = protocolView(p, "fr");
    const s = run(start(p), { type: "REPLACE_PROJECT", project: { ...view, template: undefined } });
    expect(s.projects[0].fields?.aims).toBe("To heal");
    expect(s.projects[0].texts).toMatchObject({ fr: { "fields.aims": "Soigner" }, en: { "fields.aims": "To heal" } });
  });

  it("merges what another tab saved, and leaves a protocol the other tab deleted for the dashboard", () => {
    const a = { ...createDefaultProtocol(), name: "A" };
    const b = { ...createDefaultProtocol(), name: "B" };
    const state = start(a, b);
    const renamed = { ...b, name: "B there", updatedAt: "2099-01-01T00:00:00.000Z" };
    const merged = run(state, { type: "MERGE_STORED", base: [a, b], theirs: [a, renamed] });
    expect(merged.projects.map((p) => p.name)).toEqual(["A", "B there"]);
    expect(merged.view).toBe("editor");
    const deleted = run(state, { type: "MERGE_STORED", base: [a, b], theirs: [b] });
    expect(deleted.projects.map((p) => p.name)).toEqual(["B"]);
    expect(deleted).toMatchObject({ activeProjectId: null, view: "dashboard" });
    expect(run(state, { type: "MERGE_STORED", base: [a, b], theirs: [a, b] })).toBe(state);
  });
});
