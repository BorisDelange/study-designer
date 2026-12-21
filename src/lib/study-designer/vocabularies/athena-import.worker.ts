/// <reference lib="webworker" />
/**
 * Imports an ATHENA download into IndexedDB off the main thread: the CONCEPT
 * table can hold millions of rows. A CSV is streamed (out of the ZIP when it
 * is one), parsed line by line, a Parquet table read a row group at a time
 * (`parquet-table.ts`), and written in batches; nothing holds the whole table's
 * rows in memory. Messages and replies: `athena-client.ts`.
 */
import {
  CONCEPT_COLUMNS,
  VOCABULARY_COLUMNS,
  conceptFromRow,
  hasColumns,
  isConceptFile,
  isVocabularyFile,
  nameWords,
  releaseOf,
  vocabularyFromRow,
  type AthenaVocabulary,
  type LibraryVocabulary,
  type StoredConcept,
} from "./athena";
import { CONCEPT_READ, VOCABULARY_READ, bufferOfStream, isParquetName, readTable, type TableSource } from "./parquet-table";
import { asyncBufferFromBlob } from "hyparquet";
import type { AthenaTask, AthenaReply, InspectResult } from "./athena-client";
import { STORES, openVocabDb, promised, transactionDone } from "./vocab-db";
import { isZipName, listZipEntries, openZipEntry } from "./zip-reader";

declare const self: DedicatedWorkerGlobalScope;

const BATCH = 5000;
const ERRORS = {
  noConcept: "sd.vocabularies.errors.noConcept",
  badConcept: "sd.vocabularies.errors.badConcept",
} as const;

/** The CONCEPT and VOCABULARY tables among the files picked, inside a ZIP or not, CSV or Parquet. */
async function findTables(files: File[]): Promise<{ concept: TableSource | null; vocabulary: TableSource | null }> {
  let concept: TableSource | null = null;
  let vocabulary: TableSource | null = null;
  const take = (source: TableSource) => {
    if (!concept && isConceptFile(source.name)) concept = source;
    if (!vocabulary && isVocabularyFile(source.name)) vocabulary = source;
  };
  for (const file of files) {
    if (isZipName(file.name)) {
      for (const entry of await listZipEntries(file)) {
        const open = () => openZipEntry(file, entry);
        take({ name: entry.name, size: entry.size, open, parquet: isParquetName(entry.name) ? async () => bufferOfStream(await open(), entry.size) : undefined });
      }
    } else {
      take({ name: file.name, size: file.size, open: async () => file.stream(), parquet: isParquetName(file.name) ? async () => asyncBufferFromBlob(file) : undefined });
    }
  }
  return { concept, vocabulary };
}

async function readVocabularies(source: TableSource): Promise<AthenaVocabulary[]> {
  const rows: AthenaVocabulary[] = [];
  await readTable(source, VOCABULARY_READ, (cells, header) => {
    if (!hasColumns(header, VOCABULARY_COLUMNS)) return;
    for (const fields of cells) {
      const row = vocabularyFromRow(fields, header);
      if (row) rows.push(row);
    }
  });
  return rows;
}

async function inspect(files: File[]): Promise<InspectResult> {
  const { concept, vocabulary } = await findTables(files);
  if (!concept) throw new Error(ERRORS.noConcept);
  const vocabularies = vocabulary ? await readVocabularies(vocabulary) : [];
  return {
    conceptFile: concept.name,
    release: releaseOf(vocabularies),
    // `None` is the release stamp, not a vocabulary with concepts.
    vocabularies: vocabularies.filter((v) => v.vocabularyId !== "None"),
  };
}

/** Delete a vocabulary's concepts, in batches so no transaction grows unbounded. */
async function clearVocabulary(vocabularyId: string): Promise<void> {
  const db = await openVocabDb();
  for (;;) {
    const keys = await promised(
      db.transaction(STORES.concepts).objectStore(STORES.concepts).index("vocabularyId").getAllKeys(IDBKeyRange.only(vocabularyId), BATCH),
    );
    if (keys.length === 0) return;
    const tx = db.transaction(STORES.concepts, "readwrite");
    const store = tx.objectStore(STORES.concepts);
    for (const key of keys) store.delete(key);
    await transactionDone(tx);
  }
}

async function writeConcepts(batch: StoredConcept[]): Promise<void> {
  const db = await openVocabDb();
  const tx = db.transaction(STORES.concepts, "readwrite");
  const store = tx.objectStore(STORES.concepts);
  for (const concept of batch) store.put(concept);
  await transactionDone(tx);
}

async function runImport(
  task: Extract<AthenaTask, { type: "import" }>,
  progress: (reply: AthenaReply) => void,
): Promise<LibraryVocabulary[]> {
  const { concept } = await findTables(task.files);
  if (!concept) throw new Error(ERRORS.noConcept);
  const selected = task.selected ? new Set(task.selected) : null;
  const counts = new Map<string, number>();
  const domains = new Map<string, Set<string>>();
  // A vocabulary's previous rows are cleared before its first new row is written,
  // so concepts dropped from the new release do not linger (nor rows of an import
  // that was interrupted).
  const cleared = new Set<string>();
  let rows = 0;

  await readTable(concept, CONCEPT_READ, async (cells, header, done, total) => {
    if (!hasColumns(header, CONCEPT_COLUMNS)) throw new Error(ERRORS.badConcept);
    const batch: StoredConcept[] = [];
    for (const fields of cells) {
      const row = conceptFromRow(fields, header);
      if (!row || (selected && !selected.has(row.vocabularyId))) continue;
      batch.push({ ...row, words: nameWords(row.conceptName) });
      counts.set(row.vocabularyId, (counts.get(row.vocabularyId) ?? 0) + 1);
      if (row.domainId) {
        let set = domains.get(row.vocabularyId);
        if (!set) domains.set(row.vocabularyId, (set = new Set()));
        set.add(row.domainId);
      }
    }
    for (const vocabularyId of new Set(batch.map((c) => c.vocabularyId))) {
      if (cleared.has(vocabularyId)) continue;
      cleared.add(vocabularyId);
      await clearVocabulary(vocabularyId);
    }
    for (let i = 0; i < batch.length; i += BATCH) await writeConcepts(batch.slice(i, i + BATCH));
    rows += batch.length;
    progress({ type: "progress", rows, bytesRead: done, totalBytes: total });
  });

  // A ticked vocabulary the CONCEPT table did not hold: drop what the library had of it.
  for (const vocabularyId of selected ?? []) {
    if (!cleared.has(vocabularyId)) await clearVocabulary(vocabularyId);
  }

  const known = new Map(task.vocabularies.map((v) => [v.vocabularyId, v]));
  const importedAt = new Date().toISOString();
  const imported: LibraryVocabulary[] = [...counts].map(([vocabularyId, conceptCount]) => ({
    vocabularyId,
    vocabularyName: known.get(vocabularyId)?.vocabularyName ?? null,
    vocabularyVersion: known.get(vocabularyId)?.vocabularyVersion ?? null,
    release: task.release,
    conceptCount,
    domains: [...(domains.get(vocabularyId) ?? [])].sort(),
    source: task.sourceName,
    importedAt,
  }));

  const db = await openVocabDb();
  const tx = db.transaction(STORES.vocabularies, "readwrite");
  const store = tx.objectStore(STORES.vocabularies);
  for (const vocabularyId of selected ?? []) if (!counts.has(vocabularyId)) store.delete(vocabularyId);
  for (const v of imported) store.put(v);
  await transactionDone(tx);
  return imported;
}

async function remove(vocabularyId: string): Promise<void> {
  await clearVocabulary(vocabularyId);
  const db = await openVocabDb();
  const tx = db.transaction(STORES.vocabularies, "readwrite");
  tx.objectStore(STORES.vocabularies).delete(vocabularyId);
  await transactionDone(tx);
}

self.onmessage = async (event: MessageEvent<AthenaTask>) => {
  const task = event.data;
  const reply = (r: AthenaReply) => self.postMessage(r);
  try {
    if (task.type === "inspect") reply({ type: "done", result: await inspect(task.files) });
    else if (task.type === "import") reply({ type: "done", result: await runImport(task, reply) });
    else {
      await remove(task.vocabularyId);
      reply({ type: "done", result: null });
    }
  } catch (err) {
    reply({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
