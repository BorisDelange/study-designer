import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { fetchEntryZip, fetchRepositoryZip, MAX_REPOSITORY_FILES, repositoryTreeUrl } from "./git-import";
import { parseGitUrl, type CatalogEntry } from "./linkr-catalog";

const SOURCE = parseGitUrl("https://framagit.org/interhop/linkr/linkr-public-content/protocol-templates/research-study.git", "v1.0.0")!;
const API = "https://framagit.org/api/v4/projects/interhop%2Flinkr%2Flinkr-public-content%2Fprotocol-templates%2Fresearch-study/repository";

/** GitLab's API on a repository of these files: its tree (filtered by `path`, in pages) and each file's raw bytes. */
function gitlab(files: Record<string, string>, calls: string[] = [], perPage = 100) {
  return async (url: string): Promise<Response> => {
    calls.push(url);
    const u = new URL(url);
    if (u.pathname.endsWith("/repository/tree")) {
      const path = u.searchParams.get("path");
      const all = Object.keys(files).filter((p) => !path || p.startsWith(`${path}/`));
      if (path && !all.length) return new Response("", { status: 404 });
      const page = Number(u.searchParams.get("page"));
      const slice = all.slice((page - 1) * perPage, page * perPage);
      const more = page * perPage < all.length;
      return new Response(JSON.stringify(slice.map((p) => ({ type: "blob", path: p }))), { headers: more ? { "x-next-page": String(page + 1) } : {} });
    }
    const m = /\/repository\/files\/(.+)\/raw$/.exec(decodeURIComponent(u.pathname));
    return m && m[1] in files ? new Response(files[m[1]]) : new Response("", { status: 404 });
  };
}

async function namesIn(file: File): Promise<Record<string, string>> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const out: Record<string, string> = {};
  for (const f of Object.values(zip.files)) if (!f.dir) out[f.name] = await f.async("string");
  return out;
}

describe("repositoryTreeUrl", () => {
  it("is GitLab's API tree route, every file of a folder at a ref, which allows cross-origin reads", () => {
    expect(repositoryTreeUrl(SOURCE, "", 1)).toBe(`${API}/tree?ref=v1.0.0&recursive=true&per_page=100&page=1`);
    expect(repositoryTreeUrl(SOURCE, "templates/anr", 2)).toBe(`${API}/tree?ref=v1.0.0&recursive=true&per_page=100&page=2&path=templates%2Fanr`);
  });
});

describe("fetchRepositoryZip", () => {
  it("gives the repository's files at its root, read one by one, as a ZIP named after it", async () => {
    const calls: string[] = [];
    const file = await fetchRepositoryZip(SOURCE, undefined, gitlab({ "template.json": "{}", "entity.json": "{\"type\":1}", "exports/a.docx": "W" }, calls));
    expect(calls[0]).toBe(repositoryTreeUrl(SOURCE, "", 1));
    expect(calls).toContain(`${API}/files/exports%2Fa.docx/raw?ref=v1.0.0`);
    expect(calls.some((c) => c.includes("archive"))).toBe(false);
    expect(file.name).toBe("research-study.zip");
    expect(await namesIn(file)).toEqual({ "template.json": "{}", "entity.json": "{\"type\":1}", "exports/a.docx": "W" });
  });

  it("reads every page of the list", async () => {
    const files = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`f${i}.txt`, String(i)]));
    expect(Object.keys(await namesIn(await fetchRepositoryZip(SOURCE, undefined, gitlab(files, [], 2))))).toHaveLength(5);
  });

  it("roots it at a folder of the repository when one is named", async () => {
    const repo = gitlab({ "README.md": "r", "templates/anr/template.json": "{}", "templates/anr/README.md": "anr", "templates/other/template.json": "x" });
    const file = await fetchRepositoryZip(SOURCE, "/templates/anr/", repo);
    expect(await namesIn(file)).toEqual({ "template.json": "{}", "README.md": "anr" });
    await expect(fetchRepositoryZip(SOURCE, "nowhere", repo)).rejects.toMatchObject({ kind: "not-found" });
  });

  it("says why it could not: no such repository (or a private one), too many files, offline, an answer that is no list", async () => {
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 404 }))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 401 }))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 500 }))).rejects.toMatchObject({ kind: "network" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => { throw new TypeError("offline"); })).rejects.toMatchObject({ kind: "network" });
    await expect(fetchRepositoryZip(SOURCE, undefined, gitlab({}))).rejects.toMatchObject({ kind: "not-found" });
    const many = Object.fromEntries(Array.from({ length: MAX_REPOSITORY_FILES + 1 }, (_, i) => [`f${i}`, ""]));
    await expect(fetchRepositoryZip(SOURCE, undefined, gitlab(many))).rejects.toMatchObject({ kind: "too-large" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("<html>"))).rejects.toMatchObject({ kind: "malformed" });
  });
});

describe("fetchEntryZip", () => {
  it("reads a catalog entry's repository at its branch and folder", async () => {
    const entry: CatalogEntry = {
      id: "anr", type: "protocol-template", name: "ANR", description: "",
      git: { url: "https://framagit.org/interhop/linkr/linkr-public-content/protocol-templates/research-study", branch: "v1.0.0", subdir: "templates/anr" },
    };
    const calls: string[] = [];
    const file = await fetchEntryZip(entry, gitlab({ "templates/anr/template.json": "{}" }, calls));
    expect(calls[0]).toBe(repositoryTreeUrl(SOURCE, "templates/anr", 1));
    expect(await namesIn(file)).toEqual({ "template.json": "{}" });
    await expect(fetchEntryZip({ ...entry, git: { url: "https://framagit.org/solo", branch: "main" } })).rejects.toMatchObject({ kind: "unsupported-host" });
  });
});
