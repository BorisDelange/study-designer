import { AUTHOR_LIBRARY_CHANGED_EVENT, AUTHOR_LIBRARY_KEY } from "./author-library";
import { ORGANIZATION_LIBRARY_KEY } from "./organization-library";
import { INSTANCE_ORGANIZATION_KEY } from "./instance-organization";
import { INSTANCE_INFO_KEY } from "./instance-info";
import { DATA_MODEL_LIBRARY_CHANGED_EVENT, DATA_MODEL_LIBRARY_KEY } from "./data-model-library";
import { COST_REFERENCES_CHANGED_EVENT, COST_REFERENCES_KEY } from "./cost-references";
import { CATALOG_CACHE_PREFIX } from "./catalog-sources";
import { STORAGE_KEY as PROTOCOLS_KEY } from "./persistence";
import { ATTACHMENTS_DB_NAME } from "./attachment-store";
import { TEMPLATES_DB_NAME } from "./template-store";
import { PROTOCOL_TEMPLATES_KEY, WORD_MIGRATION_KEY } from "./protocol-template-library";
import { VOCAB_DB_NAME } from "./vocabularies/vocab-db";
import { PROFILE_STORAGE_KEY } from "../user-profile";

/**
 * Resetting what this browser holds, from the Settings page, one kind at a time. Each kind
 * is cleared where it lives: `localStorage` keys, or a whole IndexedDB database.
 */
export const RESET_SCOPES = ["protocols", "authors", "templates", "dataModels", "costReferences", "vocabularies", "profile", "preferences"] as const;
export type ResetScope = (typeof RESET_SCOPES)[number];

/** The `localStorage` keys a kind owns. Preferences are every other key of the app (and the theme). */
const KEYS: Partial<Record<ResetScope, string[]>> = {
  protocols: [PROTOCOLS_KEY],
  // The people and their organisations.
  // The people and organisations, and the Study Designer's own organisation (Settings).
  authors: [AUTHOR_LIBRARY_KEY, ORGANIZATION_LIBRARY_KEY, INSTANCE_ORGANIZATION_KEY],
  // What this Study Designer is (its Summary page): its name, README and licence.
  profile: [PROFILE_STORAGE_KEY, INSTANCE_INFO_KEY],
  // The protocol templates; their Word files are in the templates database.
  templates: [PROTOCOL_TEMPLATES_KEY, WORD_MIGRATION_KEY],
  dataModels: [DATA_MODEL_LIBRARY_KEY],
  costReferences: [COST_REFERENCES_KEY],
};

const DATABASES: Partial<Record<ResetScope, string[]>> = {
  // The protocols' attached files go with them.
  protocols: [ATTACHMENTS_DB_NAME],
  templates: [TEMPLATES_DB_NAME],
  vocabularies: [VOCAB_DB_NAME],
};

/** Kept by every reset: the catalogs' last loads are public data, loaded again only on demand. */
const isKept = (key: string) => key.startsWith(CATALOG_CACHE_PREFIX);

/** Whether a stored key is one of the app's preferences (columns shown, sidebar, report options, catalogs added, theme…). */
function isPreference(key: string): boolean {
  if (isKept(key) || Object.values(KEYS).some((keys) => keys.includes(key))) return false;
  return key === "theme" || key.startsWith("linkr-sd-");
}

/** The `localStorage` keys to remove for these kinds, among the keys stored. */
export function keysToReset(scopes: readonly ResetScope[], storedKeys: readonly string[]): string[] {
  const out = new Set<string>();
  for (const scope of scopes) {
    if (scope === "preferences") storedKeys.filter(isPreference).forEach((k) => out.add(k));
    else KEYS[scope]?.forEach((k) => out.add(k));
  }
  return [...out];
}

/** The IndexedDB databases to delete for these kinds. */
export function databasesToReset(scopes: readonly ResetScope[]): string[] {
  return scopes.flatMap((s) => DATABASES[s] ?? []);
}

/** Thrown when another tab keeps a database open: it is deleted once that tab closes. */
export class ResetBlockedError extends Error {
  constructor() {
    super("A database is open in another tab");
  }
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new ResetBlockedError());
  });
}

/** Clears these kinds from this browser. Pages open on them follow (their stores listen). */
export async function resetData(scopes: readonly ResetScope[]): Promise<void> {
  const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null);
  for (const key of keysToReset(scopes, stored)) localStorage.removeItem(key);
  if (scopes.includes("authors")) window.dispatchEvent(new Event(AUTHOR_LIBRARY_CHANGED_EVENT));
  if (scopes.includes("dataModels")) window.dispatchEvent(new Event(DATA_MODEL_LIBRARY_CHANGED_EVENT));
  if (scopes.includes("costReferences")) window.dispatchEvent(new Event(COST_REFERENCES_CHANGED_EVENT));
  for (const name of databasesToReset(scopes)) await deleteDatabase(name);
}
