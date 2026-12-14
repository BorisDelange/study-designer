import { describe, expect, it } from "vitest";
import { parseInstanceOrganization } from "./instance-organization";

describe("the Study Designer's organisation", () => {
  it("reads the one stored, cleaned, and nothing from what is not one", () => {
    expect(parseInstanceOrganization(JSON.stringify({ name: { fr: "CHU de Rennes" }, type: "hospital", website: " https://chu-rennes.fr ", extra: 1 }))).toEqual({
      name: { fr: "CHU de Rennes" },
      type: "hospital",
      website: "https://chu-rennes.fr",
    });
    expect(parseInstanceOrganization(JSON.stringify({ name: {} }))).toBeNull();
    expect(parseInstanceOrganization("not json")).toBeNull();
    expect(parseInstanceOrganization(null)).toBeNull();
  });
});
