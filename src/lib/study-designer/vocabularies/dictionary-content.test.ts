import { describe, expect, it } from "vitest";
import {
  githubRepoOf,
  planDictionarySync,
  readDictionaryTree,
  repoName,
  resolvedBaseUrl,
  sameRepo,
  syncedConceptSets,
  syncedDictionary,
  toConceptSet,
  zipPathsToTree,
  type StoredConceptSet,
} from "./dictionary-content";
import { isDictionaryFile } from "./dictionary-files";

/** A concept set file as INDICATE writes it (abridged). */
function indicateFile(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: `Set ${id}`,
    description: "Short description",
    version: "1.0.2",
    createdBy: "Jane Doe",
    createdDate: "2026-02-12",
    expression: {
      items: [
        {
          concept: { conceptId: 3027018, conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", conceptCode: "8867-4" },
          isExcluded: false,
          includeDescendants: true,
          includeMapped: false,
        },
      ],
    },
    tags: [],
    metadata: {
      uniqueId: `uid-${id}`,
      organization: { created: { name: "INDICATE Consortium", url: "https://indicate-eu.org" }, current: { name: "INDICATE Consortium", url: "https://indicate-eu.org" } },
      reviewStatus: "pending_review",
      translations: {
        en: { name: `Set ${id}`, category: "Vital signs", subcategory: "Cardiovascular", longDescription: "## Definition" },
        fr: { name: `Jeu ${id}`, category: "Signes vitaux", subcategory: "Cardiovasculaire" },
      },
    },
    ...overrides,
  };
}

describe("dictionary files", () => {
  it("keeps what a sync reads, nothing else of the repository", () => {
    expect(["concept_sets/1.json", "units/unit_conversions.json", "units/recommended_units.json", "config.json"].every(isDictionaryFile)).toBe(true);
    expect(["concept_sets_resolved/1.json", "concept_sets/old/1.json", "README.md"].some(isDictionaryFile)).toBe(false);
  });
});

describe("toConceptSet", () => {
  it("reads an INDICATE file into the app's concept set", () => {
    const set = toConceptSet(indicateFile(12), "concept_sets/12.json")!;
    expect(set.id).toBe("12");
    expect(set.name).toBe("Set 12");
    expect(set.expression.items[0].concept.conceptId).toBe("3027018");
    expect(set.expression.items[0].includeDescendants).toBe(true);
    expect(set.metadata).toMatchObject({
      version: "1.0.2",
      createdBy: "Jane Doe",
      description: "Short description",
      reviewStatus: "pending_review",
      uniqueId: "uid-12",
      organization: { name: "INDICATE Consortium", url: "https://indicate-eu.org" },
    });
    expect(set.metadata?.translations?.fr).toMatchObject({ name: "Jeu 12", category: "Signes vitaux" });
    expect(set.metadata?.translations?.en?.longDescription).toBe("## Definition");
    expect(set.metadata).not.toHaveProperty("tags");
  });

  it("takes the file name as id when the file has none, and accepts a bare items list", () => {
    const set = toConceptSet({ name: "Sepsis", items: [] }, "concept_sets/sepsis.json")!;
    expect(set.id).toBe("sepsis");
    expect(set.expression.items).toEqual([]);
  });

  it("rejects what is not a concept set", () => {
    expect(toConceptSet({ name: "No items" }, "concept_sets/x.json")).toBeNull();
    expect(toConceptSet([1, 2], "concept_sets/x.json")).toBeNull();
    expect(toConceptSet(null, "concept_sets/x.json")).toBeNull();
  });
});

describe("readDictionaryTree", () => {
  it("reads concept sets in natural order, units and the title", () => {
    const content = readDictionaryTree(
      {
        "concept_sets/10.json": JSON.stringify(indicateFile(10)),
        "concept_sets/2.json": JSON.stringify(indicateFile(2)),
        "concept_sets/broken.json": "{ not json",
        "units/unit_conversions.json": JSON.stringify([
          { conceptId: 1, sourceUnitConceptId: 8636, targetUnitConceptId: 8753, conversionFactor: 5.55 },
          { conceptId: 2, sourceUnitConceptId: 8636, targetUnitConceptId: 8753, conversionFactor: "1; DROP TABLE" },
        ]),
        "units/recommended_units.json": JSON.stringify([{ conceptId: 3027018, recommendedUnitConceptId: 8541 }]),
        "config.json": JSON.stringify({ title: "INDICATE Data Dictionary" }),
      },
      "abc123",
    );
    expect(content.conceptSets.map((c) => c.sourcePath)).toEqual(["concept_sets/2.json", "concept_sets/10.json"]);
    expect(content.conceptSets[0].uniqueId).toBe("uid-2");
    expect(content.unitConversions).toHaveLength(1);
    expect(content.recommendedUnits).toHaveLength(1);
    expect(content.title).toBe("INDICATE Data Dictionary");
    expect(content.commit).toBe("abc123");
  });
});

describe("zipPathsToTree", () => {
  it("drops the forge's top folder and everything a sync does not read", () => {
    const tree = zipPathsToTree({
      "data-dictionary-main/concept_sets/1.json": "a",
      "data-dictionary-main/concept_sets_resolved/1.json": "b",
      "data-dictionary-main/units/unit_conversions.json": "c",
      "data-dictionary-main/config.json": "d",
      "data-dictionary-main/docs/concept_sets/2.json": "e",
      "data-dictionary-main/README.md": "f",
    });
    expect(tree).toEqual({
      "concept_sets/1.json": "a",
      "units/unit_conversions.json": "c",
      "config.json": "d",
    });
  });

  it("reads an archive with no top folder", () => {
    expect(zipPathsToTree({ "concept_sets/1.json": "a" })).toEqual({ "concept_sets/1.json": "a" });
  });

  it("returns nothing for an archive without concept sets", () => {
    expect(zipPathsToTree({ "repo/README.md": "x", "repo/my_concept_sets/1.json": "y" })).toEqual({});
  });
});

describe("planDictionarySync", () => {
  const incoming = (id: number, overrides: Record<string, unknown> = {}) => {
    const path = `concept_sets/${id}.json`;
    const set = toConceptSet(indicateFile(id, overrides), path)!;
    return { sourcePath: path, uniqueId: set.metadata?.uniqueId, set };
  };
  const stored = (localId: string, id: number, overrides: Record<string, unknown> = {}): StoredConceptSet => ({
    ...incoming(id, overrides),
    id: localId,
    dictionaryId: "d1",
  });

  it("adds, updates in place, removes and counts the unchanged", () => {
    const plan = planDictionarySync(
      [stored("a", 1), stored("b", 2), stored("c", 3)],
      [incoming(1), incoming(2, { version: "1.1.0" }), incoming(4)],
    );
    expect(plan.added.map((s) => s.sourcePath)).toEqual(["concept_sets/4.json"]);
    expect(plan.updated).toEqual([expect.objectContaining({ id: "b", fromVersion: "1.0.2" })]);
    expect(plan.updated[0].incoming.set.metadata?.version).toBe("1.1.0");
    expect(plan.removed.map((s) => s.id)).toEqual(["c"]);
    expect(plan.unchanged).toBe(1);
  });

  it("gives the sets and the summary the dictionary has once synced, as the server is sent them", () => {
    const existing = [stored("a", 1), stored("b", 2), stored("c", 3), { ...stored("z", 9), dictionaryId: "other" }];
    const plan = planDictionarySync(existing.slice(0, 3), [incoming(1), incoming(2, { version: "1.1.0" }), incoming(4)]);
    const sets = syncedConceptSets(existing, "d1", plan, () => "new");
    expect(sets.map((s) => [s.id, s.sourcePath])).toEqual([["a", "concept_sets/1.json"], ["b", "concept_sets/2.json"], ["new", "concept_sets/4.json"]]);
    expect(sets[1].set.metadata?.version).toBe("1.1.0");
    expect(sets.every((s) => s.dictionaryId === "d1")).toBe(true);

    const dictionary = { id: "d1", name: "D", createdAt: "x", syncedAt: "x", conceptSetCount: 3, unitConversionCount: 0, recommendedUnitCount: 0 };
    const content = { conceptSets: [], unitConversions: [], recommendedUnits: [], commit: "abc" };
    expect(syncedDictionary(dictionary, plan, content, "2026-12-21")).toEqual({ ...dictionary, commit: "abc", syncedAt: "2026-12-21", conceptSetCount: 3 });
  });

  it("follows a set by its uniqueId when its file is renamed", () => {
    const renamed = { ...incoming(1), sourcePath: "concept_sets/heart-rate.json" };
    const plan = planDictionarySync([stored("a", 1)], [renamed]);
    expect(plan.updated.map((u) => u.id)).toEqual(["a"]);
    expect(plan.added).toEqual([]);
    expect(plan.removed).toEqual([]);
  });

  it("keys a set without uniqueId on its file, and ignores key order", () => {
    const bare = { sourcePath: "concept_sets/x.json", set: { id: "x", name: "X", expression: { items: [] } } };
    const reordered = { sourcePath: "concept_sets/x.json", set: { expression: { items: [] }, name: "X", id: "x" } };
    const plan = planDictionarySync([{ ...bare, id: "a", dictionaryId: "d1" }], [reordered]);
    expect(plan.unchanged).toBe(1);
  });

  it("keeps the first of two files sharing a uniqueId", () => {
    const plan = planDictionarySync([], [incoming(1), { ...incoming(1), sourcePath: "concept_sets/1-copy.json" }]);
    expect(plan.added.map((s) => s.sourcePath)).toEqual(["concept_sets/1.json"]);
  });
});

describe("repositories", () => {
  it("reads owner and repository from GitHub URLs", () => {
    expect(githubRepoOf("https://github.com/indicate-eu/data-dictionary")).toEqual({ owner: "indicate-eu", repo: "data-dictionary" });
    expect(githubRepoOf("git@github.com:indicate-eu/data-dictionary.git")).toEqual({ owner: "indicate-eu", repo: "data-dictionary" });
    expect(githubRepoOf("https://github.com/indicate-eu/data-dictionary/")).toEqual({ owner: "indicate-eu", repo: "data-dictionary" });
    expect(githubRepoOf("https://framagit.org/a/b")).toBeNull();
  });

  it("reads a repository on github.com only, with owner and name of GitHub's characters", () => {
    expect(githubRepoOf("https://evilgithub.com/a/b")).toBeNull();
    expect(githubRepoOf("https://example.org/github.com/a/b")).toBeNull();
    expect(githubRepoOf("https://github.com.example.org/a/b")).toBeNull();
    expect(githubRepoOf("https://github.com/../b")).toBeNull();
    expect(githubRepoOf("https://github.com/a/..")).toBeNull();
    expect(githubRepoOf("https://github.com/a/b%2F..")).toBeNull();
    expect(githubRepoOf("https://github.com/a/b/c")).toBeNull();
    expect(githubRepoOf("https://www.github.com/A_b/c.d-e")).toEqual({ owner: "A_b", repo: "c.d-e" });
  });

  it("takes the branch a /tree/ address names", () => {
    expect(githubRepoOf("https://github.com/indicate-eu/data-dictionary/tree/main")).toEqual({ owner: "indicate-eu", repo: "data-dictionary", branch: "main" });
    expect(githubRepoOf("https://github.com/a/b/tree/release%2F2026/")).toEqual({ owner: "a", repo: "b", branch: "release/2026" });
    expect(githubRepoOf("https://github.com/a/b/tree/%E0")).toBeNull();
  });

  it("names a repository and compares spellings", () => {
    expect(repoName("https://github.com/indicate-eu/data-dictionary.git")).toBe("data-dictionary");
    expect(sameRepo("https://github.com/Indicate-eu/data-dictionary.git", "https://github.com/indicate-eu/data-dictionary/")).toBe(true);
    expect(sameRepo("https://github.com/a/b", undefined)).toBe(false);
  });

  it("points resolved concepts at the synced commit of a GitHub dictionary", () => {
    expect(resolvedBaseUrl({ sourceRepo: "https://github.com/indicate-eu/data-dictionary", branch: "main", commit: "abc" }))
      .toBe("https://raw.githubusercontent.com/indicate-eu/data-dictionary/abc");
    expect(resolvedBaseUrl({ sourceRepo: "https://github.com/a/b", branch: "dev" })).toBe("https://raw.githubusercontent.com/a/b/dev");
    expect(resolvedBaseUrl({})).toBeNull();
  });
});
