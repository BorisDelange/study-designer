import { describe, expect, it } from "vitest";
import { attachmentsToReset, databasesToReset, keysToReset, RESET_SCOPES } from "./reset";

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
    // Their copies kept aside when they could not be read go with them, and with no other kind.
    const aside = "linkr-study-designer.corrupt-2026-12-21T10:00:00.000Z";
    expect(keysToReset(["protocols"], [...stored, aside])).toEqual(["linkr-study-designer", aside]);
    expect(keysToReset(["preferences"], [...stored, aside])).not.toContain(aside);
    expect(keysToReset(["templates"], stored)).toEqual(["linkr-sd-protocol-templates", "linkr-sd-word-templates-moved"]);
    expect(keysToReset(["authors", "dataModels"], stored)).toEqual(["linkr-sd-authors", "linkr-sd-organizations", "linkr-sd-data-models"]);
    expect(keysToReset(["profile"], stored)).toEqual(["linkr-sd-profile"]);
    // This Study Designer: its Summary page and its organisation.
    expect(keysToReset(["instance"], stored)).toEqual(["linkr-sd-instance", "linkr-sd-organization"]);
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
  it("deletes the templates' and vocabularies' databases only when asked, never the attachments' one that kinds share", () => {
    expect(databasesToReset(["authors", "profile"])).toEqual([]);
    expect(databasesToReset(["protocols", "costReferences", "authors"])).toEqual([]);
    expect(databasesToReset(["templates", "vocabularies"])).toEqual(["linkr-sd-templates", "linkr-study-designer-vocabularies"]);
  });
});

describe("attachmentsToReset", () => {
  const held = { protocols: ["p1", "shared"], templates: ["t1", "shared"], costReferences: ["c1"] };

  it("deletes the files the kinds reset hold, not the ones a kind kept holds too", () => {
    expect(attachmentsToReset(["protocols"], held)).toEqual(["p1"]);
    expect(attachmentsToReset(["costReferences"], held)).toEqual(["c1"]);
    expect(attachmentsToReset(["protocols", "templates"], held).sort()).toEqual(["p1", "shared", "t1"]);
    expect(attachmentsToReset(["authors", "profile"], held)).toEqual([]);
  });
});
