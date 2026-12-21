/**
 * The main thread's side of the ATHENA import worker (`athena-import.worker.ts`):
 * one worker per task, ended when the task is.
 */
import type { AthenaVocabulary, ConceptCounts, LibraryVocabulary } from "./athena";

export interface InspectResult {
  /** The CONCEPT file found (its path inside the ZIP, when it is one). */
  conceptFile: string;
  release: string | null;
  /** From VOCABULARY.csv; empty when the download has none. */
  vocabularies: AthenaVocabulary[];
  /** The CONCEPT table's rows per vocabulary. */
  conceptCounts: ConceptCounts;
}

export type AthenaTask =
  | { type: "inspect"; files: File[] }
  | {
      type: "import";
      files: File[];
      /** The vocabularies to import; null for every vocabulary of the CONCEPT table. */
      selected: string[] | null;
      /** From the inspection: a vocabulary the CONCEPT table does not hold is left as it is. */
      conceptCounts: ConceptCounts;
      vocabularies: AthenaVocabulary[];
      release: string | null;
      sourceName: string;
    }
  | { type: "remove"; vocabularyId: string };

export interface ImportProgress {
  rows: number;
  bytesRead: number;
  totalBytes: number;
}

export type AthenaReply =
  | ({ type: "progress" } & ImportProgress)
  | { type: "done"; result: unknown }
  | { type: "error"; message: string };

/** Why a task stopped when its `signal` was aborted. */
export const ATHENA_CANCELLED = "sd.vocabImport.cancelled";

/** One worker per task; aborting `signal` ends the worker at once, wherever it is. */
function run<T>(task: AthenaTask, onProgress?: (p: ImportProgress) => void, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error(ATHENA_CANCELLED));
    const worker = new Worker(new URL("./athena-import.worker.ts", import.meta.url), { type: "module" });
    const end = () => {
      worker.terminate();
      signal?.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      end();
      reject(new Error(ATHENA_CANCELLED));
    };
    signal?.addEventListener("abort", cancel);
    worker.onmessage = (event: MessageEvent<AthenaReply>) => {
      const reply = event.data;
      if (reply.type === "progress") {
        onProgress?.({ rows: reply.rows, bytesRead: reply.bytesRead, totalBytes: reply.totalBytes });
        return;
      }
      end();
      if (reply.type === "done") resolve(reply.result as T);
      else reject(new Error(reply.message));
    };
    worker.onerror = (event) => {
      end();
      reject(new Error(event.message || "Worker error"));
    };
    worker.postMessage(task);
  });
}

/** Find the CONCEPT table, count its rows per vocabulary and read VOCABULARY.csv, without importing anything. */
export function inspectAthena(files: File[], signal?: AbortSignal): Promise<InspectResult> {
  return run<InspectResult>({ type: "inspect", files }, undefined, signal);
}

/**
 * Import the ticked vocabularies. Aborted, the worker stops where it is: the vocabulary it
 * was writing stays marked `incomplete` in the library.
 */
export function importAthena(
  task: Omit<Extract<AthenaTask, { type: "import" }>, "type">,
  onProgress: (p: ImportProgress) => void,
  signal?: AbortSignal,
): Promise<LibraryVocabulary[]> {
  return run<LibraryVocabulary[]>({ type: "import", ...task }, onProgress, signal);
}

export function removeVocabulary(vocabularyId: string): Promise<void> {
  return run<void>({ type: "remove", vocabularyId });
}
