import JSZip from "jszip";
import { CatalogError, parseGitUrl, type CatalogEntry, type GitSource } from "./linkr-catalog";

/**
 * Importing from a git repository, in the browser alone: GitLab's API serves a repository
 * as one ZIP (`repository/archive.zip`), with `access-control-allow-origin: *` as its raw
 * files, so a static site can read a public repository with no server. Linkr clones on its
 * server instead; the result is the same, the repository's files as a ZIP, which then goes
 * through the import of a picked file. Only on the user's request (a button).
 *
 * Public repositories only: a private one would need a token kept in the browser, which
 * waits for server mode (as Linkr's private catalogs do).
 */

/** The largest repository read (the archive's bytes): the import is held in memory. */
export const MAX_REPOSITORY_BYTES = 50 * 1024 * 1024;

/** The GitLab API v4 URL of a repository's ZIP at a branch (or tag, or commit). */
export function repositoryArchiveUrl(source: GitSource): string {
  return `https://${source.host}/api/v4/projects/${encodeURIComponent(source.project)}/repository/archive.zip?sha=${encodeURIComponent(source.branch)}`;
}

type Fetch = (url: string) => Promise<Response>;

/** `a/b/` from ` /a/b `, `""` for none. */
function folderPrefix(subdir: string | undefined): string {
  const clean = (subdir ?? "").trim().replace(/^\/+|\/+$/g, "");
  return clean ? `${clean}/` : "";
}

/**
 * A repository's files, as a ZIP rooted at `subdir` (a catalog entry's folder; the whole
 * repository when none), named after the repository: what a user would pick as a file.
 * GitLab's archive puts every file under one folder (`<repo>-<branch>-<sha>/`), stripped
 * here. Throws a `CatalogError`: `not-found` (no such repository, branch or folder, or a
 * private repository), `too-large`, `network`, `malformed` (not a ZIP).
 */
export async function fetchRepositoryZip(source: GitSource, subdir?: string, fetchFn: Fetch = (u) => fetch(u)): Promise<File> {
  let res: Response;
  try {
    res = await fetchFn(repositoryArchiveUrl(source));
  } catch {
    throw new CatalogError("network");
  }
  // GitLab answers 404 for a private repository read without a token, 401 on some instances.
  if (res.status === 404 || res.status === 401 || res.status === 403) throw new CatalogError("not-found");
  if (!res.ok) throw new CatalogError("network");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_REPOSITORY_BYTES) throw new CatalogError("too-large");
  const bytes = await res.arrayBuffer().catch(() => {
    throw new CatalogError("network");
  });
  if (bytes.byteLength > MAX_REPOSITORY_BYTES) throw new CatalogError("too-large");
  let archive: JSZip;
  try {
    archive = await JSZip.loadAsync(bytes);
  } catch {
    throw new CatalogError("malformed");
  }
  const files = Object.values(archive.files).filter((f) => !f.dir);
  const top = files[0]?.name.includes("/") ? files[0].name.slice(0, files[0].name.indexOf("/") + 1) : "";
  const root = (top && files.every((f) => f.name.startsWith(top)) ? top : "") + folderPrefix(subdir);
  const out = new JSZip();
  let count = 0;
  for (const f of files) {
    if (!f.name.startsWith(root)) continue;
    out.file(f.name.slice(root.length), await f.async("uint8array"));
    count++;
  }
  if (count === 0) throw new CatalogError("not-found");
  const data = await out.generateAsync({ type: "uint8array" });
  const name = `${source.project.split("/").pop() || "repository"}.zip`;
  return new File([data as BlobPart], name, { type: "application/zip" });
}

/** A catalog entry's files, read from its repository (its branch, its folder) as `fetchRepositoryZip` reads them. */
export async function fetchEntryZip(entry: CatalogEntry, fetchFn?: Fetch): Promise<File> {
  const source = parseGitUrl(entry.git.url, entry.git.branch);
  if (!source) throw new CatalogError("unsupported-host");
  return fetchRepositoryZip(source, entry.git.subdir, fetchFn);
}
