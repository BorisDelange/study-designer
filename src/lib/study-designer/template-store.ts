import type { DocxTemplate } from "./template-library";
import { missingDefaultFiles } from "./default-template-files";

/**
 * Where the user's Word templates live: IndexedDB, which holds binary files that
 * localStorage cannot. Its own database, so no other feature's schema upgrade can
 * touch it. Thin on purpose: the logic is in `template-library.ts`.
 */

export const TEMPLATES_DB_NAME = "linkr-sd-templates";
const DB_NAME = TEMPLATES_DB_NAME;
const DB_VERSION = 1;
const STORE = "templates";

/** The template last used for an export, preselected the next time. */
const LAST_USED_KEY = "linkr-sd-last-template";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function write(run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * The Word files of the templates' exports, by export id, whatever holds them: this browser's
 * IndexedDB today, the server in server mode (docs/planning/dual-mode-plan.md, step 1).
 */
export interface WordFileStore {
  /** Every stored Word file; the default template's are installed first when missing. */
  list(): Promise<DocxTemplate[]>;
  /** Adds the files, or replaces the ones with the same id. */
  put(templates: DocxTemplate[]): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Every stored Word file; the default template's are installed first when missing (`missingDefaultFiles`). */
async function listTemplates(): Promise<DocxTemplate[]> {
  const db = await openDb();
  const stored = await request(db.transaction(STORE, "readonly").objectStore(STORE).getAll() as IDBRequest<DocxTemplate[]>);
  const missing = await missingDefaultFiles(stored);
  if (!missing.length) return stored;
  await saveTemplates(missing);
  return [...stored, ...missing];
}

/** Adds the templates, or replaces the ones with the same id. */
function saveTemplates(templates: DocxTemplate[]): Promise<void> {
  return write((store) => {
    for (const t of templates) store.put(t);
  });
}

function deleteTemplate(id: string): Promise<void> {
  return write((store) => store.delete(id));
}

/**
 * The Word files for this build. Client-only, IndexedDB.
 * TODO(server): the API's implementation when `isServerMode()` (dual-mode-plan.md, step 5).
 */
export const wordFileStore: WordFileStore = { list: listTemplates, put: saveTemplates, remove: deleteTemplate };

export function getLastUsedTemplateId(): string | null {
  try {
    return localStorage.getItem(LAST_USED_KEY);
  } catch {
    return null;
  }
}

export function setLastUsedTemplateId(id: string): void {
  try {
    localStorage.setItem(LAST_USED_KEY, id);
  } catch {
    // Private mode or storage full: the preselection is a convenience, losing it is fine.
  }
}
