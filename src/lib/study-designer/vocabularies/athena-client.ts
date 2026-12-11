/**
 * The main thread's side of the ATHENA import worker (`athena-import.worker.ts`):
 * one worker per task, ended when the task is.
 */
import type { AthenaVocabulary, LibraryVocabulary } from "./athena";

export interface InspectResult {
  /** The CONCEPT file found (its path inside the ZIP, when it is one). */
  conceptFile: string;
  release: string | null;
  /** From VOCABULARY.csv; empty when the download has none. */
  vocabularies: AthenaVocabulary[];
}

export type AthenaTask =
  | { type: "inspect"; files: File[] }
  | {
      type: "import";
      files: File[];
      /** The vocabularies to import; null for every vocabulary of the CONCEPT table. */
      selected: string[] | null;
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

function run<T>(task: AthenaTask, onProgress?: (p: ImportProgress) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(new URL("./athena-import.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<AthenaReply>) => {
      const reply = event.data;
      if (reply.type === "progress") {
        onProgress?.({ rows: reply.rows, bytesRead: reply.bytesRead, totalBytes: reply.totalBytes });
        return;
      }
      worker.terminate();
      if (reply.type === "done") resolve(reply.result as T);
      else reject(new Error(reply.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Worker error"));
    };
    worker.postMessage(task);
  });
}

/** Find the CONCEPT table and read VOCABULARY.csv, without importing anything. */
export function inspectAthena(files: File[]): Promise<InspectResult> {
  return run<InspectResult>({ type: "inspect", files });
}

export function importAthena(
  task: Omit<Extract<AthenaTask, { type: "import" }>, "type">,
  onProgress: (p: ImportProgress) => void,
): Promise<LibraryVocabulary[]> {
  return run<LibraryVocabulary[]>({ type: "import", ...task }, onProgress);
}

export function removeVocabulary(vocabularyId: string): Promise<void> {
  return run<void>({ type: "remove", vocabularyId });
}
