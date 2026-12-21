import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { protocolTemplate } from "./protocol-template";
import { exportProjectsJson, importProjectsJson } from "./persistence";
import { commitView, fallbackTexts, protocolView, readProtocolTexts, reduceInLanguage, stateInLanguage, textEntries, writtenIn } from "./protocol-texts";
import type { StudyDesignerAction, StudyDesignerState } from "./types";
import type { StudyProtocol } from "./types";

/** A protocol written before texts had languages: one value each. */
function legacy(): StudyProtocol {
  const p = createDefaultProtocol();
  return { ...p, generalInfo: { ...p.generalInfo, title: "Mortalité en réanimation" }, context: { content: "Le contexte." } };
}

/** What a page in `locale` does: edit the view, then store what it changed. */
function edit(p: StudyProtocol, locale: string, change: (view: StudyProtocol) => StudyProtocol): StudyProtocol {
  const view = protocolView(p, locale);
  return commitView(p, view, change(view), locale);
}

const withContext = (content: string) => (v: StudyProtocol): StudyProtocol => ({ ...v, context: { content } });

describe("a protocol's free texts in each language", () => {
  it("lists its texts, not its codes: titles, sections' texts, criteria, budget notes, the template's text fields", () => {
    const p = createDefaultProtocol();
    const keys = textEntries(p).map((e) => e.key);
    expect(keys).toEqual(expect.arrayContaining(["generalInfo.title", "generalInfo.description", "context.content", "objectives.secondaryObjectives", "regulatory.regulatoryProcedures", `criteria.${p.criteria.id}.label`]));
    expect(keys).not.toContain("generalInfo.acronym");
    expect(keys).not.toContain("analysis.software");
  });

  it("shows a text of before in both languages, and keeps it as the other language once one is written", () => {
    const p = legacy();
    expect(protocolView(p, "en")).toBe(p);
    const fr = edit(p, "fr", withContext("Le contexte, précisé."));
    expect(fr.texts).toEqual({ fr: { "context.content": "Le contexte, précisé." }, en: { "context.content": "Le contexte." } });
    expect(protocolView(fr, "fr").context.content).toBe("Le contexte, précisé.");
    expect(protocolView(fr, "en").context.content).toBe("Le contexte.");
    // Untouched texts keep their single value.
    expect(fr.generalInfo.title).toBe("Mortalité en réanimation");
    expect(fr.texts?.fr).not.toHaveProperty("generalInfo.title");
  });

  it("writes each language on its own; the protocol keeps the English text for software", () => {
    let p = writtenIn(withContext("Le contexte.")(createDefaultProtocol()), "fr");
    expect(p.texts).toEqual({ fr: { "context.content": "Le contexte." } });
    p = edit(p, "en", withContext("The context."));
    expect(p.context.content).toBe("The context.");
    expect(protocolView(p, "fr").context.content).toBe("Le contexte.");
    expect(protocolView(p, "en").context.content).toBe("The context.");
    // Edited again in French: the English one is untouched.
    p = edit(p, "fr", withContext("Le contexte, revu."));
    expect(p.texts).toEqual({ fr: { "context.content": "Le contexte, revu." }, en: { "context.content": "The context." } });
    expect(p.context.content).toBe("The context.");
  });

  it("shows the other language where one is not written, and says which fields", () => {
    const p = writtenIn(withContext("Le contexte.")(createDefaultProtocol()), "fr");
    expect(protocolView(p, "en").context.content).toBe("Le contexte.");
    expect(fallbackTexts(p, "en")).toEqual([{ holder: "target:context.content", labelKey: undefined }]);
    expect(fallbackTexts(p, "fr")).toEqual([]);
    // A block's text is named on its own.
    const titled = writtenIn({ ...p, generalInfo: { ...p.generalInfo, title: "Sédation" } }, "fr");
    expect(fallbackTexts(titled, "en")).toContainEqual({ holder: "block:identity", labelKey: "sd.generalInfo.studyTitle" });
    // Written empty in English, it is empty, no longer the French one.
    const emptied = edit(p, "en", withContext(""));
    expect(protocolView(emptied, "en").context.content).toBe("");
    expect(fallbackTexts(emptied, "en")).toEqual([]);
  });

  it("keeps a list of texts per language, and a criterion's note by its id", () => {
    let p = createDefaultProtocol();
    p = edit(p, "fr", (v) => ({ ...v, objectives: { ...v.objectives, secondaryObjectives: ["Décrire", "Comparer"] } }));
    p = edit(p, "en", (v) => ({ ...v, objectives: { ...v.objectives, secondaryObjectives: ["Describe"] } }));
    expect(protocolView(p, "fr").objectives.secondaryObjectives).toEqual(["Décrire", "Comparer"]);
    expect(protocolView(p, "en").objectives.secondaryObjectives).toEqual(["Describe"]);
    p = edit(p, "fr", (v) => ({ ...v, criteria: { ...v.criteria, label: "Inclusion" } }));
    expect(p.texts?.fr?.[`criteria.${p.criteria.id}.label`]).toBe("Inclusion");
  });

  it("keeps a table's text cells per language, by row; its numbers are one", () => {
    const base = createDefaultProtocol();
    const page = { kind: "fields" as const, id: "team", group: "g", label: { fr: "Équipe" }, fields: [{ id: "partners", type: "table" as const, label: { fr: "Partenaires" }, columns: [{ id: "name", type: "text" as const, label: { fr: "Nom" } }, { id: "share", type: "number" as const, label: { fr: "Part" } }] }] };
    let p = { ...base, template: { ...protocolTemplate(base), sections: [...protocolTemplate(base).sections, page] }, fields: { partners: [{ id: "r1", cells: { name: "Hôpital", share: "50" } }] } } as StudyProtocol;
    expect(textEntries(p).map((e) => e.key)).toContain("fields.partners.r1.name");
    expect(textEntries(p).map((e) => e.key)).not.toContain("fields.partners.r1.share");
    p = edit(p, "en", (v) => ({ ...v, fields: { partners: [{ id: "r1", cells: { name: "Hospital", share: "60" } }] } }));
    expect(protocolView(p, "fr").fields?.partners).toEqual([{ id: "r1", cells: { name: "Hôpital", share: "60" } }]);
    expect(protocolView(p, "en").fields?.partners).toEqual([{ id: "r1", cells: { name: "Hospital", share: "60" } }]);
  });

  it("keeps a People field's affiliations per language, its names as they are", () => {
    const base = createDefaultProtocol();
    const page = { kind: "fields" as const, id: "team", group: "g", label: { fr: "Équipe" }, fields: [{ id: "team", type: "people" as const, label: { fr: "Équipe" } }] };
    let p = { ...base, template: { ...protocolTemplate(base), sections: [...protocolTemplate(base).sections, page] }, fields: { team: [{ id: "t1", name: "Dr Smith", affiliation: "Hôpital" }] } } as StudyProtocol;
    expect(textEntries(p).map((e) => e.key)).toContain("fields.team.t1.affiliation");
    p = edit(p, "en", (v) => ({ ...v, fields: { team: [{ id: "t1", name: "Dr Smith", affiliation: "Hospital" }] } }));
    expect(protocolView(p, "fr").fields?.team).toEqual([{ id: "t1", name: "Dr Smith", affiliation: "Hôpital" }]);
  });

  it("forgets the texts of what is gone, and leaves the other fields as the page set them", () => {
    let p = createDefaultProtocol();
    p = { ...p, budget: { lines: [{ id: "l1", label: { fr: "Ingénieur" }, sectionId: "s", nature: "personnel", amount: 100, per: "month", quantity: 1, organizations: [] }], rates: {} } } as StudyProtocol;
    p = edit(p, "fr", (v) => ({ ...v, budget: { ...v.budget!, lines: v.budget!.lines.map((l) => ({ ...l, note: "À temps plein" })) } }));
    expect(p.texts?.fr?.["budget.l1.note"]).toBe("À temps plein");
    p = edit(p, "en", (v) => ({ ...v, budget: { ...v.budget!, lines: [] }, generalInfo: { ...v.generalInfo, startDate: "2027-01-01" } }));
    expect(p.texts).toBeUndefined();
    expect(p.generalInfo.startDate).toBe("2027-01-01");
  });

  it("keeps the French text for software when the English one is emptied", () => {
    let p = writtenIn(withContext("Le contexte.")(createDefaultProtocol()), "fr");
    p = edit(p, "en", withContext("The context."));
    expect(p.context.content).toBe("The context.");
    p = edit(p, "en", withContext(""));
    expect(p.context.content).toBe("Le contexte.");
    expect(protocolView(p, "en").context.content).toBe("");
    // Emptied in both: empty.
    p = edit(p, "fr", withContext(""));
    expect(p.context.content).toBe("");
  });

  it("keeps both languages of a template field's text when the protocol changes template, and its stored value", () => {
    const base = createDefaultProtocol();
    const page = { kind: "fields" as const, id: "extra", group: "g", label: { fr: "Extra" }, fields: [{ id: "aims", type: "text" as const, label: { fr: "Buts" } }] };
    const own = { ...protocolTemplate(base), sections: [...protocolTemplate(base).sections, page] };
    let p = { ...base, template: own, fields: { aims: "Soigner" } } as StudyProtocol;
    p = writtenIn(p, "fr");
    p = edit(p, "en", (v) => ({ ...v, fields: { aims: "To heal" } }));
    expect(p.fields?.aims).toBe("To heal");
    // The French page picks the default template (ChangeTemplateDialog: REPLACE_PROJECT of the view).
    const changed = edit(p, "fr", (v) => ({ ...v, template: undefined }));
    expect(changed.fields?.aims).toBe("To heal");
    expect(changed.texts).toMatchObject({ fr: { "fields.aims": "Soigner" }, en: { "fields.aims": "To heal" } });
    // And back on the template that has the field: each language its own again.
    const back = edit(changed, "fr", (v) => ({ ...v, template: own }));
    expect(protocolView(back, "fr").fields?.aims).toBe("Soigner");
    expect(protocolView(back, "en").fields?.aims).toBe("To heal");
  });

  it("keeps a data collection column's label and a task in each language", () => {
    let p = createDefaultProtocol();
    p = { ...p, dataCollection: { columns: [{ id: "c1", name: "person_id", label: "", kind: "patient_id" }] }, tasks: [{ id: "k1", text: "Écrire", done: false }] } as StudyProtocol;
    expect(textEntries(p).map((e) => e.key)).toEqual(expect.arrayContaining(["dataCollection.c1.label", "tasks.k1.text"]));
    p = writtenIn(p, "fr");
    p = edit(p, "en", (v) => ({ ...v, dataCollection: { columns: [{ ...v.dataCollection.columns[0], label: "Patient" }] }, tasks: [{ id: "k1", text: "Write", done: true }] }));
    expect(protocolView(p, "fr").tasks).toEqual([{ id: "k1", text: "Écrire", done: true }]);
    expect(protocolView(p, "en").dataCollection.columns[0]).toMatchObject({ name: "person_id", label: "Patient" });
    expect(protocolView(p, "fr").dataCollection.columns[0].label).toBe("Patient");
  });

  it("walks a criteria tree that is not what it should be", () => {
    const p = createDefaultProtocol();
    const odd = { ...p, criteria: { ...p.criteria, children: { not: "a list" } }, texts: { fr: { "context.content": "x" } } } as unknown as StudyProtocol;
    expect(() => protocolView(odd, "en")).not.toThrow();
    expect(textEntries(odd).map((e) => e.key)).toContain(`criteria.${p.criteria.id}.label`);
  });

  it("travels with the backup; what is not a text is dropped", () => {
    const p = writtenIn(withContext("Le contexte.")(createDefaultProtocol()), "fr");
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.texts).toEqual(p.texts);
    expect(readProtocolTexts({ fr: { a: "x", b: 3, c: ["y", 2] }, de: { a: "z" } })).toEqual({ fr: { a: "x" } });
    expect(readProtocolTexts({ fr: {} })).toBeUndefined();
  });
});

describe("the app's state in a page's language", () => {
  // The app's reducer, as far as these actions go.
  const reducer = (state: StudyDesignerState, action: StudyDesignerAction): StudyDesignerState => {
    if (action.type === "UPDATE_SECTION") return { ...state, projects: state.projects.map((p) => (p.id === action.projectId ? { ...p, [action.section]: action.data } : p)) };
    if (action.type === "REPLACE_PROJECT") return { ...state, projects: state.projects.map((p) => (p.id === action.project.id ? action.project : p)) };
    if (action.type === "CREATE_PROJECT") return { ...state, projects: [...state.projects, action.project] };
    return state;
  };
  const start = (p: StudyProtocol): StudyDesignerState => ({ projects: [p], activeProjectId: p.id, activeSectionId: "context", sidebarCollapsed: false, view: "editor", editMode: true });

  it("writes a section the page changed in its language, and shows each language its own", () => {
    const p = writtenIn(withContext("Le contexte.")(createDefaultProtocol()), "fr");
    const s = reduceInLanguage(reducer, start(p), { type: "UPDATE_SECTION", projectId: p.id, section: "context", data: { content: "The context." } }, "en");
    expect(stateInLanguage(s, "en").projects[0].context.content).toBe("The context.");
    expect(stateInLanguage(s, "fr").projects[0].context.content).toBe("Le contexte.");
  });

  it("stores an imported protocol as it is, and a new one in the page's language", () => {
    const p = createDefaultProtocol();
    const imported = { ...withContext("Imported.")(p), texts: { fr: { "context.content": "Importé." } } };
    const s = reduceInLanguage(reducer, start(p), { type: "REPLACE_PROJECT", project: imported, asStored: true }, "en");
    expect(s.projects[0]).toBe(imported);
    const made = withContext("Nouveau.")(createDefaultProtocol());
    const t = reduceInLanguage(reducer, start(p), { type: "CREATE_PROJECT", project: made }, "fr");
    expect(t.projects[1].texts).toEqual({ fr: { "context.content": "Nouveau." } });
  });
});
