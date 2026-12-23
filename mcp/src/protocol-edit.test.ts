import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "@/lib/study-designer/example-study";
import { protocolView } from "@/lib/study-designer/protocol-texts";
import { parseProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { FIELDS_TEMPLATE_JSON } from "@/lib/study-designer/testing/fields-template";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { EditError, changedPaths, fieldsOverview, protocolOverview, replaceSection, setFields } from "./protocol-edit";

const at = "2026-12-23T10:00:00.000Z";
const fr = { language: "fr" as const, by: "Ada Lovelace", at };
const en = { language: "en" as const, by: "Ada Lovelace", at };

function withFieldsTemplate(): StudyProtocol {
  return { ...createExampleProtocol(), template: parseProtocolTemplate(FIELDS_TEMPLATE_JSON)! };
}

describe("changedPaths", () => {
  it("names what was dropped or changed, not what was added", () => {
    expect(changedPaths({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2], c: 3 })).toEqual([]);
    expect(changedPaths({ a: 1, b: { c: "x" } }, { a: 2, b: {} }, "s")).toEqual(["s.a: 1 written, 2 kept", 's.b.c: "x" written, nothing kept']);
    expect(changedPaths([{ id: "x" }, "no"], [{ id: "x" }], "v")).toEqual(["v: 2 items written, 1 kept"]);
  });
});

describe("replaceSection", () => {
  it("writes a text in the language given and keeps the other's", () => {
    const stored = createExampleProtocol();
    const before = stored.context.content;
    const next = replaceSection(stored, "context", { content: "Contexte réécrit." }, fr);
    expect(protocolView(next, "fr").context.content).toBe("Contexte réécrit.");
    expect(protocolView(next, "en").context.content).toBe(before);
    expect(next.updatedAt).toBe(at);
    const both = replaceSection(next, "context", { content: "Rewritten context." }, en);
    expect(protocolView(both, "fr").context.content).toBe("Contexte réécrit.");
    expect(protocolView(both, "en").context.content).toBe("Rewritten context.");
  });

  it("records a change of status with who made it", () => {
    const stored = createExampleProtocol();
    const next = replaceSection(stored, "generalInfo", { ...stored.generalInfo, status: "submitted" }, fr);
    expect(next.generalInfo.status).toBe("submitted");
    expect(next.statusHistory?.at(-1)).toEqual({ status: "submitted", at, by: "Ada Lovelace" });
  });

  it("refuses a section of another kind, an unknown section and what the site would not keep", () => {
    const stored = createExampleProtocol();
    expect(() => replaceSection(stored, "objectives", ["not", "an", "object"], fr)).toThrow(/is an object, not an array/);
    expect(() => replaceSection(stored, "id", "x", fr)).toThrow(/not a section/);
    expect(() => replaceSection(stored, "variables", [...stored.variables, "not a variable"], fr)).toThrow(EditError);
    try {
      replaceSection(stored, "variables", [...stored.variables, "not a variable"], fr);
    } catch (err) {
      expect((err as EditError).problems[0]).toMatch(/^variables: \d+ items written, \d+ kept$/);
    }
  });

  it("removes an optional section on null, never a required one", () => {
    const stored = { ...createExampleProtocol(), notes: "À revoir." };
    expect(replaceSection(stored, "notes", null, fr).notes).toBeUndefined();
    expect(() => replaceSection(stored, "context", null, fr)).toThrow(/cannot be removed/);
  });
});

describe("setFields", () => {
  it("sets a template's fields of each type, a multiple choice in any order", () => {
    const next = setFields(withFieldsTemplate(), { summary: "Un résumé.", duration: 12, call: "regional", partners: ["company", "hospital"], period: { start: "2027-01-01", end: "2027-12-31" } }, fr);
    expect(next.fields).toMatchObject({ summary: "Un résumé.", duration: 12, call: "regional", partners: ["hospital", "company"], period: { start: "2027-01-01", end: "2027-12-31" } });
    expect(setFields(next, { duration: null }, fr).fields?.duration).toBeUndefined();
  });

  it("refuses every value that does not fit, and writes none of them", () => {
    const stored = withFieldsTemplate();
    try {
      setFields(stored, { summary: "Bon.", call: "elsewhere", duration: 90, start: "15/01/2027", nope: 1, quote: [] }, fr);
      expect.unreachable();
    } catch (err) {
      const problems = (err as EditError).problems.join("\n");
      expect(problems).toMatch(/call: expects one option id among: "national"/);
      expect(problems).toMatch(/duration: expects a number in mo, at least 1, at most 60; got 90/);
      expect(problems).toMatch(/start: expects a date, YYYY-MM-DD/);
      expect(problems).toMatch(/nope: the template has no such field/);
      expect(problems).toMatch(/quote: files attached in Study Designer/);
      expect(problems).not.toMatch(/summary/);
    }
  });
});

describe("overviews", () => {
  it("lists the template's fields with what they take, and sums up the protocol", () => {
    const protocol = setFields(withFieldsTemplate(), { summary: "Un résumé.", call: "national" }, fr);
    const funding = fieldsOverview(protocol, "en").find((p) => p.page === "funding")!;
    expect(funding.title).toBe("Funding application");
    expect(funding.fields.find((f) => f.id === "call")).toMatchObject({ type: "choice", filled: true, value: "national" });
    expect(funding.fields.find((f) => f.id === "summary")).toMatchObject({ required: true, filled: true });
    const overview = protocolOverview(protocol, "fr");
    expect(overview.template).toMatchObject({ id: "funding", name: "Dossier de financement" });
    expect(overview.sections.criteria).toMatch(/criteria$/);
    expect(overview.templateFields.filled).toBeGreaterThanOrEqual(2);
  });
});
