/**
 * The vocabularies and data dictionaries in server mode: the instance's, read and written through
 * the API (`api/app/routes/vocabularies.py`, `dictionaries.py`) instead of this browser's IndexedDB.
 * Same functions, same shapes as `vocab-db.ts` and `athena-client.ts`; `vocabulary-store.ts` picks.
 *
 * An ATHENA import uploads the files picked in chunks once, at the inspection, and the import that
 * follows reuses that upload. Both are jobs on the server, polled here.
 */
import { apiFetch, apiJson } from "@/lib/api/client";
import { ATHENA_CANCELLED, type AthenaTask, type ImportProgress, type InspectResult } from "./athena-client";
import { filterValues, type AthenaConcept, type ConceptFilters, type LibraryVocabulary } from "./athena";
import { syncedConceptSets, syncedDictionary, type DataDictionary, type DictionaryContent, type DictionarySyncPlan, type StoredConceptSet } from "./dictionary-content";
import type { ConceptSearchResult } from "./vocab-db";

/** The server's refusals of a download, as the browser's import words them. */
const JOB_ERRORS: Record<string, string> = {
  no_concept: "sd.vocabularies.errors.noConcept",
  bad_concept: "sd.vocabularies.errors.badConcept",
  bad_zip: "sd.vocabularies.errors.notZip",
  too_large: "sd.server.error.body_too_large",
};

const POLL_MS = 700;
const CHUNK = 8 * 1024 * 1024;

// ── Reading ──

export function listVocabularies(): Promise<LibraryVocabulary[]> {
  return apiJson<LibraryVocabulary[]>("/vocabularies");
}

export function vocabularyConcepts(vocabularyId: string): Promise<AthenaConcept[]> {
  return apiJson<AthenaConcept[]>(`/vocabularies/${encodeURIComponent(vocabularyId)}/concepts`);
}

export function searchConcepts(query: string, filters: ConceptFilters, limit = 100): Promise<ConceptSearchResult> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  for (const v of filterValues(filters.vocabularyId)) params.append("vocabulary", v);
  for (const d of filterValues(filters.domainId)) params.append("domain", d);
  for (const s of filterValues(filters.standard)) params.append("standard", s);
  return apiJson<ConceptSearchResult>(`/concepts?${params}`);
}

export function listDictionaries(): Promise<DataDictionary[]> {
  return apiJson<DataDictionary[]>("/dictionaries");
}

export function listDictionaryConceptSets(dictionaryId?: string): Promise<StoredConceptSet[]> {
  return apiJson<StoredConceptSet[]>(`/dictionaries/concept-sets${dictionaryId === undefined ? "" : `?dictionary=${encodeURIComponent(dictionaryId)}`}`);
}

// ── Dictionaries ──

/** The dictionary sent whole: its summary, every concept set it keeps once `plan` is applied, its units. */
export async function applyDictionarySync(dictionary: DataDictionary, plan: DictionarySyncPlan, content: DictionaryContent): Promise<DataDictionary> {
  const existing = await listDictionaryConceptSets(dictionary.id);
  const saved = syncedDictionary(dictionary, plan, content);
  return apiJson<DataDictionary>(`/dictionaries/${encodeURIComponent(dictionary.id)}`, {
    method: "PUT",
    json: { dictionary: saved, conceptSets: syncedConceptSets(existing, dictionary.id, plan), unitConversions: content.unitConversions, recommendedUnits: content.recommendedUnits },
  });
}

export async function deleteDictionary(dictionaryId: string): Promise<void> {
  await apiJson(`/dictionaries/${encodeURIComponent(dictionaryId)}`, { method: "DELETE" });
}

// ── ATHENA import ──

interface Job {
  id: string;
  status: "running" | "done" | "error" | "cancelled";
  progress: ImportProgress;
  result: unknown;
  error: { code: string; message: string } | null;
}

/** The upload of the files last inspected, for the import that follows. */
let lastUpload: { files: File[]; id: string } | null = null;

const sameFiles = (a: File[], b: File[]) => a.length === b.length && a.every((f, i) => f === b[i]);

async function upload(files: File[], signal?: AbortSignal): Promise<string> {
  const { id, chunkBytes } = await apiJson<{ id: string; chunkBytes: number }>("/vocabularies/uploads", { method: "POST", json: { files: files.map((f) => ({ name: f.name, size: f.size })) } });
  const step = Math.min(CHUNK, chunkBytes || CHUNK);
  try {
    for (const [index, file] of files.entries()) {
      for (let offset = 0; offset < file.size; offset += step) {
        if (signal?.aborted) throw new Error(ATHENA_CANCELLED);
        await apiFetch(`/vocabularies/uploads/${id}/files/${index}?offset=${offset}`, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: file.slice(offset, offset + step),
        });
      }
    }
  } catch (err) {
    void apiFetch(`/vocabularies/uploads/${id}`, { method: "DELETE" }).catch(() => undefined);
    throw err;
  }
  return id;
}

/** Polls a job to its end; aborting `signal` cancels it on the server. */
async function follow<T>(job: Job, onProgress?: (p: ImportProgress) => void, signal?: AbortSignal): Promise<T> {
  for (;;) {
    if (signal?.aborted) {
      await apiFetch(`/vocabularies/jobs/${job.id}`, { method: "DELETE" }).catch(() => undefined);
      throw new Error(ATHENA_CANCELLED);
    }
    if (job.status === "done") return job.result as T;
    if (job.status === "cancelled") throw new Error(ATHENA_CANCELLED);
    if (job.status === "error") throw new Error(JOB_ERRORS[job.error?.code ?? ""] ?? job.error?.message ?? "Import failed");
    onProgress?.(job.progress);
    await new Promise((r) => setTimeout(r, POLL_MS));
    job = await apiJson<Job>(`/vocabularies/jobs/${job.id}`);
  }
}

export async function inspectAthena(files: File[], signal?: AbortSignal): Promise<InspectResult> {
  const id = await upload(files, signal);
  lastUpload = { files, id };
  const job = await apiJson<Job>(`/vocabularies/uploads/${id}/inspect`, { method: "POST" });
  return follow<InspectResult>(job, undefined, signal);
}

export async function importAthena(task: Omit<Extract<AthenaTask, { type: "import" }>, "type">, onProgress: (p: ImportProgress) => void, signal?: AbortSignal): Promise<LibraryVocabulary[]> {
  const id = lastUpload && sameFiles(lastUpload.files, task.files) ? lastUpload.id : await upload(task.files, signal);
  // The server removes an upload once imported.
  lastUpload = null;
  const { files: _files, ...body } = task;
  const job = await apiJson<Job>(`/vocabularies/uploads/${id}/import`, { method: "POST", json: body });
  return follow<LibraryVocabulary[]>(job, onProgress, signal);
}

export async function removeVocabulary(vocabularyId: string): Promise<void> {
  await apiJson(`/vocabularies/${encodeURIComponent(vocabularyId)}`, { method: "DELETE" });
}
