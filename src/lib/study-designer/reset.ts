import { AUTHOR_LIBRARY_CHANGED_EVENT, AUTHOR_LIBRARY_KEY } from "./author-library";
import { ORGANIZATION_LIBRARY_KEY } from "./organization-library";
import { INSTANCE_ORGANIZATION_KEY } from "./instance-organization";
import { INSTANCE_INFO_KEY } from "./instance-info";
import { DATA_MODEL_LIBRARY_CHANGED_EVENT, DATA_MODEL_LIBRARY_KEY } from "./data-model-library";
import { COST_REFERENCES_CHANGED_EVENT, COST_REFERENCES_KEY, costLibraryStore } from "./cost-references";
import { CATALOG_CACHE_PREFIX } from "./catalog-sources";
import { CORRUPT_KEY_PREFIX, STORAGE_KEY as PROTOCOLS_KEY } from "./persistence";
import { protocolStore } from "./storage/protocol-store";
import { attachmentFileStore } from "./attachment-store";
import { TEMPLATES_DB_NAME } from "./template-store";
import { PROTOCOL_TEMPLATES_KEY, templateLibraryStore, WORD_MIGRATION_KEY } from "./protocol-template-library";
import { VOCAB_DB_NAME } from "./vocabularies/vocab-db";
import { PROFILE_STORAGE_KEY } from "../user-profile";

/**
 * Resetting what this browser holds, from the Settings page, one kind at a time: client-only
 * (in server mode a reset is the admin's, dual-mode-plan.md §3.3). Each kind is cleared where it
 * lives: `localStorage` keys, a whole IndexedDB database, or the files of
 * the attachments' database it alone holds (protocols, templates and cost tables share it).
 */
export const RESET_SCOPES = ["protocols", "authors", "templates", "dataModels", "costReferences", "vocabularies", "profile", "instance", "preferences"] as const;
export type ResetScope = (typeof RESET_SCOPES)[number];

/** The `localStorage` keys a kind owns. Preferences are every other key of the app (and the theme). */
const KEYS: Partial<Record<ResetScope, string[]>> = {
  protocols: [PROTOCOLS_KEY],
  // The people and organisations of the directory.
  authors: [AUTHOR_LIBRARY_KEY, ORGANIZATION_LIBRARY_KEY],
  profile: [PROFILE_STORAGE_KEY],
  // What this Study Designer is: its Summary page (name, description, README, licence) and its organisation (Settings).
  instance: [INSTANCE_INFO_KEY, INSTANCE_ORGANIZATION_KEY],
  // The protocol templates; their Word files are in the templates database.
  templates: [PROTOCOL_TEMPLATES_KEY, WORD_MIGRATION_KEY],
  dataModels: [DATA_MODEL_LIBRARY_KEY],
  costReferences: [COST_REFERENCES_KEY],
};

const DATABASES: Partial<Record<ResetScope, string[]>> = {
  templates: [TEMPLATES_DB_NAME],
  vocabularies: [VOCAB_DB_NAME],
};

/** The kinds whose READMEs or attachments keep files in the attachments' database (`attachment-store.ts`). */
type AttachmentHolder = "protocols" | "templates" | "costReferences";
const ATTACHMENT_HOLDERS: readonly AttachmentHolder[] = ["protocols", "templates", "costReferences"];

/**
 * The attachment files to delete when these kinds are reset: the ones they hold that no kind
 * kept holds (a copy shares its source's files, a template and a protocol may share none, but
 * nothing kept loses a file).
 */
export function attachmentsToReset(scopes: readonly ResetScope[], held: Partial<Record<AttachmentHolder, Iterable<string>>>): string[] {
  const kept = new Set(ATTACHMENT_HOLDERS.filter((k) => !scopes.includes(k)).flatMap((k) => [...(held[k] ?? [])]));
  const gone = new Set(ATTACHMENT_HOLDERS.filter((k) => scopes.includes(k)).flatMap((k) => [...(held[k] ?? [])]));
  return [...gone].filter((id) => !kept.has(id));
}

/** The ids of the attachments these lists hold, read from storage as it is (no list, or an odd entry, is skipped). */
function idsOf(lists: unknown[]): string[] {
  return lists.flatMap((list) => (Array.isArray(list) ? list.map((a: unknown) => (a && typeof a === "object" ? (a as { id?: unknown }).id : undefined)).filter((id): id is string => typeof id === "string") : []));
}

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
    // The protocols' copies kept aside when they could not be read go with them.
    if (scope === "protocols") storedKeys.filter((k) => k.startsWith(CORRUPT_KEY_PREFIX)).forEach((k) => out.add(k));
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

/**
 * Clears these kinds from this browser. The page that resets reloads (`ResetPanel`); another tab
 * open on a kind cleared may hold it until it reloads too.
 */
export async function resetData(scopes: readonly ResetScope[]): Promise<void> {
  const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null);
  // Read before the keys go: which attachments each kind holds.
  const attachments = attachmentsToReset(scopes, {
    protocols: idsOf((await protocolStore.readAll()).map((p) => (p as { attachments?: unknown }).attachments)),
    templates: idsOf((await templateLibraryStore.read()).map((e) => e.template.attachments)),
    costReferences: idsOf((await costLibraryStore.read()).map((e) => e.table.attachments)),
  });
  for (const key of keysToReset(scopes, stored)) localStorage.removeItem(key);
  if (scopes.includes("authors")) window.dispatchEvent(new Event(AUTHOR_LIBRARY_CHANGED_EVENT));
  if (scopes.includes("dataModels")) window.dispatchEvent(new Event(DATA_MODEL_LIBRARY_CHANGED_EVENT));
  if (scopes.includes("costReferences")) window.dispatchEvent(new Event(COST_REFERENCES_CHANGED_EVENT));
  if (attachments.length) await attachmentFileStore.remove(attachments);
  for (const name of databasesToReset(scopes)) await deleteDatabase(name);
}

/**
 * The admin's reset of the instance (server mode), one kind at a time: each kind's documents on the
 * server. The preferences are this browser's, cleared here as client-only; the profile is the
 * account's own.
 */
export async function resetServerData(scopes: readonly ResetScope[]): Promise<void> {
  const { apiJson } = await import("@/lib/api/client");
  const del = (path: string) => apiJson(path, { method: "DELETE" });
  const libraries: Partial<Record<ResetScope, string[]>> = {
    authors: ["people", "organizations"],
    templates: ["protocol-templates"],
    dataModels: ["data-models"],
    costReferences: ["cost-tables"],
    instance: ["instance-info", "instance-organization", "catalogs", "badge-categories"],
  };
  for (const scope of scopes) {
    if (scope === "protocols") await del("/protocols");
    if (scope === "templates") await del("/files?scope=word-template");
    if (scope === "vocabularies") {
      await del("/vocabularies");
      await del("/dictionaries");
    }
    if (scope === "profile") await apiJson("/auth/me/profile", { method: "PUT", json: {} });
    for (const kind of libraries[scope] ?? []) await del(`/libraries/${kind}`);
  }
  if (scopes.includes("preferences")) {
    const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null);
    for (const key of keysToReset(["preferences"], stored)) if (key !== "linkr-sd-session") localStorage.removeItem(key);
  }
}
