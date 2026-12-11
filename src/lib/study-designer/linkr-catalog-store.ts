import { isSchemaEntry, type CatalogEntry } from "./linkr-catalog";

/**
 * The Linkr catalog last loaded, kept in this browser so the Data models page shows
 * it on the next visit without contacting framagit.org. It is only written after a
 * fetch the user asked for (*Load catalog*, *Refresh*), and only read here.
 *
 * Kept in `localStorage` `linkr-sd-linkr-catalog` as `{ version: 1, fetchedAt, entries }`:
 * the schema entries as `fetchSchemaCatalog` returned them, and when.
 */

export const LINKR_CATALOG_KEY = "linkr-sd-linkr-catalog";
export const LINKR_CATALOG_STORE_VERSION = 1;

export interface StoredCatalog {
  /** ISO date and time of the fetch. */
  fetchedAt: string;
  entries: CatalogEntry[];
}

export function serializeStoredCatalog(catalog: StoredCatalog): string {
  return JSON.stringify({ version: LINKR_CATALOG_STORE_VERSION, fetchedAt: catalog.fetchedAt, entries: catalog.entries });
}

/**
 * The stored catalog, or null when there is none or it cannot be read (not JSON, a
 * newer or unknown version, no valid date, no entry list): the page then offers to
 * load it again. Entries that are not schemas this code can install are dropped, as
 * on a fetch.
 */
export function parseStoredCatalog(raw: string | null): StoredCatalog | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const { version, fetchedAt, entries } = parsed as Record<string, unknown>;
  if (version !== LINKR_CATALOG_STORE_VERSION) return null;
  if (typeof fetchedAt !== "string" || Number.isNaN(Date.parse(fetchedAt))) return null;
  if (!Array.isArray(entries)) return null;
  return { fetchedAt, entries: entries.filter(isSchemaEntry) };
}

/** The stored catalog; null when there is none, it is unreadable, or storage is off. */
export function loadStoredCatalog(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): StoredCatalog | null {
  try {
    return parseStoredCatalog(storage?.getItem(LINKR_CATALOG_KEY) ?? null);
  } catch {
    return null;
  }
}

/**
 * Keeps a fetched catalog. False when the browser refuses (private browsing, quota):
 * the catalog is then only shown until the page is left, which is not an error.
 */
export function storeCatalog(catalog: StoredCatalog, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): boolean {
  try {
    if (!storage) return false;
    storage.setItem(LINKR_CATALOG_KEY, serializeStoredCatalog(catalog));
    return true;
  } catch {
    return false;
  }
}

/** When the catalog was fetched, as the page shows it: "11 décembre 2026 à 14:32", "11 December 2026 at 14:32". */
export function formatCatalogDate(iso: string, locale: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeStyle: "short", timeZone });
}
