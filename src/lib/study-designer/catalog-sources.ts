import { catalogEntriesOf, DEFAULT_CATALOG_BRANCH, DEFAULT_CATALOG_URL, parseGitUrl, TEMPLATE_ENTRY_TYPE, type CatalogEntry } from "./linkr-catalog";

/**
 * The catalogs this browser reads, as Linkr's catalog settings: Linkr's community catalog by
 * default, and any GitLab repository holding a `catalog.json` the user adds (an organisation's).
 * Public repositories only, client-only: a private one needs a token, which waits for server
 * mode. Kept in `localStorage` `linkr-sd-catalogs` as `{ version: 1, sources, activeId }`.
 *
 * Each catalog's last load is kept beside (`linkr-sd-catalog-cache:<id>`, with the address it
 * came from), so the page shows it on the next visit without contacting the forge; only a
 * load the user asks for writes it.
 */

export const CATALOG_SOURCES_KEY = "linkr-sd-catalogs";
export const CATALOG_CACHE_PREFIX = "linkr-sd-catalog-cache:";
const SOURCES_VERSION = 1;
const CACHE_VERSION = 1;

export interface CatalogSource {
  id: string;
  /** Empty for the community catalog, named in the user's language. */
  name: string;
  url: string;
  branch: string;
}

export interface CatalogSettings {
  sources: CatalogSource[];
  activeId: string;
}

export const COMMUNITY_CATALOG_ID = "community";
export const COMMUNITY_CATALOG: CatalogSource = { id: COMMUNITY_CATALOG_ID, name: "", url: DEFAULT_CATALOG_URL, branch: DEFAULT_CATALOG_BRANCH };
export const DEFAULT_CATALOG_SETTINGS: CatalogSettings = { sources: [COMMUNITY_CATALOG], activeId: COMMUNITY_CATALOG_ID };

/** The entry types Study Designer installs: protocol templates, data models (Linkr's schema presets), cost references. */
export const INSTALLABLE_TYPES = [TEMPLATE_ENTRY_TYPE, "schema-preset", "cost-reference"] as const;
export type InstallableType = (typeof INSTALLABLE_TYPES)[number];

/** The entries Study Designer installs among a catalog's, each in the shape the Catalog page renders. */
export function installableEntries(raw: readonly unknown[]): CatalogEntry[] {
  return catalogEntriesOf(raw, INSTALLABLE_TYPES);
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function isSource(v: unknown): v is CatalogSource {
  return isObj(v) && typeof v.id === "string" && !!v.id && typeof v.name === "string" && typeof v.url === "string" && typeof v.branch === "string" && parseGitUrl(v.url, v.branch) !== null;
}

/** The stored settings; the default when there are none or they cannot be read. A list emptied by the user stays empty. */
export function parseCatalogSettings(raw: string | null): CatalogSettings {
  if (!raw) return DEFAULT_CATALOG_SETTINGS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_CATALOG_SETTINGS;
  }
  if (!isObj(parsed) || parsed.version !== SOURCES_VERSION || !Array.isArray(parsed.sources)) return DEFAULT_CATALOG_SETTINGS;
  const sources = parsed.sources.filter(isSource);
  const activeId = typeof parsed.activeId === "string" && sources.some((s) => s.id === parsed.activeId) ? parsed.activeId : (sources[0]?.id ?? "");
  return { sources, activeId };
}

export function serializeCatalogSettings(settings: CatalogSettings): string {
  return JSON.stringify({ version: SOURCES_VERSION, sources: settings.sources, activeId: settings.activeId });
}

export function loadCatalogSettings(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): CatalogSettings {
  try {
    return parseCatalogSettings(storage?.getItem(CATALOG_SOURCES_KEY) ?? null);
  } catch {
    return DEFAULT_CATALOG_SETTINGS;
  }
}

/** False when the browser refuses: the change then lasts until the page is left. */
export function saveCatalogSettings(settings: CatalogSettings, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CATALOG_SOURCES_KEY, serializeCatalogSettings(settings));
    return true;
  } catch {
    return false;
  }
}

/** A repository's address as compared: host and path, lower case, no `.git` nor trailing slash. */
export function repositoryKey(url: string): string {
  const source = parseGitUrl(url);
  return source ? `${source.host}/${source.project}`.toLowerCase() : url.trim().toLowerCase();
}

export type CatalogSourceProblem = "name" | "url" | "duplicate";

/** What is wrong with a catalog being added or edited (`editingId`), or null. */
export function checkCatalogSource(draft: { name: string; url: string; branch: string }, sources: CatalogSource[], editingId?: string): CatalogSourceProblem | null {
  if (editingId !== COMMUNITY_CATALOG_ID && !draft.name.trim()) return "name";
  if (!parseGitUrl(draft.url, draft.branch)) return "url";
  const key = repositoryKey(draft.url);
  if (sources.some((s) => s.id !== editingId && repositoryKey(s.url) === key)) return "duplicate";
  return null;
}

/** Adds a catalog, which becomes the one shown. */
export function addCatalogSource(settings: CatalogSettings, draft: { name: string; url: string; branch: string }, id: string): CatalogSettings {
  const source: CatalogSource = { id, name: draft.name.trim(), url: draft.url.trim(), branch: draft.branch.trim() || DEFAULT_CATALOG_BRANCH };
  return { sources: [...settings.sources, source], activeId: id };
}

export function updateCatalogSource(settings: CatalogSettings, id: string, draft: { name: string; url: string; branch: string }): CatalogSettings {
  return {
    ...settings,
    sources: settings.sources.map((s) => (s.id === id ? { ...s, name: id === COMMUNITY_CATALOG_ID ? "" : draft.name.trim(), url: draft.url.trim(), branch: draft.branch.trim() || DEFAULT_CATALOG_BRANCH } : s)),
  };
}

export function removeCatalogSource(settings: CatalogSettings, id: string): CatalogSettings {
  const sources = settings.sources.filter((s) => s.id !== id);
  return { sources, activeId: settings.activeId === id ? (sources[0]?.id ?? "") : settings.activeId };
}

/** Puts the community catalog back, first, when it was removed. */
export function restoreCommunityCatalog(settings: CatalogSettings): CatalogSettings {
  if (settings.sources.some((s) => s.id === COMMUNITY_CATALOG_ID)) return settings;
  return { sources: [COMMUNITY_CATALOG, ...settings.sources], activeId: settings.activeId || COMMUNITY_CATALOG_ID };
}

// ── The last load of each catalog ──

export interface CachedCatalog {
  /** ISO date and time of the fetch. */
  fetchedAt: string;
  entries: CatalogEntry[];
}

/**
 * The catalog's last load, or null: none, unreadable, or loaded from another address (the
 * catalog was edited since). Entries Study Designer cannot install are dropped, and the others
 * normalized, as on a fetch: a copy written by an older version, or edited, renders as well.
 */
export function parseCachedCatalog(raw: string | null, source: CatalogSource): CachedCatalog | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(parsed) || parsed.version !== CACHE_VERSION) return null;
  if (parsed.url !== source.url || parsed.branch !== source.branch) return null;
  if (typeof parsed.fetchedAt !== "string" || Number.isNaN(Date.parse(parsed.fetchedAt)) || !Array.isArray(parsed.entries)) return null;
  return { fetchedAt: parsed.fetchedAt, entries: installableEntries(parsed.entries) };
}

export function loadCachedCatalog(source: CatalogSource, storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): CachedCatalog | null {
  try {
    return parseCachedCatalog(storage?.getItem(CATALOG_CACHE_PREFIX + source.id) ?? null, source);
  } catch {
    return null;
  }
}

/** Keeps a catalog's load. False when the browser refuses: it is then shown until the page is left. */
export function storeCachedCatalog(source: CatalogSource, catalog: CachedCatalog, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CATALOG_CACHE_PREFIX + source.id, JSON.stringify({ version: CACHE_VERSION, url: source.url, branch: source.branch, fetchedAt: catalog.fetchedAt, entries: catalog.entries }));
    return true;
  } catch {
    return false;
  }
}

export function forgetCachedCatalog(id: string, storage: Pick<Storage, "removeItem"> | undefined = globalThis.localStorage): void {
  try {
    storage?.removeItem(CATALOG_CACHE_PREFIX + id);
  } catch {
    // Nothing kept, nothing to forget.
  }
}

/** When a catalog was fetched, as the page shows it: "11 décembre 2026 à 14:32", "11 December 2026 at 14:32". */
export function formatCatalogDate(iso: string, locale: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeStyle: "short", timeZone });
}
