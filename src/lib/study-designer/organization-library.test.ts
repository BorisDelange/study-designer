import { describe, expect, it } from "vitest";
import {
  exportAuthorLibrary,
  newLibraryAuthor,
  parseAuthorLibrary,
  parseAuthorLibraryFile,
  parseDirectoryOrganizations,
  serializeAuthorLibrary,
  unlinkOrganization,
  updateLibraryAuthor,
  withOrganizations,
} from "./author-library";
import {
  cleanOrganizationFields,
  linkedOrganizations,
  matchesOrganizationSearch,
  newOrganization,
  organizationAsCopy,
  organizationAsReplacement,
  organizationName,
  parseOrganizationLibrary,
  partitionOrganizationImport,
  peopleLinkedTo,
  readOrganization,
  serializeOrganizationLibrary,
  sortOrganizations,
  updateOrganization,
} from "./organization-library";

const NOW = new Date("2026-12-12T10:00:00Z");
const chu = newOrganization({ name: { fr: "CHU de Rennes", en: "Rennes University Hospital" }, type: "hospital", location: "Rennes", country: "France", referenceId: "FINESS 350005179" }, { now: NOW, notes: " Coordonnateur " });
const inserm = newOrganization({ name: { fr: "Inserm" }, type: "research_institute" }, { now: NOW });

describe("organisations", () => {
  it("are Linkr's fields, cleaned: trimmed, empty ones dropped, a custom type only for other", () => {
    expect(cleanOrganizationFields({ name: { fr: "  CHU  ", en: "" }, type: "hospital", customType: { fr: "x" }, location: " Rennes ", website: "", email: 3 })).toEqual({ name: { fr: "CHU" }, type: "hospital", location: "Rennes" });
    expect(cleanOrganizationFields({ name: "Rennes Hospital", type: "other", customType: { fr: "Groupement" } })).toEqual({ name: { en: "Rennes Hospital" }, type: "other", customType: { fr: "Groupement" } });
    expect(cleanOrganizationFields({ name: { fr: "X" }, type: "embassy" }).type).toBeUndefined();
    // Linkr's location may be localized: its text is kept.
    expect(cleanOrganizationFields({ name: { fr: "X" }, location: { fr: "Rennes", en: "Rennes" } }).location).toBe("Rennes");
    expect(chu.notes).toBe("Coordonnateur");
  });

  it("are named in the page's language, else the other, sorted and searched by name, city or identifier", () => {
    expect(organizationName(chu, "en")).toBe("Rennes University Hospital");
    expect(organizationName(inserm, "en")).toBe("Inserm");
    expect(sortOrganizations([chu, inserm], "fr").map((o) => organizationName(o, "fr"))).toEqual(["CHU de Rennes", "Inserm"]);
    expect(matchesOrganizationSearch(chu, "rennes chu")).toBe(true);
    expect(matchesOrganizationSearch(chu, "350005179")).toBe(true);
    expect(matchesOrganizationSearch(chu, "inserm")).toBe(false);
  });

  it("keep their identity and creation through an edit", () => {
    const later = new Date("2026-12-13T10:00:00Z");
    const edited = updateOrganization(chu, { name: { fr: "CHU Rennes" }, type: "hospital" }, later);
    expect(edited).toMatchObject({ id: chu.id, lineageId: chu.lineageId, createdAt: chu.createdAt, updatedAt: later.toISOString(), notes: "Coordonnateur" });
    expect(edited.location).toBeUndefined();
    expect(updateOrganization(chu, chu, later, "").notes).toBeUndefined();
  });

  it("round-trip in storage; one without a name is dropped", () => {
    expect(parseOrganizationLibrary(serializeOrganizationLibrary([chu, inserm]))).toEqual([chu, inserm]);
    expect(parseOrganizationLibrary("{not json")).toEqual([]);
    expect(readOrganization({ name: { fr: " " } }, NOW.toISOString())).toBeNull();
    expect(readOrganization("x", NOW.toISOString())).toBeNull();
    // Who made it: the known fields that are text, nothing else.
    expect(readOrganization({ name: { fr: "CHU" }, createdByDetails: { lastName: "Lovelace", email: 1, extra: "x" } }, NOW.toISOString())?.createdByDetails).toEqual({ lastName: "Lovelace" });
    expect(readOrganization({ name: { fr: "CHU" }, createdByDetails: "Ada" }, NOW.toISOString())).not.toHaveProperty("createdByDetails");
  });

  it("are recognized by lineage on import: Replace keeps the local id, Keep both records its source", () => {
    const incoming = { ...chu, id: "other", name: { fr: "CHU de Rennes (2027)" } };
    const { fresh, conflicts } = partitionOrganizationImport([chu], [incoming, inserm, inserm]);
    expect(conflicts).toEqual([{ incoming, existing: chu }]);
    expect(fresh).toHaveLength(2);
    expect(fresh[0].lineageId).toBe(inserm.lineageId);
    expect(fresh[1].parentLineageId).toBe(inserm.lineageId);
    expect(organizationAsReplacement(incoming, chu)).toMatchObject({ id: chu.id, lineageId: chu.lineageId, name: { fr: "CHU de Rennes (2027)" } });
    expect(organizationAsCopy(incoming)).toMatchObject({ parentLineageId: chu.lineageId });
    expect(organizationAsCopy(incoming).lineageId).not.toBe(chu.lineageId);
  });
});

describe("people linked to organisations", () => {
  const ada = withOrganizations(newLibraryAuthor({ firstName: "Ada", lastName: "Lovelace", affiliations: [{ id: "a1", text: "Medical intensive care unit, Rennes" }] }, { now: NOW }), [chu.lineageId, inserm.lineageId, chu.lineageId]);

  it("hold the organisations' lineages, once each; the affiliations stay free text", () => {
    expect(ada.organizations).toEqual([chu.lineageId, inserm.lineageId]);
    expect(ada.affiliations?.[0].text).toBe("Medical intensive care unit, Rennes");
    expect(linkedOrganizations(ada.organizations, [inserm, chu]).map((o) => o.lineageId)).toEqual([chu.lineageId, inserm.lineageId]);
    expect(linkedOrganizations(["gone", inserm.lineageId], [inserm, chu])).toEqual([inserm]);
    expect(withOrganizations(ada, []).organizations).toBeUndefined();
  });

  it("keep their links through an edit and in storage, and lose them when the organisation is deleted", () => {
    expect(updateLibraryAuthor(ada, { lastName: "King" }, NOW).organizations).toEqual(ada.organizations);
    expect(parseAuthorLibrary(serializeAuthorLibrary([ada]))[0].organizations).toEqual(ada.organizations);
    expect(peopleLinkedTo(chu, [ada])).toBe(1);
    const [after] = unlinkOrganization([ada], chu.lineageId);
    expect(after.organizations).toEqual([inserm.lineageId]);
    expect(peopleLinkedTo(chu, [after])).toBe(0);
  });

  it("travel in the directory file with the organisations; an older file has none", () => {
    const text = exportAuthorLibrary([ada], NOW, [chu, inserm]);
    expect(parseAuthorLibraryFile(text)[0].organizations).toEqual(ada.organizations);
    const orgs = parseDirectoryOrganizations(text);
    expect(orgs.map((o) => o.lineageId)).toEqual([chu.lineageId, inserm.lineageId]);
    expect(orgs[0].id).not.toBe(chu.id);
    expect(JSON.parse(exportAuthorLibrary([ada], NOW)).organizations).toBeUndefined();
    expect(parseDirectoryOrganizations(exportAuthorLibrary([ada], NOW))).toEqual([]);
    expect(() => parseDirectoryOrganizations("{\"format\":\"other\"}")).toThrow();
  });
});
