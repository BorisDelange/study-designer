import { describe, expect, it } from "vitest";
import { databasesToReset, keysToReset, RESET_SCOPES } from "./reset";

const stored = [
  "linkr-study-designer",
  "linkr-sd-authors",
  "linkr-sd-organizations",
  "linkr-sd-organization",
  "linkr-sd-data-models",
  "linkr-sd-cost-references",
  "linkr-sd-profile",
  "linkr-sd-instance",
  "linkr-sd-protocol-templates",
  "linkr-sd-word-templates-moved",
  "linkr-sd-catalog-cache:community",
  "linkr-sd-catalogs",
  "linkr-sd-sidebar-width",
  "linkr-sd-report-options",
  "theme",
  "someone-else",
];

describe("keysToReset", () => {
  it("clears each kind's own key", () => {
    expect(keysToReset(["protocols"], stored)).toEqual(["linkr-study-designer"]);
    expect(keysToReset(["templates"], stored)).toEqual(["linkr-sd-protocol-templates", "linkr-sd-word-templates-moved"]);
    expect(keysToReset(["authors", "dataModels"], stored)).toEqual(["linkr-sd-authors", "linkr-sd-organizations", "linkr-sd-organization", "linkr-sd-data-models"]);
    expect(keysToReset(["profile"], stored)).toEqual(["linkr-sd-profile", "linkr-sd-instance"]);
    expect(keysToReset(["costReferences"], stored)).toEqual(["linkr-sd-cost-references"]);
  });

  it("takes as preferences the app's other keys (the catalogs added among them) and the theme, not the kinds' nor the catalogs' loads", () => {
    expect(keysToReset(["preferences"], stored)).toEqual(["linkr-sd-catalogs", "linkr-sd-sidebar-width", "linkr-sd-report-options", "theme"]);
  });

  it("never touches another site's key or a catalog's last load", () => {
    const all = keysToReset(RESET_SCOPES, stored);
    expect(all).not.toContain("someone-else");
    expect(all).not.toContain("linkr-sd-catalog-cache:community");
    expect(all).toHaveLength(stored.length - 2);
  });
});

describe("databasesToReset", () => {
  it("deletes the attachments', templates' and vocabularies' databases only when asked", () => {
    expect(databasesToReset(["authors", "profile"])).toEqual([]);
    expect(databasesToReset(["protocols", "authors"])).toEqual(["linkr-sd-attachments"]);
    expect(databasesToReset(["templates", "vocabularies"])).toEqual(["linkr-sd-templates", "linkr-study-designer-vocabularies"]);
  });
});
