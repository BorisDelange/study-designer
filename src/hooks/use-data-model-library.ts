import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  DATA_MODEL_LIBRARY_CHANGED_EVENT,
  DATA_MODEL_LIBRARY_KEY,
  adoptStoredLegacyDataModels,
  parseDataModelLibrary,
  saveDataModelLibrary,
  sortDataModels,
} from "@/lib/study-designer/data-model-library";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";

function subscribe(onChange: () => void): () => void {
  // Models still in an older app state move to their own key on the first visit.
  if (adoptStoredLegacyDataModels()) onChange();
  const onStorage = (e: StorageEvent) => {
    if (e.key === DATA_MODEL_LIBRARY_KEY) onChange();
  };
  window.addEventListener(DATA_MODEL_LIBRARY_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DATA_MODEL_LIBRARY_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
const read = () => {
  try {
    return localStorage.getItem(DATA_MODEL_LIBRARY_KEY) ?? "";
  } catch {
    return "";
  }
};
const readOnServer = () => "";

/**
 * The data models of the library, sorted by name, following its changes in this tab
 * and the others: the data models page and the protocol app read the same store.
 * `save` replaces the whole library and throws when the browser refuses to store.
 */
export function useDataModelLibrary(): { models: SchemaPresetSaved[]; save: (models: SchemaPresetSaved[]) => void } {
  const raw = useSyncExternalStore(subscribe, read, readOnServer);
  const models = useMemo(() => sortDataModels(parseDataModelLibrary(raw || null)), [raw]);
  const save = useCallback((list: SchemaPresetSaved[]) => saveDataModelLibrary(list), []);
  return { models, save };
}
