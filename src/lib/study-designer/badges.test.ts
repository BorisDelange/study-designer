import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { badgeSuggestions, hasAnyBadge } from "./badges";
import type { ProtocolBadge, StudyProtocol } from "./types";

function withBadges(id: string, badges: ProtocolBadge[]): StudyProtocol {
  return { ...createDefaultProtocol(), id, badges };
}
const icu: ProtocolBadge = { id: "b1", label: "ICU", color: "violet" };
const sepsis: ProtocolBadge = { id: "b2", label: "Sepsis", color: "red" };

describe("protocol badges", () => {
  it("suggests the other protocols' badges, one per label, minus the attached ones", () => {
    const projects = [withBadges("a", [icu, sepsis]), withBadges("b", [{ id: "b3", label: "icu", color: "blue" }]), withBadges("self", [{ id: "b4", label: "Mine", color: "slate" }])];
    expect(badgeSuggestions(projects, [], "self").map((b) => b.label)).toEqual(["ICU", "Sepsis"]);
    expect(badgeSuggestions(projects, [{ ...sepsis, id: "z" }], "self").map((b) => b.label)).toEqual(["ICU"]);
  });

  it("filters on labels, case aside", () => {
    const a = withBadges("a", [icu]);
    const b = withBadges("b", [sepsis, { id: "b5", label: "icu", color: "blue" }]);
    const none = { ...createDefaultProtocol(), id: "c" };
    delete none.badges;
    expect([a, b, none].filter((p) => hasAnyBadge(p, ["sepsis"])).map((p) => p.id)).toEqual(["b"]);
    expect([a, b, none].filter((p) => hasAnyBadge(p, [])).length).toBe(3);
  });
});
