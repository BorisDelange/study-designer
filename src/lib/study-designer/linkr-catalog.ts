/**
 * Linkr's community catalog, read from the browser.
 *
 * The catalog is a git repository on framagit.org (`linkr-catalog`) whose
 * `catalog.json` lists shared entities (projects, schemas, rule sets…), each with
 * the git repository it lives in. Study Designer lists its schemas only, and
 * installs one by reading its files (`entity.json`, `mapping.json`,
 * `schema.ddl`) from that repository.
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
  author?: { name?: string; affiliation?: LocalizedValue };
  organization?: { name?: LocalizedValue };
  badges?: string[];
  license?: string;
  minAppVersion?: string;
  status?: "wip" | "deprecated" | "unreachable";
  version?: string;
  updatedAt?: string;
  lineageId?: string;
}

export type CatalogErrorKind = "network" | "not-found" | "malformed" | "unsupported-version" | "unsupported-host";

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

/**
 * The catalog's schema entries. The file is outside data: an entry without an
 * id, of another type, or whose repository is not https is dropped.
 */
export async function fetchSchemaCatalog(fetchFn: Fetch = (u) => fetch(u)): Promise<CatalogEntry[]> {
  return (await fetchCatalogEntries(parseGitUrl(DEFAULT_CATALOG_URL, DEFAULT_CATALOG_BRANCH)!, fetchFn)).filter(isSchemaEntry);
}

/** An entry of `type` this code can list and install: an id, that type, an https repository. */
export function isEntryOfType(e: unknown, type: string): e is CatalogEntry {
  return isObj(e) && typeof e.id === "string" && e.type === type && isObj(e.git) && typeof e.git.url === "string" && /^https:\/\//i.test(e.git.url) && (e.badges === undefined || Array.isArray(e.badges));
}

/** The entry type of a protocol template in a catalog (`entity.json`'s `type`). */
export const TEMPLATE_ENTRY_TYPE = "protocol-template";

/**
 * Every entry of a catalog (`catalog.json` at the root of its repository): Linkr's community
 * catalog, or one the user names (an organisation's). Checked as `fetchSchemaCatalog` checks it.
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

/** The bytes of a binary file of a repository (a Word export). */
async function fetchBytes(source: GitSource, file: string, fetchFn: Fetch): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetchFn(rawFileUrl(source, file));
  } catch {
    throw new CatalogError("network");
  }
  if (res.status === 404) throw new CatalogError("not-found");
  if (!res.ok) throw new CatalogError("network");
  return res.arrayBuffer();
}

/**
 * A protocol template's files from its repository, as the Templates page exports them:
 * `template.json` (required), `entity.json`, `README.md`, and the Word files its exports name
 * (`exports/<id>.docx`; one the repository lacks is left out, and reported by the reader).
 */
export async function fetchTemplateFiles(entry: CatalogEntry, fetchFn: Fetch = (u) => fetch(u)): Promise<Record<string, string | ArrayBuffer>> {
  const source = parseGitUrl(entry.git.url, entry.git.branch);
  if (!source) throw new CatalogError("unsupported-host");
  const prefix = entry.git.subdir ? `${entry.git.subdir.replace(/^\/+|\/+$/g, "")}/` : "";
  const optional = <T,>(p: Promise<T>) =>
    p.catch((e) => {
      if (e instanceof CatalogError && e.kind === "not-found") return undefined;
      throw e;
    });
  const structure = await fetchText(source, `${prefix}template.json`, fetchFn);
  const out: Record<string, string | ArrayBuffer> = { "template.json": structure };
  const [entity, readme] = await Promise.all([optional(fetchText(source, `${prefix}entity.json`, fetchFn)), optional(fetchText(source, `${prefix}README.md`, fetchFn))]);
  if (entity !== undefined) out["entity.json"] = entity;
  if (readme !== undefined) out["README.md"] = readme;
  let ids: string[] = [];
  try {
    const parsed = JSON.parse(structure) as { template?: { exports?: unknown }; versions?: { template?: { exports?: unknown } }[] };
    const all = [parsed.template, ...(parsed.versions ?? []).map((v) => v.template)];
    ids = [...new Set(all.flatMap((tpl) => (Array.isArray(tpl?.exports) ? tpl.exports : [])).filter((e): e is { id: string; format: string; builtin?: string } => isObj(e) && typeof e.id === "string" && e.format === "docx" && !e.builtin).map((e) => e.id))];
  } catch {
    throw new CatalogError("malformed");
  }
  for (const id of ids) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) continue;
    const bytes = await optional(fetchBytes(source, `${prefix}exports/${id}.docx`, fetchFn));
    if (bytes) out[`exports/${id}.docx`] = bytes;
  }
  return out;
}

/** A schema entry this code can list and install: an id, the schema type, an https repository. */
export function isSchemaEntry(e: unknown): e is CatalogEntry {
  return isEntryOfType(e, "schema-preset");
}

/**
 * A schema's files from its repository: `entity.json` and `mapping.json`
 * (required), `schema.ddl` (when it has one).
 */
export async function fetchSchemaFiles(entry: CatalogEntry, fetchFn: Fetch = (u) => fetch(u)): Promise<Record<string, string>> {
  const source = parseGitUrl(entry.git.url, entry.git.branch);
  if (!source) throw new CatalogError("unsupported-host");
  const prefix = entry.git.subdir ? `${entry.git.subdir.replace(/^\/+|\/+$/g, "")}/` : "";
  const read = (file: string) => fetchText(source, `${prefix}${file}`, fetchFn);
  const [manifest, mapping, ddl] = await Promise.all([
    read("entity.json"),
    read("mapping.json"),
    read("schema.ddl").catch((e) => {
      if (e instanceof CatalogError && e.kind === "not-found") return undefined;
      throw e;
    }),
  ]);
  return { "entity.json": manifest, "mapping.json": mapping, ...(ddl !== undefined ? { "schema.ddl": ddl } : {}) };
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
