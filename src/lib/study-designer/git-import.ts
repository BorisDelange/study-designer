import JSZip from "jszip";
import { CatalogError, parseGitUrl, rawFileUrl, type CatalogEntry, type GitSource } from "./linkr-catalog";

/**
 * Importing from a git repository, in the browser alone: GitLab's API lists a repository's files
 * (`repository/tree`) and serves each (`repository/files/…/raw`) with
 * `access-control-allow-origin: *`, so a static site can read a public repository with no
 * server. Its archive (`repository/archive.zip`) is now refused to a page (406 to
 * a cross-origin read), so the files are read one by one and put in a ZIP here. Linkr clones on
 * its server instead; the result is the same, the repository's files as a ZIP, which then goes
 * through the import of a picked file. Only on the user's request (a button).
 *
 * Public repositories only: a private one would need a token kept in the browser, which
 * waits for server mode (as Linkr's private catalogs do).
 */

/** The largest repository read (its files' bytes): the import is held in memory. */
export const MAX_REPOSITORY_BYTES = 50 * 1024 * 1024;
/** The most files read from a repository: each is a request. */
export const MAX_REPOSITORY_FILES = 500;
const PER_PAGE = 100;
/** Files read at once. */
const PARALLEL = 6;

/** The GitLab API v4 URL of a page of a repository's files under `path` (all of them when empty), at a branch (or tag, or commit). */
export function repositoryTreeUrl(source: GitSource, path: string, page: number): string {
  return `https://${source.host}/api/v4/projects/${encodeURIComponent(source.project)}/repository/tree`
    + `?ref=${encodeURIComponent(source.branch)}&recursive=true&per_page=${PER_PAGE}&page=${page}${path ? `&path=${encodeURIComponent(path)}` : ""}`;
}

type Fetch = (url: string) => Promise<Response>;

/** `a/b/` from ` /a/b `, `""` for none. */
function folderPrefix(subdir: string | undefined): string {
  const clean = (subdir ?? "").trim().replace(/^\/+|\/+$/g, "");
  return clean ? `${clean}/` : "";
}

async function get(url: string, fetchFn: Fetch): Promise<Response> {
  let res: Response;
  try {
    res = await fetchFn(url);
  } catch {
    throw new CatalogError("network");
  }
  // GitLab answers 404 for a private repository read without a token, 401 on some instances.
  if (res.status === 404 || res.status === 401 || res.status === 403) throw new CatalogError("not-found");
  if (!res.ok) throw new CatalogError("network");
  return res;
}

/** The paths of a repository's files under `root` (`a/b/`, or `""`), page after page. */
async function listFiles(source: GitSource, root: string, fetchFn: Fetch): Promise<string[]> {
  const paths: string[] = [];
  for (let page = 1; ; page++) {
    const res = await get(repositoryTreeUrl(source, root.replace(/\/$/, ""), page), fetchFn);
    let list: unknown;
    try {
      list = await res.json();
    } catch {
      throw new CatalogError("malformed");
    }
    if (!Array.isArray(list)) throw new CatalogError("malformed");
    for (const item of list) {
      if (item && typeof item === "object" && (item as { type?: unknown }).type === "blob" && typeof (item as { path?: unknown }).path === "string") paths.push((item as { path: string }).path);
    }
    if (paths.length > MAX_REPOSITORY_FILES) throw new CatalogError("too-large");
    const next = Number(res.headers.get("x-next-page"));
    if (!next || list.length === 0) return paths.filter((p) => p.startsWith(root));
  }
}

/**
 * A repository's files, as a ZIP rooted at `subdir` (a catalog entry's folder; the whole
 * repository when none), named after the repository: what a user would pick as a file.
 * Throws a `CatalogError`: `not-found` (no such repository, branch or folder, or a private
 * repository), `too-large`, `network`, `malformed` (an answer that is no list of files).
 */
export async function fetchRepositoryZip(source: GitSource, subdir?: string, fetchFn: Fetch = (u) => fetch(u)): Promise<File> {
  const root = folderPrefix(subdir);
  const paths = await listFiles(source, root, fetchFn);
  if (paths.length === 0) throw new CatalogError("not-found");
  const out = new JSZip();
  let total = 0;
  for (let i = 0; i < paths.length; i += PARALLEL) {
    await Promise.all(
      paths.slice(i, i + PARALLEL).map(async (path) => {
        const res = await get(rawFileUrl(source, path), fetchFn);
        const bytes = await res.arrayBuffer().catch(() => {
          throw new CatalogError("network");
        });
        total += bytes.byteLength;
        if (total > MAX_REPOSITORY_BYTES) throw new CatalogError("too-large");
        out.file(path.slice(root.length), bytes);
      }),
    );
  }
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
