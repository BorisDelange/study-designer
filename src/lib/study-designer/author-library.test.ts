import { describe, expect, it } from "vitest";
import {
  AUTHOR_LIBRARY_FORMAT,
  authorAsCopy,
  authorAsReplacement,
  authorLibraryFileName,
  exportAuthorLibrary,
  findLibraryEntry,
  isInSyncWithLibrary,
  matchesAuthorSearch,
  mergeFromProtocolAuthor,
  newLibraryAuthor,
  parseAuthorLibrary,
  parseAuthorLibraryFile,
  partitionAuthorImport,
  protocolAuthorFromLibrary,
  serializeAuthorLibrary,
  sortLibraryAuthors,
  upsertLibraryAuthor,
} from "./author-library";
import type { Author } from "./types";

const NOW = new Date("2026-12-11T10:00:00.000Z");
const LATER = new Date("2026-12-12T10:00:00.000Z");

const ada = () =>
  newLibraryAuthor(
    { firstName: " Ada ", lastName: "Lovelace", affiliations: [{ id: "f1", text: " CHU de Rennes " }, { id: "f2", text: " " }], email: "ada@chu-rennes.fr", orcid: "0000-0002-1825-0097", profession: "statistician" },
    { now: NOW, authored: { createdBy: "Boris D", createdByDetails: { firstName: "Boris" } } },
  );

const protocolAuthor = (over: Partial<Author> = {}): Author => ({
  id: "a1",
  firstName: "Ada",
  lastName: "Lovelace",
  role: "PI",
  profession: "statistician",
  affiliations: [{ id: "p1", text: "CHU de Rennes" }],
  email: "ada@chu-rennes.fr",
  orcid: "0000-0002-1825-0097",
  ...over,
});

describe("newLibraryAuthor", () => {
  it("trims the fields, dates and signs the entry, and mints an identity", () => {
    const a = ada();
    expect(a.firstName).toBe("Ada");
    // An empty affiliation line is dropped; the others are trimmed.
    expect(a.affiliations).toEqual([{ id: "f1", text: "CHU de Rennes" }]);
    expect(a.createdAt).toBe(NOW.toISOString());
    expect(a.updatedAt).toBe(NOW.toISOString());
    expect(a.createdBy).toBe("Boris D");
    expect(a.id).not.toBe(a.lineageId);
    expect(a).not.toHaveProperty("role");
  });
});

describe("storage", () => {
  it("round-trips the directory", () => {
    const list = [ada()];
    expect(parseAuthorLibrary(serializeAuthorLibrary(list))).toEqual(list);
  });

  it("reads nothing from missing, broken or foreign data, and drops nameless entries", () => {
    expect(parseAuthorLibrary(null)).toEqual([]);
    expect(parseAuthorLibrary("{oops")).toEqual([]);
    expect(parseAuthorLibrary('{"projects":[]}')).toEqual([]);
    expect(parseAuthorLibrary('{"authors":[{"institution":"x"}, 3, {"lastName":"Curie"}]}')).toHaveLength(1);
  });
});

describe("matchesAuthorSearch", () => {
  const author = protocolAuthor({ role: "Investigateur principal", affiliations: [{ id: "p1", text: "CHU de Rennes", translations: { fr: { text: "Hôpital Pontchaillou" } } }] });
  it("matches every word in the name, affiliations (in either language), email, ORCID or role, ignoring accents and case", () => {
    expect(matchesAuthorSearch(author, "")).toBe(true);
    expect(matchesAuthorSearch(author, "ada lovelace")).toBe(true);
    expect(matchesAuthorSearch(author, "hopital")).toBe(true);
    expect(matchesAuthorSearch(author, "chu-rennes.fr")).toBe(true);
    expect(matchesAuthorSearch(author, "1825")).toBe(true);
    expect(matchesAuthorSearch(author, "investigateur ada")).toBe(true);
    expect(matchesAuthorSearch(author, "ada curie")).toBe(false);
  });
});

describe("sortLibraryAuthors", () => {
  it("sorts by last name then first name", () => {
    const list = [newLibraryAuthor({ firstName: "Marie", lastName: "Curie" }), newLibraryAuthor({ firstName: "Pierre", lastName: "Curie" }), ada()];
    expect(sortLibraryAuthors(list).map((a) => a.firstName)).toEqual(["Marie", "Pierre", "Ada"]);
  });
});

describe("protocol authors and the directory", () => {
  it("finds the entry by link, then ORCID, then email, then name", () => {
    const entry = ada();
    const other = newLibraryAuthor({ firstName: "Marie", lastName: "Curie" });
    const lib = [other, entry];
    expect(findLibraryEntry(lib, { libraryLineageId: entry.lineageId, firstName: "Someone" })).toBe(entry);
    expect(findLibraryEntry(lib, { orcid: "0000-0002-1825-0097" })).toBe(entry);
    expect(findLibraryEntry(lib, { email: "ADA@chu-rennes.fr " })).toBe(entry);
    expect(findLibraryEntry(lib, { firstName: "marie", lastName: "CURIE" })).toBe(other);
    expect(findLibraryEntry(lib, { firstName: "Nobody" })).toBeUndefined();
    expect(findLibraryEntry(lib, {})).toBeUndefined();
  });

  it("creates an entry for an author not in the directory", () => {
    const { entry, created } = mergeFromProtocolAuthor([], protocolAuthor(), { now: NOW, authored: { createdBy: "Me" } });
    expect(created).toBe(true);
    expect(entry).toMatchObject({ firstName: "Ada", affiliations: [{ text: "CHU de Rennes" }], createdBy: "Me" });
    expect(entry).not.toHaveProperty("role");
  });

  it("updates the linked entry, keeping its identity, author and creation date", () => {
    const existing = ada();
    const { entry, created } = mergeFromProtocolAuthor(
      [existing],
      protocolAuthor({ libraryLineageId: existing.lineageId, affiliations: [{ id: "p2", text: "AP-HP" }] }),
      { now: LATER, authored: { createdBy: "Someone else" } },
    );
    expect(created).toBe(false);
    expect(entry).toMatchObject({ id: existing.id, lineageId: existing.lineageId, affiliations: [{ text: "AP-HP" }], createdBy: "Boris D", createdAt: NOW.toISOString(), updatedAt: LATER.toISOString() });
    expect(upsertLibraryAuthor([existing], entry)).toEqual([entry]);
  });

  it("makes a linked protocol author with no role from an entry, and tells when they agree", () => {
    const entry = ada();
    const author = protocolAuthorFromLibrary(entry, "x");
    expect(author).toMatchObject({ id: "x", role: "", firstName: "Ada", libraryLineageId: entry.lineageId });
    expect(isInSyncWithLibrary({ ...author, role: "PI" }, entry)).toBe(true);
    expect(isInSyncWithLibrary({ ...author, email: "other@x.fr" }, entry)).toBe(false);
  });
});

describe("the directory file", () => {
  it("exports without local ids and imports back with new ids and the same lineage", () => {
    const entry = ada();
    const text = exportAuthorLibrary([entry], NOW);
    const file = JSON.parse(text);
    expect(file).toMatchObject({ format: AUTHOR_LIBRARY_FORMAT, version: 1, exportedAt: NOW.toISOString() });
    expect(file.authors[0]).not.toHaveProperty("id");

    const [back] = parseAuthorLibraryFile(text);
    expect(back.id).not.toBe(entry.id);
    const { id: _a, ...rest } = entry;
    const { id: _b, ...restBack } = back;
    expect(restBack).toEqual(rest);
  });

  it("refuses anything that is not a directory file", () => {
    expect(() => parseAuthorLibraryFile("not json")).toThrow("not-an-author-library");
    expect(() => parseAuthorLibraryFile('{"version":2,"projects":[]}')).toThrow("not-an-author-library");
    expect(() => parseAuthorLibraryFile('{"format":"study-designer-templates","authors":[]}')).toThrow("not-an-author-library");
    expect(parseAuthorLibraryFile('[{"firstName":"Marie","lastName":"Curie"}]')).toHaveLength(1);
  });

  it("is named by date", () => {
    expect(authorLibraryFileName(NOW)).toBe("study-designer-people-2026-12-11.json");
  });
});

describe("import conflicts", () => {
  it("splits fresh entries from those already here by lineage, and splits a lineage seen twice", () => {
    const here = ada();
    const incoming = parseAuthorLibraryFile(exportAuthorLibrary([here, newLibraryAuthor({ lastName: "Curie" })]));
    const twice = { ...incoming[1], id: "dup" };
    const { fresh, conflicts } = partitionAuthorImport([here], [...incoming, twice]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].existing).toBe(here);
    expect(fresh).toHaveLength(2);
    expect(fresh[1].parentLineageId).toBe(incoming[1].lineageId);
    expect(fresh[1].lineageId).not.toBe(incoming[1].lineageId);
  });

  it("replaces under the local identity, or keeps both with an identity of its own", () => {
    const here = ada();
    const incoming = { ...ada(), lineageId: here.lineageId, phone: "+33 1 00 00 00 00" };
    expect(authorAsReplacement(incoming, here)).toMatchObject({ id: here.id, lineageId: here.lineageId, phone: "+33 1 00 00 00 00" });
    const copy = authorAsCopy(incoming);
    expect(copy.lineageId).not.toBe(here.lineageId);
    expect(copy.parentLineageId).toBe(here.lineageId);
    expect(copy.createdBy).toBe("Boris D");
  });
});
