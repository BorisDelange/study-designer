import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { addBadge, badgeLabelsInUse, badgeSuggestions, hasAnyBadge } from "./badges";
import type { ProtocolBadge, StudyProtocol } from "./types";

function withBadges(id: string, badges: ProtocolBadge[]): StudyProtocol {
  return { ...createDefaultProtocol(), id, badges };
}
const icu: ProtocolBadge = { id: "b1", label: "ICU", color: "violet" };
const sepsis: ProtocolBadge = { id: "b2", label: "Sepsis", color: "red" };

describe("protocol badges", () => {
  it("adds a badge once, whatever its case, and never an empty one", () => {
    expect(addBadge([], "  ICU ", "violet", "x")).toEqual([{ id: "x", label: "ICU", color: "violet" }]);
    const list = [icu];
    expect(addBadge(list, "icu", "blue", "y")).toBe(list);
    expect(addBadge(list, "   ", "blue", "y")).toBe(list);
  });

  it("suggests the other protocols' badges, one per label, minus the attached ones", () => {
    const projects = [withBadges("a", [icu, sepsis]), withBadges("b", [{ id: "b3", label: "icu", color: "blue" }]), withBadges("self", [{ id: "b4", label: "Mine", color: "slate" }])];
    expect(badgeSuggestions(projects, [], "self").map((b) => b.label)).toEqual(["ICU", "Sepsis"]);
    expect(badgeSuggestions(projects, [{ ...sepsis, id: "z" }], "self").map((b) => b.label)).toEqual(["ICU"]);
  });

  it("lists the labels in use and filters on them, case aside", () => {
    const a = withBadges("a", [icu]);
    const b = withBadges("b", [sepsis, { id: "b5", label: "icu", color: "blue" }]);
    const none = { ...createDefaultProtocol(), id: "c" };
    delete none.badges;
    expect(badgeLabelsInUse([a, b, none])).toEqual(["ICU", "Sepsis"]);
    expect([a, b, none].filter((p) => hasAnyBadge(p, ["sepsis"])).map((p) => p.id)).toEqual(["b"]);
    expect([a, b, none].filter((p) => hasAnyBadge(p, [])).length).toBe(3);
  });
});
