/**
 * Reading a data dictionary from where it lives: a GitHub repository (the
 * user clicks *Read*; GitHub's API lists the tree at the branch's head, then
 * raw.githubusercontent.com serves the files, both answering cross-origin
 * requests), or a ZIP of the repository, as a forge's "Download ZIP" gives it.
 * Other forges' APIs do not answer a page from another site, so without a
 * server only GitHub repositories, or their ZIP, can be read.
 */
import { isDictionaryFile } from "./dictionary-files";
import { githubRepoOf, readDictionaryTree, zipPathsToTree, type DictionaryContent } from "./dictionary-content";

export type DictionarySource =
  | { kind: "repo"; url: string; branch: string }
  | { kind: "zip"; file: File };

/** Error messages are label keys, translated where they are shown. */
export const DICTIONARY_ERRORS = {
  notGithub: "sd.vocabularies.errors.notGithub",
  repoNotFound: "sd.vocabularies.errors.repoNotFound",
  repoUnreadable: "sd.vocabularies.errors.repoUnreadable",
  noConceptSets: "sd.vocabularies.errors.noConceptSets",
} as const;

async function fromGitHub(owner: string, repo: string, branch: string): Promise<{ files: Record<string, string>; commit: string }> {
  const api = `https://api.github.com/repos/${owner}/${repo}`;
  const head = await fetch(`${api}/commits/${encodeURIComponent(branch)}`);
  if (!head.ok) throw new Error(DICTIONARY_ERRORS.repoNotFound);
  const sha = String(((await head.json()) as { sha: string }).sha);
  const tree = await fetch(`${api}/git/trees/${sha}?recursive=1`);
  if (!tree.ok) throw new Error(DICTIONARY_ERRORS.repoUnreadable);
  const paths = ((await tree.json()) as { tree: { path: string; type: string }[] }).tree
    .filter((e) => e.type === "blob" && isDictionaryFile(e.path))
    .map((e) => e.path);
  const files: Record<string, string> = {};
  for (let i = 0; i < paths.length; i += 20) {
    await Promise.all(
      paths.slice(i, i + 20).map(async (path) => {
        const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${path}`);
        // A file skipped here would read as removed, and the sync would delete its set.
        if (!res.ok) throw new Error(DICTIONARY_ERRORS.repoUnreadable);
        files[path] = await res.text();
      }),
    );
  }
  return { files, commit: sha };
}

async function fromZip(file: File): Promise<Record<string, string>> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);
  const entries: Record<string, string> = {};
  for (const [path, entry] of Object.entries(zip.files)) {
    if (!entry.dir && path.toLowerCase().endsWith(".json")) entries[path] = await entry.async("string");
  }
  return zipPathsToTree(entries);
}

/** The dictionary's content: the head of the repository's branch, or the ZIP's. */
export async function readDictionarySource(source: DictionarySource): Promise<DictionaryContent> {
  let content: DictionaryContent;
  if (source.kind === "repo") {
    const gh = githubRepoOf(source.url);
    if (!gh) throw new Error(DICTIONARY_ERRORS.notGithub);
    const { files, commit } = await fromGitHub(gh.owner, gh.repo, source.branch.trim() || "main");
    content = readDictionaryTree(files, commit);
  } else {
    content = readDictionaryTree(await fromZip(source.file), null);
  }
  if (content.conceptSets.length === 0) throw new Error(DICTIONARY_ERRORS.noConceptSets);
  return content;
}
