/**
 * The vocabularies and data dictionaries, wherever they are kept: this browser's IndexedDB
 * client-only (`vocab-db.ts`, the import worker through `athena-client.ts`), the instance's on the
 * server in server mode (`server-vocabularies.ts`). The pages and pickers import from here.
 */
import { isServerMode } from "@/lib/deployment";
import * as worker from "./athena-client";
import type { AthenaTask, ImportProgress, InspectResult } from "./athena-client";
import type { AthenaConcept, ConceptFilters, LibraryVocabulary } from "./athena";
import type { DataDictionary, DictionaryContent, DictionarySyncPlan, StoredConceptSet } from "./dictionary-content";
import * as local from "./vocab-db";
import type { ConceptSearchResult } from "./vocab-db";

export type { ConceptSearchResult } from "./vocab-db";
export { ATHENA_CANCELLED, type ImportProgress, type InspectResult } from "./athena-client";

export interface VocabularyStore {
  listVocabularies(): Promise<LibraryVocabulary[]>;
  vocabularyConcepts(vocabularyId: string): Promise<AthenaConcept[]>;
  searchConcepts(query: string, filters: ConceptFilters, limit?: number): Promise<ConceptSearchResult>;
  listDictionaries(): Promise<DataDictionary[]>;
  listDictionaryConceptSets(dictionaryId?: string): Promise<StoredConceptSet[]>;
  applyDictionarySync(dictionary: DataDictionary, plan: DictionarySyncPlan, content: DictionaryContent): Promise<DataDictionary>;
  deleteDictionary(dictionaryId: string): Promise<void>;
  inspectAthena(files: File[], signal?: AbortSignal): Promise<InspectResult>;
  importAthena(task: Omit<Extract<AthenaTask, { type: "import" }>, "type">, onProgress: (p: ImportProgress) => void, signal?: AbortSignal): Promise<LibraryVocabulary[]>;
  removeVocabulary(vocabularyId: string): Promise<void>;
}

const browserStore: VocabularyStore = {
  listVocabularies: local.listVocabularies,
  vocabularyConcepts: local.vocabularyConcepts,
  searchConcepts: local.searchConcepts,
  listDictionaries: local.listDictionaries,
  listDictionaryConceptSets: local.listDictionaryConceptSets,
  applyDictionarySync: local.applyDictionarySync,
  deleteDictionary: local.deleteDictionary,
  inspectAthena: worker.inspectAthena,
  importAthena: worker.importAthena,
  removeVocabulary: worker.removeVocabulary,
};

let serverStore: Promise<VocabularyStore> | null = null;
const store = (): Promise<VocabularyStore> => {
  if (!isServerMode()) return Promise.resolve(browserStore);
  serverStore ??= import("./server-vocabularies");
  return serverStore;
};

export const listVocabularies: VocabularyStore["listVocabularies"] = async () => (await store()).listVocabularies();
export const vocabularyConcepts: VocabularyStore["vocabularyConcepts"] = async (id) => (await store()).vocabularyConcepts(id);
export const searchConcepts: VocabularyStore["searchConcepts"] = async (query, filters, limit) => (await store()).searchConcepts(query, filters, limit);
export const listDictionaries: VocabularyStore["listDictionaries"] = async () => (await store()).listDictionaries();
export const listDictionaryConceptSets: VocabularyStore["listDictionaryConceptSets"] = async (id) => (await store()).listDictionaryConceptSets(id);
export const applyDictionarySync: VocabularyStore["applyDictionarySync"] = async (d, plan, content) => (await store()).applyDictionarySync(d, plan, content);
export const deleteDictionary: VocabularyStore["deleteDictionary"] = async (id) => (await store()).deleteDictionary(id);
export const inspectAthena: VocabularyStore["inspectAthena"] = async (files, signal) => (await store()).inspectAthena(files, signal);
export const importAthena: VocabularyStore["importAthena"] = async (task, onProgress, signal) => (await store()).importAthena(task, onProgress, signal);
export const removeVocabulary: VocabularyStore["removeVocabulary"] = async (id) => (await store()).removeVocabulary(id);

/** Space this site uses in the browser: none of it for the vocabularies in server mode. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  return isServerMode() ? null : local.storageEstimate();
}
