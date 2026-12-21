import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { DEFAULT_TEMPLATE, fieldsPage, parseProtocolTemplate, templateFields, templateNav, type FieldsTemplateSection } from "./protocol-template";
import {
  addField,
  addGroup,
  addPage,
  addTab,
  addAppItem,
  blockingProblems,
  checkTemplate,
  findField,
  freeId,
  moveField,
  moveGroup,
  movePage,
  removeField,
  removeGroup,
  canRemoveGroup,
  canRemovePage,
  canRemoveTab,
  removePage,
  removeTab,
  unusedAppItems,
  unusedBuiltinPages,
  updateField,
  updatePage,
} from "./template-edit";
import {
  bumpVersion,
  compareVersions,
  currentVersion,
  emptyTemplateSource,
  newerVersion,
  orphanFieldIds,
  templateChange,
  templatesToAdopt,
  newLibraryTemplate,
  packTemplate,
  parseTemplateLibrary,
  partitionTemplateImport,
  protocolsUsing,
  templateAsCopy,
  templateCopyName,
  templateFingerprint,
  unpackTemplates,
  updateDraft,
  wordTemplatesAsTemplate,
} from "./protocol-template-library";
import { createDefaultProtocol } from "./defaults";

const NOW = new Date("2026-12-12T10:00:00Z");
const DEFAULTS = { option: { fr: "Choix", en: "Choice" }, column: { fr: "Colonne", en: "Column" } };
const nav = (t: typeof DEFAULT_TEMPLATE) => templateNav(t, (k) => k, "fr").map((g) => [g.id, g.sections.map((s) => s.id)]);

describe("editing a template's structure", () => {
  it("adds, moves and removes groups; a group with pages stays", () => {
    const { template, id } = addGroup(DEFAULT_TEMPLATE, { fr: "Budget", en: "Budget" }, "rose");
    expect(id).toBe("budget");
    expect(template.groups.at(-1)).toEqual({ id: "budget", label: { fr: "Budget", en: "Budget" }, hue: "rose" });
    expect(moveGroup(template, "budget", 0).groups[0].id).toBe("budget");
    expect(removeGroup(template, "budget").groups.some((g) => g.id === "budget")).toBe(false);
    // A group goes with its pages; not the one holding Backup & export, nor the last one.
    const noStudy = removeGroup(template, "study");
    expect(noStudy.groups.some((g) => g.id === "study")).toBe(false);
    expect(noStudy.sections.some((s) => s.group === "study")).toBe(false);
    expect(noStudy.sections.length).toBeLessThan(template.sections.length);
    const exportGroup = template.sections.find((s) => s.id === "export")!.group;
    expect(removeGroup(template, exportGroup)).toBe(template);
    expect(canRemoveGroup(template, exportGroup)).toBe(false);
    // The template given is never changed.
    expect(DEFAULT_TEMPLATE.groups.some((g) => g.id === "budget")).toBe(false);
  });

  it("offers the budget, which no template starts with, added with its default settings and read back", () => {
    expect(unusedAppItems(DEFAULT_TEMPLATE).map((f) => f.block)).toContain("budget");
    const page = DEFAULT_TEMPLATE.sections.find((s) => s.kind === "fields" && s.id !== "export")!;
    const added = addAppItem(DEFAULT_TEMPLATE, page.id, page.tabs?.[0]?.id ?? null, { block: "budget" })!;
    const field = templateFields(added.template).find((f) => f.block === "budget")!;
    expect(field.budget).toEqual({ currency: "EUR", sections: [], rules: [] });
    expect(unusedAppItems(added.template).map((f) => f.block)).not.toContain("budget");
    expect(addAppItem(added.template, page.id, null, { block: "budget" })).toBeNull();
    const back = parseProtocolTemplate(JSON.parse(JSON.stringify(added.template)))!;
    expect(templateFields(back).find((f) => f.block === "budget")?.budget).toEqual(field.budget);
  });

  it("adds a page of its own or a built-in one not used yet, before the locked last page", () => {
    let t = removePage(DEFAULT_TEMPLATE, "references");
    expect(unusedBuiltinPages(t)).toEqual(["references"]);
    t = addPage(t, "outputs", { kind: "builtin", id: "references" }).template;
    const added = addPage(t, "outputs", { kind: "fields", label: { fr: "Annexe", en: "Appendix" } });
    expect(added.id).toBe("appendix");
    expect(nav(added.template).at(-1)).toEqual(["outputs", ["scripts", "references", "appendix", "export"]]);
    // Its id never takes a built-in page's.
    expect(addPage(t, "study", { kind: "fields", label: { en: "Context" } }).id).toBe("context-2");
    expect(removePage(t, "export")).toBe(t);
  });

  it("moves a page within and between groups, never after the locked page", () => {
    let t = movePage(DEFAULT_TEMPLATE, "objectives", "study", "general-info");
    expect(nav(t)[0]).toEqual(["study", ["objectives", "general-info", "context"]]);
    t = movePage(t, "context", "outputs");
    expect(nav(t).at(-1)).toEqual(["outputs", ["scripts", "context", "export"]]);
    expect(movePage(t, "export", "study")).toBe(t);
  });

  it("adds tabs, the page's fields going into the first", () => {
    let t = addPage(DEFAULT_TEMPLATE, "study", { kind: "fields", label: { fr: "Dossier", en: "File" } }).template;
    t = addField(t, "file", null, "text", { fr: "Titre", en: "Title" }, DEFAULTS).template;
    const tabbed = addTab(t, "file", { fr: "Budget", en: "Budget" }, { fr: "Général", en: "General" });
    const page = fieldsPage(tabbed.template, "file")!;
    expect(page.fields).toBeUndefined();
    expect(page.tabs?.map((x) => [x.id, x.fields.map((f) => f.id)])).toEqual([["general", ["title"]], ["budget", []]]);
    // Down to one tab, the page has no tabs again.
    const back = fieldsPage(removeTab(tabbed.template, "file", "budget"), "file")!;
    expect(back.tabs).toBeUndefined();
    expect(back.fields?.map((f) => f.id)).toEqual(["title"]);
  });

  it("adds, changes, moves and removes fields, each id once in the template", () => {
    let t = addPage(DEFAULT_TEMPLATE, "study", { kind: "fields", label: { en: "File" } }).template;
    const a = addField(t, "file", null, "choice", { en: "Call" }, DEFAULTS);
    expect(fieldsPage(a.template, "file")!.fields![0].options?.map((o) => o.label)).toEqual([{ fr: "Choix 1", en: "Choice 1" }, { fr: "Choix 2", en: "Choice 2" }]);
    const b = addField(a.template, "file", null, "text", { en: "Call" }, DEFAULTS, 0);
    expect(b.id).toBe("call-2");
    t = b.template;
    expect(fieldsPage(t, "file")!.fields!.map((f) => f.id)).toEqual(["call-2", "call"]);
    t = updateField(t, "call-2", { maxLength: 200, required: true });
    expect(findField(t, "call-2")?.field).toMatchObject({ maxLength: 200, required: true });
    expect(findField(updateField(t, "call-2", { maxLength: undefined }), "call-2")?.field).not.toHaveProperty("maxLength");
    // An id taken, or not one, is refused.
    expect(updateField(t, "call-2", { id: "call" })).toBe(t);
    expect(updateField(t, "call-2", { id: "has space" })).toBe(t);
    expect(findField(updateField(t, "call-2", { id: "short" }), "short")).toBeTruthy();
    t = moveField(t, "call-2", "file", null, 1);
    expect(fieldsPage(t, "file")!.fields!.map((f) => f.id)).toEqual(["call", "call-2"]);
    expect(findField(removeField(t, "call"), "call")).toBeNull();
  });

  it("renames an app page, gives it an icon and moves it to another group", () => {
    const t = updatePage(DEFAULT_TEMPLATE, "context", { label: { fr: "État de l'art" }, group: "analysis", icon: "Euro" });
    const context = t.sections.find((s) => s.id === "context")!;
    expect(context).toMatchObject({ kind: "fields", id: "context", group: "analysis", label: { fr: "État de l'art" }, icon: "Euro" });
    expect(context.fields).toEqual(fieldsPage(DEFAULT_TEMPLATE, "context")!.fields);
  });

  it("keeps the export block when a file placed it on a page, a tab or a group of its own", () => {
    const placed = parseProtocolTemplate({
      groups: [
        { id: "a", label: { fr: "A", en: "A" }, hue: "violet" },
        { id: "b", label: { fr: "B", en: "B" }, hue: "rose" },
      ],
      sections: [
        { kind: "fields", id: "about", group: "a", label: { fr: "À propos" }, fields: [{ id: "id", type: "block", block: "identity", label: {} }] },
        {
          kind: "fields",
          id: "out",
          group: "b",
          label: { fr: "Sortie" },
          tabs: [
            { id: "notes", label: { fr: "Notes" }, fields: [{ id: "n", type: "text", label: { fr: "N" } }] },
            { id: "send", label: { fr: "Envoi" }, fields: [{ id: "x", type: "block", block: "export", label: {} }] },
          ],
        },
      ],
    })!;
    expect(canRemovePage(placed, "out")).toBe(false);
    expect(removePage(placed, "out")).toBe(placed);
    expect(canRemoveTab(placed, "out", "send")).toBe(false);
    expect(removeTab(placed, "out", "send")).toBe(placed);
    expect(canRemoveGroup(placed, "b")).toBe(false);
    expect(removeGroup(placed, "b")).toBe(placed);
    // What does not hold it still goes.
    expect(canRemoveTab(placed, "out", "notes")).toBe(true);
    expect(fieldsPage(removeTab(placed, "out", "notes"), "out")!.fields?.map((f) => f.id)).toEqual(["x"]);
    expect(canRemovePage(placed, "about")).toBe(true);
    expect(removeGroup(placed, "a").groups.map((g) => g.id)).toEqual(["b"]);
    expect(canRemovePage(placed, "nowhere")).toBe(false);
  });

  it("makes free ids from names", () => {
    expect(freeId("Données à caractère personnel", [])).toBe("donnees-a-caractere-personnel");
    expect(freeId("", ["item"])).toBe("item-2");
  });
});

describe("the template check", () => {
  it("finds nothing wrong in the default template", () => {
    expect(checkTemplate(DEFAULT_TEMPLATE)).toEqual([]);
  });

  it("asks for Backup & export, General information, both languages and choices", () => {
    let t = addPage(removePage(DEFAULT_TEMPLATE, "general-info"), "study", { kind: "fields", label: { fr: "Dossier" } }).template;
    t = addField(t, "dossier", null, "choice", { fr: "Appel" }, DEFAULTS).template;
    t = updateField(t, "appel", { options: [] });
    t = addGroup(t, { fr: "Vide", en: "Empty" }).template;
    const problems = checkTemplate(t);
    expect(problems).toContainEqual({ kind: "no-identity-page" });
    expect(problems).toContainEqual({ kind: "missing-text", lang: "en", target: "page", id: "dossier", page: "dossier" });
    expect(problems).toContainEqual({ kind: "missing-text", lang: "en", target: "field", id: "appel", page: "dossier" });
    expect(problems).toContainEqual({ kind: "no-options", page: "dossier", id: "appel" });
    expect(problems).toContainEqual({ kind: "empty-group", id: "empty" });
    // A field of its own with no export tag is in no export: a warning.
    expect(problems).toContainEqual({ kind: "no-tag", page: "dossier", id: "appel" });
    expect(checkTemplate(updateField(t, "appel", { tag: "appel" }))).not.toContainEqual({ kind: "no-tag", page: "dossier", id: "appel" });
    expect(blockingProblems(problems).map((p) => p.kind)).toEqual(["no-identity-page", "no-options"]);
    // The edited template still reads back as it is.
    expect(parseProtocolTemplate(JSON.parse(JSON.stringify(t)))).toBeTruthy();
  });
});

describe("the template library", () => {
  const made = () => newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU", en: "University hospital" }, { now: NOW, authored: { createdBy: "Me" } });

  it("makes a template from nothing: the identity alone on its page and Backup & export, no export, no parent", () => {
    const e = newLibraryTemplate(emptyTemplateSource(), { fr: "Vide" }, { now: NOW });
    expect(e.template.sections).toHaveLength(2);
    expect(e.template.sections[1].id).toBe("export");
    expect(fieldsPage(e.template, e.template.sections[0].id)?.fields?.map((f) => f.block)).toEqual(["identity"]);
    expect(e.template.groups.map((g) => g.id).sort()).toEqual([...new Set(e.template.sections.map((s) => s.group))].sort());
    expect(e.template.exports).toEqual([]);
    expect(e.template.readme).toBeUndefined();
    expect(e.template.parentLineageId).toBeUndefined();
    expect(e.template.lineageId).toBeTruthy();
    expect(blockingProblems(checkTemplate(e.template))).toEqual([]);
  });

  it("makes a template from another: a new identity recording its parent, at version 1.0.0", () => {
    const e = made();
    expect(e.template).toMatchObject({ version: "1.0.0", parentLineageId: DEFAULT_TEMPLATE.lineageId, createdBy: "Me", createdAt: NOW.toISOString() });
    expect(e.template.lineageId).not.toBe(DEFAULT_TEMPLATE.lineageId);
    expect(e).toEqual({ template: e.template });
    expect(currentVersion(e)).toBe(e.template);
  });

  it("is changed in place, its version a number set by hand: new protocols take it as it is", () => {
    let e = made();
    const edited = addPage(e.template, "study", { kind: "fields", label: { fr: "Budget", en: "Budget" } }).template;
    e = updateDraft(e, { ...edited, version: bumpVersion("1.0.0", "minor") }, NOW);
    expect(currentVersion(e).version).toBe("1.1.0");
    expect(fieldsPage(currentVersion(e), "budget")).toBeTruthy();
    expect(bumpVersion("1.4.2", "major")).toBe("2.0.0");
    expect(bumpVersion("1.4.2", "patch")).toBe("1.4.3");
    // A library of before, with published versions: the template edited is kept, the list dropped.
    const older = parseTemplateLibrary(JSON.stringify({ templates: [{ template: e.template, versions: [{ version: "1.0.0", publishedAt: "", template: made().template }] }] }));
    expect(older).toEqual([{ template: e.template }]);
  });

  it("tells two contents apart, whatever the dates or key order", () => {
    const e = made();
    const same = { ...e.template, updatedAt: "2030-01-01", createdBy: "Other" };
    expect(templateFingerprint(same)).toBe(templateFingerprint(e.template));
    const { sections, ...rest } = e.template;
    const reordered = JSON.parse(JSON.stringify({ sections, ...rest }));
    expect(templateFingerprint(reordered)).toBe(templateFingerprint(e.template));
    expect(templateFingerprint(removePage(e.template, "context"))).not.toBe(templateFingerprint(e.template));
  });

  it("is stored and read back, a broken entry dropped", () => {
    const e = made();
    const back = parseTemplateLibrary(JSON.stringify({ version: 1, templates: [e, { template: { groups: [] } }, "x"] }));
    expect(back).toEqual([e]);
    expect(parseTemplateLibrary("{oops")).toEqual([]);
  });

  it("names a copy in each language", () => {
    expect(templateCopyName([made()], { fr: "CHU", en: "University hospital" }, { fr: "copie", en: "copy" })).toEqual({ fr: "CHU (copie)", en: "University hospital (copy)" });
  });

  it("counts the protocols that follow a template, the default for those without one", () => {
    const e = made();
    const p1 = { ...createDefaultProtocol(), template: currentVersion(e) };
    const p2 = createDefaultProtocol();
    expect(protocolsUsing(e.template.lineageId, [p1, p2])).toEqual([p1]);
    expect(protocolsUsing(DEFAULT_TEMPLATE.lineageId, [p1, p2])).toEqual([p2]);
  });

  it("moves the Word templates of before into a copy of the default template", () => {
    expect(wordTemplatesAsTemplate([], { fr: "x" })).toBeNull();
    const e = wordTemplatesAsTemplate([{ id: "w1", name: "CPP", description: "Annexe", fileName: "cpp.docx", size: 12 }], { fr: "Template par défaut (mes exports)", en: "Default template (my exports)" }, NOW)!;
    expect(e.template.sections).toEqual(DEFAULT_TEMPLATE.sections);
    expect(e.template.exports?.slice(0, DEFAULT_TEMPLATE.exports?.length)).toEqual(DEFAULT_TEMPLATE.exports);
    expect(e.template.exports?.slice(DEFAULT_TEMPLATE.exports?.length)).toEqual([{ id: "w1", format: "docx", name: { fr: "CPP", en: "CPP" }, description: { fr: "Annexe", en: "Annexe" }, fileName: "cpp.docx", size: 12 }]);
  });

  it("travels as a ZIP in Linkr's entity tree, its Word files with it, and is recognized by its lineage", async () => {
    let e = made();
    e = { ...e, template: { ...e.template, readme: { fr: "# CHU", en: "# Hospital" }, exports: [...(e.template.exports ?? []), { id: "w1", format: "docx", name: { fr: "CPP" }, fileName: "cpp.docx", size: 3 }] } };
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    // The default template's Word file goes along with its copy's.
    const { data, missing } = await packTemplate(e, new Map([["w1", bytes], ["word", bytes]]), "1.1.0");
    expect(missing).toEqual([]);
    const zip = await JSZip.loadAsync(data);
    const entity = JSON.parse(await zip.file("entity.json")!.async("string"));
    expect(entity).toMatchObject({ type: "protocol-template", entityId: "university-hospital", lineageId: e.template.lineageId, version: "1.0.0", appVersion: "1.1.0" });
    expect(await zip.file("README.md")!.async("string")).toBe("# Hospital");
    expect(await zip.file("README.fr.md")!.async("string")).toBe("# CHU");

    const [read] = await unpackTemplates(data);
    expect(read.entry.template.lineageId).toBe(e.template.lineageId);
    expect(read.entry.template.id).not.toBe(e.template.id);
    expect(read.entry.template.version).toBe("1.0.0");
    expect(new Uint8Array(read.files.get("w1")!)).toEqual(new Uint8Array([1, 2, 3]));
    await expect(unpackTemplates(await new JSZip().file("x.txt", "x").generateAsync({ type: "arraybuffer" }))).rejects.toThrow("not-a-template");

    const { fresh, conflicts } = partitionTemplateImport([e], [read.entry]);
    expect(fresh).toEqual([]);
    const copy = templateAsCopy(conflicts[0].incoming, [e], { fr: "copie", en: "copy" });
    expect(copy.template.parentLineageId).toBe(e.template.lineageId);
    expect(currentVersion(copy).lineageId).toBe(copy.template.lineageId);
  });
});

describe("a template's pages read as the sidebar shows them", () => {
  it("keeps a page of its own as FieldsTemplateSection", () => {
    const t = addPage(DEFAULT_TEMPLATE, "study", { kind: "fields", label: { fr: "A", en: "A" } }).template;
    expect((t.sections.find((s) => s.id === "a") as FieldsTemplateSection).kind).toBe("fields");
  });
});

describe("a protocol and its template", () => {
  it("compares versions and finds a newer one in the library", () => {
    expect(compareVersions("1.10.0", "1.9.3")).toBe(1);
    expect(compareVersions("2.0", "2.0.0")).toBe(0);
    let e = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU" }, { now: NOW });
    const taken = currentVersion(e);
    expect(newerVersion(taken, [e])).toBeNull();
    e = updateDraft(e, { ...e.template, version: "1.1.0" }, NOW);
    expect(newerVersion(taken, [e])?.version).toBe("1.1.0");
    expect(newerVersion(undefined, [e])).toBeNull();
  });

  it("says what a change of template does, the values of fields gone kept apart", () => {
    let to = addPage(DEFAULT_TEMPLATE, "study", { kind: "fields", label: { en: "File" } }).template;
    to = addField(to, "file", null, "text", { en: "Call" }, DEFAULTS).template;
    to = removePage(to, "schema");
    const change = templateChange(DEFAULT_TEMPLATE, to, { call: "x", gone: "y" });
    expect(change).toEqual({ added: ["file"], removed: ["schema"], orphaned: ["gone"] });
    expect(orphanFieldIds(to, { call: "x", gone: "y" })).toEqual(["gone"]);
  });

  it("adopts the templates of imported protocols that the library lacks, the newest version of each", () => {
    const e = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU" }, { now: NOW });
    const v1 = currentVersion(e);
    const v2 = { ...v1, version: "2.0.0" };
    const p = (template?: typeof v1) => ({ ...createDefaultProtocol(), ...(template ? { template } : {}) });
    const adopted = templatesToAdopt([p(v1), p(v2), p(), p(DEFAULT_TEMPLATE)], [], NOW);
    expect(adopted).toHaveLength(1);
    expect(adopted[0].template.lineageId).toBe(e.template.lineageId);
    expect(adopted[0].template.version).toBe("2.0.0");
    expect(templatesToAdopt([p(v1)], [e], NOW)).toEqual([]);
  });
});
