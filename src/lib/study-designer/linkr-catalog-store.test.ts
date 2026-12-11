import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "./linkr-catalog";
import {
  LINKR_CATALOG_KEY,
  formatCatalogDate,
  loadStoredCatalog,
  parseStoredCatalog,
  serializeStoredCatalog,
  storeCatalog,
} from "./linkr-catalog-store";

const ENTRY: CatalogEntry = {
  id: "omop-cdm-5-4",
  type: "schema-preset",
  git: { url: "https://framagit.org/interhop/linkr/linkr-public-content/database-schemas/omop-cdm-5.4", branch: "main" },
  name: { en: "OMOP CDM 5.4", fr: "OMOP CDM 5.4" },
  description: { en: "OMOP Common Data Model 5.4" },
  lineageId: "lin-omop",
  version: "1.0.0",
};
const FETCHED_AT = "2026-12-11T13:32:00.000Z";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("stored Linkr catalog", () => {
  it("round-trips the entries and the date of the fetch, under its linkr-sd- key", () => {
    const storage = memoryStorage();
    expect(storeCatalog({ fetchedAt: FETCHED_AT, entries: [ENTRY] }, storage)).toBe(true);
    expect(LINKR_CATALOG_KEY).toBe("linkr-sd-linkr-catalog");
    expect(JSON.parse(storage.data.get(LINKR_CATALOG_KEY)!).version).toBe(1);
    expect(loadStoredCatalog(storage)).toEqual({ fetchedAt: FETCHED_AT, entries: [ENTRY] });
  });

  it("keeps an empty catalog: it was loaded, it holds nothing", () => {
    expect(parseStoredCatalog(serializeStoredCatalog({ fetchedAt: FETCHED_AT, entries: [] }))).toEqual({ fetchedAt: FETCHED_AT, entries: [] });
  });

  it("ignores what cannot be read, so the page offers to load it", () => {
    expect(parseStoredCatalog(null)).toBeNull();
    expect(parseStoredCatalog("")).toBeNull();
    expect(parseStoredCatalog("{not json")).toBeNull();
    expect(parseStoredCatalog("[]")).toBeNull();
    expect(parseStoredCatalog("null")).toBeNull();
    expect(parseStoredCatalog(JSON.stringify({ fetchedAt: FETCHED_AT, entries: [] }))).toBeNull();
    expect(parseStoredCatalog(JSON.stringify({ version: 2, fetchedAt: FETCHED_AT, entries: [] }))).toBeNull();
    expect(parseStoredCatalog(JSON.stringify({ version: 1, fetchedAt: "yesterday", entries: [] }))).toBeNull();
    expect(parseStoredCatalog(JSON.stringify({ version: 1, entries: [] }))).toBeNull();
    expect(parseStoredCatalog(JSON.stringify({ version: 1, fetchedAt: FETCHED_AT, entries: {} }))).toBeNull();
  });

  it("drops entries that are not installable schemas, as a fetch does", () => {
    const raw = JSON.stringify({
      version: 1,
      fetchedAt: FETCHED_AT,
      entries: [ENTRY, { ...ENTRY, id: "p", type: "project" }, { ...ENTRY, id: "h", git: { url: "http://example.org/x/y", branch: "main" } }, null, "x"],
    });
    expect(parseStoredCatalog(raw)?.entries.map((e) => e.id)).toEqual(["omop-cdm-5-4"]);
  });

  it("reads nothing and stores nothing when the browser refuses", () => {
    const refusing = {
      getItem: (): string | null => { throw new Error("SecurityError"); },
      setItem: (): void => { throw new Error("QuotaExceededError"); },
    };
    expect(loadStoredCatalog(refusing)).toBeNull();
    expect(storeCatalog({ fetchedAt: FETCHED_AT, entries: [ENTRY] }, refusing)).toBe(false);
  });
});

describe("formatCatalogDate", () => {
  it("gives the date and the time, in the page's language", () => {
    expect(formatCatalogDate(FETCHED_AT, "fr", "UTC")).toBe("11 décembre 2026 à 13:32");
    expect(formatCatalogDate(FETCHED_AT, "en", "UTC")).toBe("11 December 2026 at 13:32");
    expect(formatCatalogDate(FETCHED_AT, "fr", "Europe/Paris")).toBe("11 décembre 2026 à 14:32");
  });

  it("is empty for a date that is not one", () => {
    expect(formatCatalogDate("soon", "fr")).toBe("");
  });
});
