/**
 * Linkr's community catalog, read from the browser.
 *
 * The catalog is a git repository on framagit.org (`linkr-catalog`) whose
 * `catalog.json` lists shared entities (projects, schemas, rule sets…), each with
 * the git repository it lives in. Study Designer lists its protocol templates and
 * schemas (`catalog-sources.ts`), and installs one by reading its repository
 * (`git-import.ts`).
 *
 * Every file is read through the GitLab API v4 raw-file route: unlike `/-/raw/`,
 * it answers with `access-control-allow-origin: *`, so a static site can read it
 * with no server. Nothing is fetched until the user asks (a button).
 */

/** Linkr's `LocalizedString` (`{ en, fr }`), or a plain string in older entries. */
export type LocalizedValue = Record<string, string> | string;

/** The community catalog, as in Linkr's settings. */
export const DEFAULT_CATALOG_URL = "https://framagit.org/interhop/linkr/linkr-catalog";
export const DEFAULT_CATALOG_BRANCH = "main";

/** The `schemaVersion` of `catalog.json` this code reads (Linkr 2.4.7's). */
export const CATALOG_SCHEMA_VERSION = 1;

export interface GitSource {
  host: string;
  /** Project path, `group/subgroup/repo`, not encoded. */
  project: string;
  branch: string;
}

/** A catalog entry, as Linkr's catalog writes it (the fields used here). */
export interface CatalogEntry {
  id: string;
  type: string;
  git: { url: string; branch: string; subdir?: string };
  name: LocalizedValue;
  description: LocalizedValue;
  author?: { name?: string; affiliation?: LocalizedValue; profession?: LocalizedValue; email?: string; orcid?: string };
  /** Linkr's `OrganizationInfo`. */
  organization?: { name?: LocalizedValue; type?: string; customType?: LocalizedValue; location?: LocalizedValue; country?: LocalizedValue; website?: string; email?: string; referenceId?: string };
  badges?: string[];
  license?: string;
  minAppVersion?: string;
  status?: "wip" | "deprecated" | "unreachable";
  version?: string;
  createdAt?: string;
  updatedAt?: string;
  lineageId?: string;
}

export type CatalogErrorKind = "network" | "not-found" | "malformed" | "unsupported-version" | "unsupported-host" | "too-large";

export class CatalogError extends Error {
  readonly kind: CatalogErrorKind;

  constructor(kind: CatalogErrorKind) {
    super(kind);
    this.name = "CatalogError";
    this.kind = kind;
  }
}

/**
 * A repository's web URL as host, project and branch. Any GitLab works (the API
 * is the same); a pasted page URL (`…/-/tree/main`) or a `.git` clone URL is
 * tolerated. Null for anything that is not https.
 */
export function parseGitUrl(raw: string, branch = DEFAULT_CATALOG_BRANCH): GitSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const project = url.pathname.replace(/^\/+|\/+$/g, "").replace(/\/-\/.*$/, "").replace(/\.git$/, "");
  if (!project.includes("/")) return null;
  return { host: url.host, project, branch: branch.trim() || DEFAULT_CATALOG_BRANCH };
}

/** The GitLab API v4 raw-file URL of `file` in a repository. */
export function rawFileUrl(source: GitSource, file: string): string {
  return `https://${source.host}/api/v4/projects/${encodeURIComponent(source.project)}`
    + `/repository/files/${encodeURIComponent(file)}/raw?ref=${encodeURIComponent(source.branch)}`;
}

type Fetch = (url: string) => Promise<Response>;

async function fetchText(source: GitSource, file: string, fetchFn: Fetch): Promise<string> {
  let res: Response;
  try {
    res = await fetchFn(rawFileUrl(source, file));
  } catch {
    throw new CatalogError("network");
  }
  if (res.status === 404) throw new CatalogError("not-found");
  if (!res.ok) throw new CatalogError("network");
  return res.text();
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const text = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** A `LocalizedValue`: a string, or an object of strings by language (the others dropped). */
function localized(v: unknown): LocalizedValue | undefined {
  if (typeof v === "string") return v;
  if (!isObj(v)) return undefined;
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** The keys of `fields` whose value `read` accepts, the others left out. */
function pick<T extends object>(raw: Record<string, unknown>, fields: { [K in keyof T]: (v: unknown) => T[K] | undefined }): T {
  const out: Partial<T> = {};
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const value = fields[key](raw[key as string]);
    if (value !== undefined) out[key] = value;
  }
  return out as T;
}

const STATUSES = new Set(["wip", "deprecated", "unreachable"]);

/**
 * A catalog entry in the shape the Catalog page renders, from what a catalog (or this browser's
 * copy of one) holds: an id, a type, an https repository (its branch and folder texts), each other
 * field a text, a localized text or a list of texts, or left out. Null for anything that is no
 * entry this code can list.
 */
export function normalizeCatalogEntry(e: unknown): CatalogEntry | null {
  if (!isObj(e) || typeof e.id !== "string" || !e.id || typeof e.type !== "string" || !isObj(e.git)) return null;
  const url = e.git.url;
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) return null;
  const git: CatalogEntry["git"] = { url, branch: text(e.git.branch) ?? "" };
  if (typeof e.git.subdir === "string") git.subdir = e.git.subdir;
  const entry: CatalogEntry = { id: e.id, type: e.type, git, name: localized(e.name) ?? "", description: localized(e.description) ?? "" };
  if (isObj(e.author)) entry.author = pick<NonNullable<CatalogEntry["author"]>>(e.author, { name: text, affiliation: localized, profession: localized, email: text, orcid: text });
  if (isObj(e.organization)) {
    entry.organization = pick<NonNullable<CatalogEntry["organization"]>>(e.organization, {
      name: localized, type: text, customType: localized, location: localized, country: localized, website: text, email: text, referenceId: text,
    });
  }
  if (Array.isArray(e.badges)) entry.badges = e.badges.filter((b): b is string => typeof b === "string");
  Object.assign(entry, pick<Pick<CatalogEntry, "license" | "minAppVersion" | "version" | "createdAt" | "updatedAt" | "lineageId">>(e, {
    license: text, minAppVersion: text, version: text, createdAt: text, updatedAt: text, lineageId: text,
  }));
  if (typeof e.status === "string" && STATUSES.has(e.status)) entry.status = e.status as CatalogEntry["status"];
  return entry;
}

/** The entries of `types` among a catalog's, normalized (`normalizeCatalogEntry`); the others dropped. */
export function catalogEntriesOf(raw: readonly unknown[], types: readonly string[]): CatalogEntry[] {
  return raw.map(normalizeCatalogEntry).filter((e): e is CatalogEntry => e !== null && types.includes(e.type));
}

/** The entry type of a protocol template in a catalog (`entity.json`'s `type`). */
export const TEMPLATE_ENTRY_TYPE = "protocol-template";

/**
 * Every entry of a catalog (`catalog.json` at the root of its repository): Linkr's community
 * catalog, or one the user names (an organisation's). Its entries are checked by the caller (`catalogEntriesOf`).
 */
export async function fetchCatalogEntries(source: GitSource, fetchFn: Fetch = (u) => fetch(u)): Promise<unknown[]> {
  let catalog: unknown;
  try {
    catalog = JSON.parse(await fetchText(source, "catalog.json", fetchFn));
  } catch (e) {
    throw e instanceof CatalogError ? e : new CatalogError("malformed");
  }
  if (!isObj(catalog) || typeof catalog.schemaVersion !== "number" || !Array.isArray(catalog.entries)) {
    throw new CatalogError("malformed");
  }
  if (catalog.schemaVersion > CATALOG_SCHEMA_VERSION) throw new CatalogError("unsupported-version");
  return catalog.entries;
}

/** Entries whose name, description, author, organization or badges hold every word of `query`. */
export function filterCatalog(entries: CatalogEntry[], query: string, text: (v: LocalizedValue | undefined) => string): CatalogEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return entries;
  return entries.filter((e) => {
    const haystack = [
      text(e.name), text(e.description), e.author?.name ?? "", text(e.organization?.name),
      ...(e.badges ?? []), e.id,
    ].join(" ").toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
