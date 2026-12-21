import { useEffect, useMemo } from "react";
import { DATA_MODEL_LIBRARY_CHANGED_EVENT, adoptStoredLegacyDataModels, dataModelStore, sortDataModels } from "@/lib/study-designer/data-model-library";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import { useStoredValue } from "./use-stored-value";

/**
 * The data models of the library, sorted by name, following its changes in this tab
 * and the others: the data models page and the protocol app read the same store.
 * `loaded` is false until it is read (the server render and hydration).
 * `save` replaces the whole library and rejects when the storage refuses.
 */
export function useDataModelLibrary(): { models: SchemaPresetSaved[]; loaded: boolean; save: (models: SchemaPresetSaved[]) => Promise<void> } {
  const { value, save } = useStoredValue(dataModelStore);
  // Models still in an older app state move to their own key on the first visit.
  useEffect(() => {
    if (adoptStoredLegacyDataModels()) window.dispatchEvent(new Event(DATA_MODEL_LIBRARY_CHANGED_EVENT));
  }, []);
  const models = useMemo(() => sortDataModels(value ?? []), [value]);
  return { models, loaded: value !== undefined, save };
}
