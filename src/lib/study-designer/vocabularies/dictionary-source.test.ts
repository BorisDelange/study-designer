import { afterEach, describe, expect, it, vi } from "vitest";
import { DICTIONARY_ERRORS, readDictionarySource } from "./dictionary-source";

const SHA = "0123456789abcdef";
const conceptSet = JSON.stringify({
  id: 1,
  name: "Heart rate",
  expression: { items: [{ concept: { conceptId: 3027018, conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", conceptCode: "8867-4" } }] },
});

interface Repo {
  head?: number;
  tree?: number;
  truncated?: boolean;
  files: Record<string, string | number>;
}

/** GitHub's API and raw files for one repository, `a/b`; a number is an HTTP status. */
function stubGitHub(repo: Repo): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (input.startsWith("https://api.github.com/repos/a/b/commits/")) return repo.head ? json({}, repo.head) : json({ sha: SHA });
    if (input.startsWith(`https://api.github.com/repos/a/b/git/trees/${SHA}`)) {
      if (repo.tree) return json({}, repo.tree);
      return json({ tree: Object.keys(repo.files).map((path) => ({ path, type: "blob" })), truncated: repo.truncated ?? false });
    }
    const raw = `https://raw.githubusercontent.com/a/b/${SHA}/`;
    if (input.startsWith(raw)) {
      const path = input.slice(raw.length).split("/").map(decodeURIComponent).join("/");
      const file = repo.files[path];
      if (file === undefined) return new Response("", { status: 404 });
      return typeof file === "number" ? new Response("", { status: file }) : new Response(file);
    }
    return new Response("", { status: 404 });
  });
  return asked;
}

const read = (url = "https://github.com/a/b", branch = "main") => readDictionarySource({ kind: "repo", url, branch });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readDictionarySource from GitHub", () => {
  it("reads the concept sets at the branch's head, file names encoded in the raw URLs", async () => {
    const asked = stubGitHub({ files: { "concept_sets/heart rate#1.json": conceptSet, "README.md": "x" } });
    const content = await read();
    expect(content.commit).toBe(SHA);
    expect(content.conceptSets).toHaveLength(1);
    expect(asked).toContain(`https://raw.githubusercontent.com/a/b/${SHA}/concept_sets/heart%20rate%231.json`);
    expect(asked.some((u) => u.endsWith("README.md"))).toBe(false);
  });

  it("reads the branch a /tree/ address names", async () => {
    const asked = stubGitHub({ files: { "concept_sets/1.json": conceptSet } });
    await read("https://github.com/a/b/tree/dev");
    expect(asked[0]).toBe("https://api.github.com/repos/a/b/commits/dev");
  });

  it("says a repository or branch was not found", async () => {
    stubGitHub({ head: 404, files: {} });
    await expect(read()).rejects.toThrow(DICTIONARY_ERRORS.repoNotFound);
  });

  it("says GitHub's request limit was reached (403 or 429)", async () => {
    stubGitHub({ head: 403, files: {} });
    await expect(read()).rejects.toThrow(DICTIONARY_ERRORS.githubLimit);
    stubGitHub({ files: { "concept_sets/1.json": conceptSet, "concept_sets/2.json": 429 } });
    await expect(read()).rejects.toThrow(DICTIONARY_ERRORS.githubLimit);
  });

  it("fails as a whole when one file cannot be read, so no set is taken for removed", async () => {
    stubGitHub({ files: { "concept_sets/1.json": conceptSet, "concept_sets/2.json": 500 } });
    await expect(read()).rejects.toThrow(DICTIONARY_ERRORS.repoUnreadable);
  });

  it("refuses a listing GitHub cut short", async () => {
    stubGitHub({ truncated: true, files: { "concept_sets/1.json": conceptSet } });
    await expect(read()).rejects.toThrow(DICTIONARY_ERRORS.repoTooLarge);
  });

  it("reads github.com only", async () => {
    const asked = stubGitHub({ files: {} });
    await expect(read("https://example.org/github.com/a/b")).rejects.toThrow(DICTIONARY_ERRORS.notGithub);
    expect(asked).toEqual([]);
  });
});
