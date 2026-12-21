import { isServerMode } from "@/lib/deployment";
import { getFile, putFile, removeFile } from "./storage/api-files";
/**
 * Where the bytes of the protocols' attachments live: IndexedDB, which holds files that
 * localStorage cannot. One record per attachment id (`ProtocolAttachment.id`); the
 * protocol holds the file's details. Its own database, as the templates', so no other
 * feature's schema upgrade can touch it. Thin on purpose: the logic is in `attachments.ts`.
 */

export const ATTACHMENTS_DB_NAME = "linkr-sd-attachments";
const DB_VERSION = 1;
const STORE = "files";

interface StoredFile {
  id: string;
  data: Blob;
}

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
      const req = indexedDB.open(ATTACHMENTS_DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => {
        // A reset deletes the database: let it, and open it again next time.
        req.result.onversionchange = () => {
          req.result.close();
          dbPromise = null;
        };
        resolve(req.result);
      };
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
 * The bytes of attachments, by id, whatever holds them: this browser's IndexedDB today, the
 * server in server mode (docs/planning/dual-mode-plan.md, step 1). Protocols, templates and cost
 * tables share it.
 */
export interface FileStore {
  /** Stores the files, or replaces the ones with the same id. */
  put(files: Iterable<[string, Blob]>): Promise<void>;
  /** The files these ids name; an id with no file is left out. */
  get(ids: Iterable<string>): Promise<Map<string, Blob>>;
  remove(ids: Iterable<string>): Promise<void>;
}

/** Stores the files, or replaces the ones with the same id. */
function putAttachmentFiles(files: Iterable<[string, Blob]>): Promise<void> {
  const list = [...files];
  if (!list.length) return Promise.resolve();
  return write((store) => {
    for (const [id, data] of list) store.put({ id, data } satisfies StoredFile);
  });
}

/** The files these ids name; an id with no file here is left out. */
async function getAttachmentFiles(ids: Iterable<string>): Promise<Map<string, Blob>> {
  const wanted = [...new Set(ids)];
  const out = new Map<string, Blob>();
  if (!wanted.length) return out;
  const db = await openDb();
  const store = db.transaction(STORE, "readonly").objectStore(STORE);
  const found = await Promise.all(wanted.map((id) => request(store.get(id) as IDBRequest<StoredFile | undefined>)));
  for (const f of found) if (f) out.set(f.id, f.data);
  return out;
}

function deleteAttachmentFiles(ids: Iterable<string>): Promise<void> {
  const list = [...ids];
  if (!list.length) return Promise.resolve();
  return write((store) => {
    for (const id of list) store.delete(id);
  });
}

/** The attachments' files on the server (server mode), each read with its type kept. */
const serverAttachmentFiles: FileStore = {
  async put(files) {
    for (const [id, data] of files) await putFile(id, data, "attachment", { type: data.type });
  },
  async get(ids) {
    const out = new Map<string, Blob>();
    for (const id of new Set(ids)) {
      const blob = await getFile(id);
      if (blob) out.set(id, blob);
    }
    return out;
  },
  async remove(ids) {
    for (const id of ids) await removeFile(id);
  },
};

/** The attachments' files for this build: the server's in server mode, this browser's IndexedDB otherwise. */
export const attachmentFileStore: FileStore = isServerMode() ? serverAttachmentFiles : { put: putAttachmentFiles, get: getAttachmentFiles, remove: deleteAttachmentFiles };
