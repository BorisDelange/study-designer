/**
 * The browser's vocabulary store, in IndexedDB (concept sets and concepts are too
 * large for localStorage's few megabytes). One database, shared by the
 * Vocabularies page, the protocol's concept set picker and the ATHENA import
 * worker:
 *
 * - `dictionaries`: one row per data dictionary (`DataDictionary`);
 * - `dictionaryConceptSets`: its concept sets (`StoredConceptSet`), by `dictionaryId`;
 * - `dictionaryUnits`: its unit conversions and recommended units, one row per dictionary;
 * - `vocabularies`: one row per OHDSI vocabulary imported (`LibraryVocabulary`);
 * - `concepts`: the CONCEPT rows (`StoredConcept`), by id, vocabulary, code and name words.
 *
 * Nothing here talks to the network.
 */
import type { DataDictionary, DictionaryContent, DictionarySyncPlan, StoredConceptSet } from "./dictionary-content";
import {
  filterValues,
  nameMatches,
  passesFilters,
  probeWord,
  readQuery,
  type AthenaConcept,
  type ConceptFilters,
  type LibraryVocabulary,
  type StoredConcept,
} from "./athena";

export const VOCAB_DB_NAME = "linkr-study-designer-vocabularies";
const VOCAB_DB_VERSION = 1;

export const STORES = {
  dictionaries: "dictionaries",
  conceptSets: "dictionaryConceptSets",
  units: "dictionaryUnits",
  vocabularies: "vocabularies",
  concepts: "concepts",
} as const;

/** Error messages are label keys, translated where they are shown. */
export const VOCAB_DB_ERRORS = {
  blocked: "sd.vocabularies.errors.dbBlocked",
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openVocabDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(VOCAB_DB_NAME, VOCAB_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.dictionaries)) {
        db.createObjectStore(STORES.dictionaries, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.conceptSets)) {
        db.createObjectStore(STORES.conceptSets, { keyPath: "id" }).createIndex("dictionaryId", "dictionaryId");
      }
      if (!db.objectStoreNames.contains(STORES.units)) {
        db.createObjectStore(STORES.units, { keyPath: "dictionaryId" });
      }
      if (!db.objectStoreNames.contains(STORES.vocabularies)) {
        db.createObjectStore(STORES.vocabularies, { keyPath: "vocabularyId" });
      }
      if (!db.objectStoreNames.contains(STORES.concepts)) {
        const concepts = db.createObjectStore(STORES.concepts, { keyPath: "conceptId" });
        concepts.createIndex("vocabularyId", "vocabularyId");
        concepts.createIndex("conceptCode", "conceptCode");
        concepts.createIndex("words", "words", { multiEntry: true });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // Another tab upgrading the schema: let it, and reopen on next use.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      // Closed by the browser (storage cleared, disk trouble): reopen on next use rather than
      // keep handing out a dead connection.
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    // A tab still holding an older version keeps this upgrade waiting: say so, rather than hang.
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error(VOCAB_DB_ERRORS.blocked));
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

export function promised<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

async function getAll<T>(store: string): Promise<T[]> {
  const db = await openVocabDb();
  return promised(db.transaction(store).objectStore(store).getAll() as IDBRequest<T[]>);
}

// ── Data dictionaries ──

export async function listDictionaries(): Promise<DataDictionary[]> {
  const list = await getAll<DataDictionary>(STORES.dictionaries);
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** The concept sets of one dictionary, or of every dictionary. */
export async function listDictionaryConceptSets(dictionaryId?: string): Promise<StoredConceptSet[]> {
  const db = await openVocabDb();
  const store = db.transaction(STORES.conceptSets).objectStore(STORES.conceptSets);
  const request = dictionaryId === undefined
    ? store.getAll()
    : store.index("dictionaryId").getAll(IDBKeyRange.only(dictionaryId));
  return promised(request as IDBRequest<StoredConceptSet[]>);
}

/**
 * Apply a sync plan in one transaction: new sets get a local id, updated ones keep
 * theirs, removed ones go; the units are replaced and the dictionary's summary
 * (commit, date, counts) rewritten. `dictionary` is the one to update, or a new one.
 */
export async function applyDictionarySync(
  dictionary: DataDictionary,
  plan: DictionarySyncPlan,
  content: DictionaryContent,
): Promise<DataDictionary> {
  const db = await openVocabDb();
  const tx = db.transaction([STORES.dictionaries, STORES.conceptSets, STORES.units], "readwrite");
  const sets = tx.objectStore(STORES.conceptSets);
  for (const incoming of plan.added) {
    sets.put({ ...incoming, id: crypto.randomUUID(), dictionaryId: dictionary.id } satisfies StoredConceptSet);
  }
  for (const { id, incoming } of plan.updated) {
    sets.put({ ...incoming, id, dictionaryId: dictionary.id } satisfies StoredConceptSet);
  }
  for (const removed of plan.removed) sets.delete(removed.id);
  tx.objectStore(STORES.units).put({
    dictionaryId: dictionary.id,
    unitConversions: content.unitConversions,
    recommendedUnits: content.recommendedUnits,
  });
  const saved: DataDictionary = {
    ...dictionary,
    commit: content.commit,
    syncedAt: new Date().toISOString(),
    conceptSetCount: plan.added.length + plan.updated.length + plan.unchanged,
    unitConversionCount: content.unitConversions.length,
    recommendedUnitCount: content.recommendedUnits.length,
  };
  tx.objectStore(STORES.dictionaries).put(saved);
  await transactionDone(tx);
  return saved;
}

export async function deleteDictionary(dictionaryId: string): Promise<void> {
  const db = await openVocabDb();
  const keys = await promised(
    db.transaction(STORES.conceptSets).objectStore(STORES.conceptSets).index("dictionaryId").getAllKeys(IDBKeyRange.only(dictionaryId)),
  );
  const tx = db.transaction([STORES.dictionaries, STORES.conceptSets, STORES.units], "readwrite");
  const sets = tx.objectStore(STORES.conceptSets);
  for (const key of keys) sets.delete(key);
  tx.objectStore(STORES.units).delete(dictionaryId);
  tx.objectStore(STORES.dictionaries).delete(dictionaryId);
  await transactionDone(tx);
}

// ── OHDSI vocabularies ──

export async function listVocabularies(): Promise<LibraryVocabulary[]> {
  const list = await getAll<LibraryVocabulary>(STORES.vocabularies);
  return list.sort((a, b) => a.vocabularyId.localeCompare(b.vocabularyId));
}

/** Every concept of one imported vocabulary (UCUM's units, a thousand or so), as stored. */
export async function vocabularyConcepts(vocabularyId: string): Promise<AthenaConcept[]> {
  const db = await openVocabDb();
  const index = db.transaction(STORES.concepts).objectStore(STORES.concepts).index("vocabularyId");
  const all = (await promised(index.getAll(IDBKeyRange.only(vocabularyId)))) as StoredConcept[];
  return all.map(strip);
}

export interface ConceptSearchResult {
  concepts: AthenaConcept[];
  /** More concepts match than the limit shows. */
  more: boolean;
}

/** Past this many index entries read, a name search stops and says there may be more. */
const MAX_SCANNED = 200_000;

function strip(concept: StoredConcept): AthenaConcept {
  const { words: _words, ...rest } = concept;
  return rest;
}

/** Iterate a cursor request, `visit` returning false to stop. */
function walk(request: IDBRequest<IDBCursorWithValue | null>, visit: (value: StoredConcept) => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor || !visit(cursor.value as StoredConcept)) return resolve();
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Concepts matching a query (a concept id, a code, or words starting the name's
 * words) and the filters. With no query, the first concepts of the filtered
 * vocabulary. A name search reads the word index from the query's longest word,
 * then checks the other words on each candidate.
 */
export async function searchConcepts(query: string, filters: ConceptFilters, limit = 100): Promise<ConceptSearchResult> {
  const db = await openVocabDb();
  // A transaction per step: one would commit while the previous step's promise settles.
  const store = () => db.transaction(STORES.concepts).objectStore(STORES.concepts);
  const q = readQuery(query);
  const found = new Map<number, AthenaConcept>();
  let more = false;
  const take = (c: StoredConcept) => {
    if (found.has(c.conceptId) || !passesFilters(c, filters)) return true;
    if (found.size >= limit) {
      more = true;
      return false;
    }
    found.set(c.conceptId, strip(c));
    return true;
  };

  if (q.conceptId !== null) {
    const byId = (await promised(store().get(q.conceptId))) as StoredConcept | undefined;
    if (byId) take(byId);
  }
  if (q.code) {
    const byCode = (await promised(store().index("conceptCode").getAll(IDBKeyRange.only(q.code), limit))) as StoredConcept[];
    byCode.forEach(take);
  }
  const probe = probeWord(q.words);
  if (probe) {
    let scanned = 0;
    await walk(store().index("words").openCursor(IDBKeyRange.bound(probe, `${probe}\uffff`)), (c) => {
      if (++scanned > MAX_SCANNED) {
        more = true;
        return false;
      }
      return nameMatches(c, q.words) ? take(c) : true;
    });
  } else if (!q.code) {
    // One vocabulary is read from its index; several, or none, from the whole store.
    const vocabularies = filterValues(filters.vocabularyId);
    const source = vocabularies.length === 1
      ? store().index("vocabularyId").openCursor(IDBKeyRange.only(vocabularies[0]))
      : store().openCursor();
    let scanned = 0;
    await walk(source, (c) => {
      if (++scanned > MAX_SCANNED) {
        more = true;
        return false;
      }
      return take(c);
    });
  }

  const exact = query.trim().toLowerCase();
  const rank = (c: AthenaConcept) =>
    (c.conceptId === q.conceptId ? 0 : c.conceptCode === q.code ? 1 : c.conceptName.toLowerCase() === exact ? 2 : 3) * 2 +
    (c.standardConcept === "S" ? 0 : 1);
  const concepts = [...found.values()].sort(
    (a, b) => rank(a) - rank(b) || a.conceptName.length - b.conceptName.length || a.conceptName.localeCompare(b.conceptName),
  );
  return { concepts, more };
}

/** Space this site uses in the browser, and what it may use, in bytes. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  const { usage, quota } = await navigator.storage.estimate();
  return usage === undefined || quota === undefined ? null : { usage, quota };
}
