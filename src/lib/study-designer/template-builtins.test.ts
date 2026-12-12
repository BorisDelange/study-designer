import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { DEFAULT_TEMPLATE, fieldsPage, fieldsPagesPlacement, pageOrigin, pageWholeBlock, parseProtocolTemplate, protocolFieldValues, templateFields } from "./protocol-template";
import { targetUpdate, targetValue } from "./template-builtins";
import { isOwnField, listFills, parseTemplateField, parseTemplateFields } from "./template-fields";
import { addAppItem, addPage, checkTemplate, removeField, unusedAppItems, unusedBuiltinPages } from "./template-edit";
import { FIELDS_TEMPLATE_JSON } from "./testing/fields-template";

describe("fields tied to the protocol's data", () => {
  it("read and write where the app keeps them, the rest of the section kept", () => {
    const p = createExampleProtocol();
    expect(targetValue(p, "context.content")).toBe(p.context.content);
    expect(targetUpdate(p, "objectives.primaryEndpoint", "Décès à J28")).toEqual({ section: "objectives", data: { ...p.objectives, primaryEndpoint: "Décès à J28" } });
    // Emptied: the section's empty value, never undefined.
    expect(targetUpdate(p, "objectives.secondaryObjectives", undefined).data.secondaryObjectives).toEqual([]);
    expect(targetUpdate(p, "context.content", undefined).data.content).toBe("");
  });

  it("are read under their field's id, beside the template's own values", () => {
    const p = { ...createExampleProtocol(), fields: { mine: "x" } };
    const values = protocolFieldValues(DEFAULT_TEMPLATE, p);
    expect(values).toMatchObject({ mine: "x", context: p.context.content, "primary-objective": p.objectives.primaryObjective, "study-design": p.dataSources.studyDesign });
  });

  it("take their target's type and choices, whatever the file says", () => {
    expect(parseTemplateField({ id: "c", type: "number", target: "context.content", label: "C" })).toMatchObject({ type: "markdown", target: "context.content" });
    const design = parseTemplateField({ id: "d", type: "text", target: "dataSources.studyDesign", options: [{ id: "multicentric", label: "Multi" }, { id: "other" }] })!;
    expect(design.type).toBe("choice");
    expect(design.options).toEqual([{ id: "monocentric", label: { fr: "monocentric", en: "monocentric" } }, { id: "multicentric", label: { fr: "Multi", en: "Multi" } }]);
    // An unknown target is no target: the field stays one of the template's own.
    expect(parseTemplateField({ id: "x", type: "text", target: "nowhere" })).not.toHaveProperty("target");
  });
});

describe("the app's blocks", () => {
  it("are read with their block id, half width when the block is", () => {
    expect(parseTemplateField({ id: "s", type: "block", block: "status" })).toEqual({ id: "s", type: "block", block: "status", label: {}, width: "half" });
    expect(parseTemplateField({ id: "s", type: "block", block: "nothing" })).toBeNull();
    // Set to the whole line, a block half wide by default stays so; another needs no "full".
    expect(parseTemplateField({ id: "s", type: "block", block: "status", width: "full" })).toMatchObject({ width: "full" });
    expect(parseTemplateField({ id: "s", type: "block", block: "status", width: "quarter" })).toMatchObject({ width: "quarter" });
    expect(parseTemplateField({ id: "a", type: "block", block: "authors", width: "full" })).not.toHaveProperty("width");
  });

  it("take a quarter, a third, a half or the whole line; an unknown width is the whole line", () => {
    for (const width of ["quarter", "third", "half"]) expect(parseTemplateField({ id: "x", type: "text", width })).toMatchObject({ width });
    expect(parseTemplateField({ id: "x", type: "text", width: "full" })).not.toHaveProperty("width");
    expect(parseTemplateField({ id: "x", type: "text", width: "2/3" })).not.toHaveProperty("width");
  });

  it("come once in a template, as tied fields do", () => {
    const taken = new Set<string>();
    const fields = parseTemplateFields(
      [
        { id: "a", type: "block", block: "criteria" },
        { id: "b", type: "block", block: "criteria" },
        { id: "c", type: "markdown", target: "context.content" },
        { id: "d", type: "markdown", target: "context.content" },
        { id: "e", type: "text" },
      ],
      taken,
    );
    expect(fields.map((f) => f.id)).toEqual(["a", "c", "e"]);
    expect(fields.filter(isOwnField).map((f) => f.id)).toEqual(["e"]);
  });

  it("make a page of one tool lay itself out, and tie the page to the app's section", () => {
    expect(pageWholeBlock(fieldsPage(DEFAULT_TEMPLATE, "criteria")!)).toBe("criteria");
    expect(pageWholeBlock(fieldsPage(DEFAULT_TEMPLATE, "general-info")!)).toBeUndefined();
    expect(pageOrigin(fieldsPage(DEFAULT_TEMPLATE, "objectives")!)).toBe("objectives");
    expect(pageOrigin(fieldsPage(DEFAULT_TEMPLATE, "general-info")!)).toBe("general-info");
  });

  it("let a page of texts fill the page while editing", () => {
    expect(listFills(fieldsPage(DEFAULT_TEMPLATE, "context")!.fields!)).toBe(true);
    expect(listFills(fieldsPage(DEFAULT_TEMPLATE, "criteria")!.fields!)).toBe(false);
  });
});

describe("the built-in documents", () => {
  it("write a page's own fields only, after the app section it stands for", () => {
    const template = parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!;
    const placement = fieldsPagesPlacement(template, ["general-info", "context", "objectives"]);
    expect([...placement.keys()]).toEqual(["objectives"]);
    expect(placement.get("objectives")!.map((p) => p.id)).toEqual(["funding"]);
    // The default template has no field of its own: nothing to add.
    expect(fieldsPagesPlacement(DEFAULT_TEMPLATE, ["general-info"]).size).toBe(0);
  });
});

describe("editing the app's pages and blocks", () => {
  it("adds an app page as the default template has it, its blocks held elsewhere left out", () => {
    const without = { ...DEFAULT_TEMPLATE, sections: DEFAULT_TEMPLATE.sections.filter((s) => s.id !== "criteria") };
    expect(unusedBuiltinPages(without)).toEqual(["criteria"]);
    const { template, id } = addPage(without, "data", { kind: "builtin", id: "criteria" });
    expect(fieldsPage(template, id)!.fields).toEqual(fieldsPage(DEFAULT_TEMPLATE, "criteria")!.fields);
    expect(unusedBuiltinPages(template)).toEqual([]);
  });

  it("offers the blocks and tied fields not held, and adds one once", () => {
    const t = removeField(DEFAULT_TEMPLATE, "study-period");
    expect(unusedAppItems(t).map((f) => f.block ?? f.target)).toEqual(["study-period"]);
    const added = addAppItem(t, "context", null, { block: "study-period" })!;
    expect(fieldsPage(added.template, "context")!.fields!.map((f) => f.id)).toEqual(["context", "study-period"]);
    expect(addAppItem(added.template, "context", null, { block: "study-period" })).toBeNull();
  });

  it("keeps the export block, and asks for the identity block", () => {
    expect(removeField(DEFAULT_TEMPLATE, "export")).toBe(DEFAULT_TEMPLATE);
    expect(checkTemplate(removeField(DEFAULT_TEMPLATE, "identity")).map((p) => p.kind)).toContain("no-identity-page");
    expect(templateFields(DEFAULT_TEMPLATE).filter((f) => f.block === "identity")).toHaveLength(1);
  });
});

describe("the default template, as this browser has it", () => {
  it("is the app's until changed, then the changed one, kept apart from the user's own", async () => {
    const { BUILT_IN_ENTRY, defaultTemplateEntry, newLibraryTemplate, ownTemplates, updateDraft } = await import("./protocol-template-library");
    const mine = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "Mien" });
    expect(defaultTemplateEntry([mine])).toEqual({ entry: BUILT_IN_ENTRY, changed: false, edited: false });
    const changed = updateDraft(BUILT_IN_ENTRY, { ...DEFAULT_TEMPLATE, readme: "Nos règles" });
    const library = [mine, changed];
    expect(defaultTemplateEntry(library)).toEqual({ entry: changed, changed: true, edited: true });
    expect(ownTemplates(library)).toEqual([mine]);
  });
});

describe("a template made from the default one", () => {
  it("leaves out its README, which speaks of the default template's repository", async () => {
    const { newLibraryTemplate } = await import("./protocol-template-library");
    expect(DEFAULT_TEMPLATE.readme).toContain("Study Designer");
    expect(newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "Mien" }).template).not.toHaveProperty("readme");
  });
});

describe("the default template's repository", () => {
  it("is read on its main branch, and a version read there is kept as the default", async () => {
    const { asDefaultTemplate, defaultTemplateEntry, defaultTemplateRepository, DEFAULT_TEMPLATE_SOURCE } = await import("./protocol-template-library");
    expect(defaultTemplateRepository().git).toEqual({ url: DEFAULT_TEMPLATE_SOURCE.url, branch: "main" });
    const newer = { ...DEFAULT_TEMPLATE, id: "read-with-a-new-id", version: "1.1.0" };
    const kept = asDefaultTemplate({ template: newer, versions: [{ version: "1.1.0", publishedAt: "", template: newer }] })!;
    expect(kept.template.id).toBe(DEFAULT_TEMPLATE.id);
    expect(kept.versions[0].template.id).toBe(DEFAULT_TEMPLATE.id);
    // Installed as read: kept here, not edited.
    expect(defaultTemplateEntry([kept])).toMatchObject({ changed: true, edited: false });
    // Another template's repository is not the default's.
    expect(asDefaultTemplate({ template: { ...newer, lineageId: "other" }, versions: [] })).toBeNull();
  });
});
