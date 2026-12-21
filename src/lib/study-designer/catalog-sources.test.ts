import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogEntry } from "./linkr-catalog";
import {
  addCatalogSource,
  CATALOG_CACHE_PREFIX,
  CATALOG_SOURCES_KEY,
  checkCatalogSource,
  COMMUNITY_CATALOG,
  COMMUNITY_CATALOG_ID,
  DEFAULT_CATALOG_SETTINGS,
  formatCatalogDate,
  loadCachedCatalog,
  catalogSettingsStore,
  parseCachedCatalog,
  parseCatalogSettings,
  removeCatalogSource,
  repositoryKey,
  restoreCommunityCatalog,
  serializeCatalogSettings,
  storeCachedCatalog,
  updateCatalogSource,
  type CatalogSource,
} from "./catalog-sources";

const SCHEMA: CatalogEntry = {
  id: "omop-cdm-5-4",
  type: "schema-preset",
  git: { url: "https://framagit.org/interhop/linkr/linkr-public-content/database-schemas/omop-cdm-5.4", branch: "main" },
  name: { en: "OMOP CDM 5.4", fr: "OMOP CDM 5.4" },
  description: { en: "OMOP Common Data Model 5.4" },
  lineageId: "lin-omop",
  version: "1.0.0",
};
const TEMPLATE: CatalogEntry = { ...SCHEMA, id: "research-study", type: "protocol-template", lineageId: "lin-tpl" };
const FETCHED_AT = "2026-12-11T13:32:00.000Z";
const ORG: CatalogSource = { id: "org", name: "CHU", url: "https://gitlab.example.org/research/catalog", branch: "main" };

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}
const refusing = {
  getItem: (): string | null => { throw new Error("SecurityError"); },
  setItem: (): void => { throw new Error("QuotaExceededError"); },
};

describe("catalog sources", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("start with Linkr's community catalog, and round-trip under their linkr-sd- key", async () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", new EventTarget());
    expect(await catalogSettingsStore.read()).toEqual(DEFAULT_CATALOG_SETTINGS);
    const next = addCatalogSource(DEFAULT_CATALOG_SETTINGS, { name: " CHU ", url: ORG.url, branch: "" }, "org");
    expect(next).toEqual({ sources: [COMMUNITY_CATALOG, ORG], activeId: "org" });
    await catalogSettingsStore.write(next);
    expect(JSON.parse(storage.data.get(CATALOG_SOURCES_KEY)!).version).toBe(1);
    expect(await catalogSettingsStore.read()).toEqual(next);
  });

  it("ignores what cannot be read, keeps a list the user emptied, and drops sources that are not https GitLab repositories", async () => {
    expect(parseCatalogSettings("{not json")).toEqual(DEFAULT_CATALOG_SETTINGS);
    expect(parseCatalogSettings(JSON.stringify({ version: 2, sources: [], activeId: "" }))).toEqual(DEFAULT_CATALOG_SETTINGS);
    expect(parseCatalogSettings(serializeCatalogSettings({ sources: [], activeId: "" }))).toEqual({ sources: [], activeId: "" });
    const raw = JSON.stringify({ version: 1, sources: [ORG, { ...ORG, id: "bad", url: "http://x.org/a/b" }, null], activeId: "gone" });
    expect(parseCatalogSettings(raw)).toEqual({ sources: [ORG], activeId: "org" });
    vi.stubGlobal("localStorage", refusing);
    vi.stubGlobal("window", new EventTarget());
    expect(await catalogSettingsStore.read()).toEqual(DEFAULT_CATALOG_SETTINGS);
    await expect(catalogSettingsStore.write(DEFAULT_CATALOG_SETTINGS)).rejects.toThrow("QuotaExceededError");
  });

  it("checks a catalog before it is added or edited: a name, a repository address, not one already listed", () => {
    const sources = [COMMUNITY_CATALOG, ORG];
    expect(checkCatalogSource({ name: "", url: "https://gitlab.com/a/b", branch: "main" }, sources)).toBe("name");
    expect(checkCatalogSource({ name: "X", url: "gitlab.com/a/b", branch: "main" }, sources)).toBe("url");
    expect(checkCatalogSource({ name: "X", url: "https://GITLAB.example.org/research/catalog.git/", branch: "dev" }, sources)).toBe("duplicate");
    expect(checkCatalogSource({ name: "X", url: "https://gitlab.com/a/b/-/tree/main", branch: "main" }, sources)).toBeNull();
    // Its own address is not a duplicate; the community catalog keeps its name from the app's labels.
    expect(checkCatalogSource({ name: "CHU 2", url: ORG.url, branch: "main" }, sources, "org")).toBeNull();
    expect(checkCatalogSource({ name: "", url: COMMUNITY_CATALOG.url, branch: "dev" }, sources, COMMUNITY_CATALOG_ID)).toBeNull();
    expect(repositoryKey("https://Framagit.org/a/B.git")).toBe("framagit.org/a/b");
  });

  it("edits, removes and restores", () => {
    let s = addCatalogSource(DEFAULT_CATALOG_SETTINGS, ORG, "org");
    s = updateCatalogSource(s, "org", { name: "CHU Rennes", url: ORG.url, branch: "dev" });
    expect(s.sources[1]).toEqual({ ...ORG, name: "CHU Rennes", branch: "dev" });
    s = removeCatalogSource(s, "org");
    expect(s).toEqual(DEFAULT_CATALOG_SETTINGS);
    s = removeCatalogSource(s, COMMUNITY_CATALOG_ID);
    expect(s).toEqual({ sources: [], activeId: "" });
    expect(restoreCommunityCatalog(s)).toEqual(DEFAULT_CATALOG_SETTINGS);
    expect(restoreCommunityCatalog(DEFAULT_CATALOG_SETTINGS)).toBe(DEFAULT_CATALOG_SETTINGS);
  });
});

describe("a catalog's last load", () => {
  it("round-trips its entries and date, one key per catalog", () => {
    const storage = memoryStorage();
    expect(storeCachedCatalog(ORG, { fetchedAt: FETCHED_AT, entries: [SCHEMA, TEMPLATE] }, storage)).toBe(true);
    expect([...storage.data.keys()]).toEqual([`${CATALOG_CACHE_PREFIX}org`]);
    expect(loadCachedCatalog(ORG, storage)).toEqual({ fetchedAt: FETCHED_AT, entries: [SCHEMA, TEMPLATE] });
    expect(loadCachedCatalog(COMMUNITY_CATALOG, storage)).toBeNull();
  });

  it("is forgotten once the catalog points elsewhere", () => {
    const storage = memoryStorage();
    storeCachedCatalog(ORG, { fetchedAt: FETCHED_AT, entries: [SCHEMA] }, storage);
    expect(loadCachedCatalog({ ...ORG, branch: "dev" }, storage)).toBeNull();
    expect(loadCachedCatalog({ ...ORG, url: "https://gitlab.example.org/research/other" }, storage)).toBeNull();
  });

  it("ignores what cannot be read, and drops the entries Study Designer cannot install", () => {
    const cached = (o: object) => JSON.stringify({ version: 1, url: ORG.url, branch: ORG.branch, fetchedAt: FETCHED_AT, entries: [], ...o });
    expect(parseCachedCatalog(null, ORG)).toBeNull();
    expect(parseCachedCatalog("{not json", ORG)).toBeNull();
    expect(parseCachedCatalog(cached({ version: 2 }), ORG)).toBeNull();
    expect(parseCachedCatalog(cached({ fetchedAt: "yesterday" }), ORG)).toBeNull();
    expect(parseCachedCatalog(cached({ entries: {} }), ORG)).toBeNull();
    expect(parseCachedCatalog(cached({}), ORG)).toEqual({ fetchedAt: FETCHED_AT, entries: [] });
    const raw = cached({ entries: [SCHEMA, TEMPLATE, { ...SCHEMA, id: "p", type: "project" }, { ...SCHEMA, id: "h", git: { url: "http://example.org/x/y", branch: "main" } }, null] });
    expect(parseCachedCatalog(raw, ORG)?.entries.map((e) => e.id)).toEqual(["omop-cdm-5-4", "research-study"]);
    // A malformed field of a kept entry is dropped, not shown.
    const odd = cached({ entries: [{ ...SCHEMA, author: { name: 3 }, badges: [1, "omop"], version: {} }] });
    expect(parseCachedCatalog(odd, ORG)?.entries[0]).toMatchObject({ author: {}, badges: ["omop"] });
    expect(parseCachedCatalog(odd, ORG)?.entries[0]).not.toHaveProperty("version");
    expect(loadCachedCatalog(ORG, refusing)).toBeNull();
    expect(storeCachedCatalog(ORG, { fetchedAt: FETCHED_AT, entries: [] }, refusing)).toBe(false);
  });
});

describe("formatCatalogDate", () => {
  it("gives the date and the time, in the page's language", () => {
    expect(formatCatalogDate(FETCHED_AT, "fr", "UTC")).toBe("11 décembre 2026 à 13:32");
    expect(formatCatalogDate(FETCHED_AT, "en", "UTC")).toBe("11 December 2026 at 13:32");
    expect(formatCatalogDate("nope", "fr")).toBe("");
  });
});
