import { describe, expect, it } from "vitest";
import { assigneesOf, DEFAULT_MEMBER_FUNCTIONS, functionName, isAssignedTo, parseMemberFunctions, serializeMemberFunctions, type MemberFunctionDef } from "./member-functions";

const defs: MemberFunctionDef[] = [
  { id: "referent", label: { fr: "Référent", en: "Referent" }, color: "violet", assignee: true },
  { id: "lead", label: { fr: "Porteur", en: "" }, color: "blue", assignee: false },
  { id: "stat", label: { fr: "", en: "Statistician" }, color: "cyan", assignee: true },
];
const held = [
  { userId: 1, displayName: "Alice", functions: ["referent", "lead"] },
  { userId: 2, displayName: "Bob", functions: ["lead"] },
  { userId: 3, displayName: "Chloé", functions: ["stat", "gone"] },
];

describe("member functions", () => {
  it("reads back what it writes, and the defaults when nothing usable is stored", () => {
    expect(parseMemberFunctions(serializeMemberFunctions(defs))).toEqual(defs);
    expect(parseMemberFunctions(null)).toEqual(DEFAULT_MEMBER_FUNCTIONS);
    expect(parseMemberFunctions("not json")).toEqual(DEFAULT_MEMBER_FUNCTIONS);
    expect(parseMemberFunctions("[]")).toEqual(DEFAULT_MEMBER_FUNCTIONS);
  });

  it("drops the unreadable entries and the repeated ids, and fixes an unknown colour", () => {
    const raw = JSON.stringify([{ id: "a", label: { fr: "A" }, color: "nope" }, { id: "a", label: { fr: "A bis" } }, { id: "", label: { fr: "X" } }, { id: "b", label: {} }, "x"]);
    expect(parseMemberFunctions(raw)).toEqual([{ id: "a", label: { fr: "A", en: "" }, color: "slate", assignee: false }]);
  });

  it("names a function in the language asked, else the other, else by its id", () => {
    expect(functionName("referent", "en", defs)).toBe("Referent");
    expect(functionName("lead", "en", defs)).toBe("Porteur");
    expect(functionName("stat", "fr", defs)).toBe("Statistician");
    expect(functionName("gone", "fr", defs)).toBe("gone");
  });

  it("keeps as assignees the members holding an assignee function, with those functions only", () => {
    expect(assigneesOf(held, defs)).toEqual([
      { userId: 1, displayName: "Alice", functions: ["referent"] },
      { userId: 3, displayName: "Chloé", functions: ["stat"] },
    ]);
    expect(isAssignedTo(held, defs, 1)).toBe(true);
    expect(isAssignedTo(held, defs, 2)).toBe(false);
  });
});
