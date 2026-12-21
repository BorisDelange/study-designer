import { useMemo } from "react";
import { costLibraryStore, costTableName, type LibraryCostTable } from "@/lib/study-designer/cost-references";
import { useStoredValue } from "./use-stored-value";

/**
 * The cost reference tables, sorted by name in `locale`, following their changes in this tab and
 * the others; never stored, the tables installed by default. `loaded` is false until they are
 * read. `save` replaces the whole list and rejects when the storage refuses.
 */
export function useCostReferences(locale = "fr"): { tables: LibraryCostTable[]; loaded: boolean; save: (list: LibraryCostTable[]) => Promise<void> } {
  const { value, save } = useStoredValue(costLibraryStore);
  const tables = useMemo(
    () => [...(value ?? [])].sort((a, b) => costTableName(a.table, locale).localeCompare(costTableName(b.table, locale), locale, { sensitivity: "base" })),
    [value, locale],
  );
  return { tables, loaded: value !== undefined, save };
}
