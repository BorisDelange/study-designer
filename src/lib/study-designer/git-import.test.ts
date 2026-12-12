import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { fetchEntryZip, fetchRepositoryZip, MAX_REPOSITORY_BYTES, repositoryArchiveUrl } from "./git-import";
import { parseGitUrl, type CatalogEntry } from "./linkr-catalog";

const SOURCE = parseGitUrl("https://framagit.org/interhop/linkr/linkr-public-content/protocol-templates/research-study.git", "v1.0.0")!;
const ARCHIVE = "https://framagit.org/api/v4/projects/interhop%2Flinkr%2Flinkr-public-content%2Fprotocol-templates%2Fresearch-study/repository/archive.zip?sha=v1.0.0";

/** GitLab's archive: every file under one `<repo>-<ref>-<sha>/` folder. */
async function archive(files: Record<string, string>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [path, text] of Object.entries(files)) zip.file(`research-study-v1.0.0-15ace08/${path}`, text);
  return zip.generateAsync({ type: "arraybuffer" });
}

async function namesIn(file: File): Promise<Record<string, string>> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const out: Record<string, string> = {};
  for (const f of Object.values(zip.files)) if (!f.dir) out[f.name] = await f.async("string");
  return out;
}

describe("repositoryArchiveUrl", () => {
  it("is GitLab's API archive route, which allows cross-origin reads", () => {
    expect(repositoryArchiveUrl(SOURCE)).toBe(ARCHIVE);
  });
});

describe("fetchRepositoryZip", () => {
  it("gives the repository's files at its root, as a ZIP named after it", async () => {
    const calls: string[] = [];
    const body = await archive({ "template.json": "{}", "entity.json": "{\"type\":1}", "exports/a.docx": "W" });
    const file = await fetchRepositoryZip(SOURCE, undefined, async (url) => (calls.push(url), new Response(body)));
    expect(calls).toEqual([ARCHIVE]);
    expect(file.name).toBe("research-study.zip");
    expect(await namesIn(file)).toEqual({ "template.json": "{}", "entity.json": "{\"type\":1}", "exports/a.docx": "W" });
  });

  it("roots it at a folder of the repository when one is named", async () => {
    const body = await archive({ "README.md": "r", "templates/anr/template.json": "{}", "templates/anr/README.md": "anr", "templates/other/template.json": "x" });
    const file = await fetchRepositoryZip(SOURCE, "/templates/anr/", async () => new Response(body));
    expect(await namesIn(file)).toEqual({ "template.json": "{}", "README.md": "anr" });
    await expect(fetchRepositoryZip(SOURCE, "nowhere", async () => new Response(body))).rejects.toMatchObject({ kind: "not-found" });
  });

  it("says why it could not: no such repository (or a private one), too large, offline, not a ZIP", async () => {
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 404 }))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 401 }))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => new Response("", { status: 500 }))).rejects.toMatchObject({ kind: "network" });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => { throw new TypeError("offline"); })).rejects.toMatchObject({ kind: "network" });
    const big = new Response("x", { headers: { "content-length": String(MAX_REPOSITORY_BYTES + 1) } });
    await expect(fetchRepositoryZip(SOURCE, undefined, async () => big)).rejects.toMatchObject({ kind: "too-large" });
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
    const body = await archive({ "templates/anr/template.json": "{}" });
    const file = await fetchEntryZip(entry, async (url) => (calls.push(url), new Response(body)));
    expect(calls).toEqual([ARCHIVE]);
    expect(await namesIn(file)).toEqual({ "template.json": "{}" });
    await expect(fetchEntryZip({ ...entry, git: { url: "https://framagit.org/solo", branch: "main" } })).rejects.toMatchObject({ kind: "unsupported-host" });
  });
});
