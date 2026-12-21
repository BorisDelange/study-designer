import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  COST_REFERENCES_CHANGED_EVENT,
  COST_REFERENCES_KEY,
  costTableName,
  costLibraryOf,
  saveCostLibrary,
  type LibraryCostTable,
} from "@/lib/study-designer/cost-references";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === COST_REFERENCES_KEY) onChange();
  };
  window.addEventListener(COST_REFERENCES_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(COST_REFERENCES_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
/** The snapshot of a library never stored: the tables installed by default stand for it. */
const ABSENT = "\u0000absent";
const read = () => {
  try {
    return localStorage.getItem(COST_REFERENCES_KEY) ?? ABSENT;
  } catch {
    return "";
  }
};
// The server cannot read the browser's storage: null says "not read yet", so a page
// shows nothing rather than an empty state that the stored list then replaces.
const readOnServer = (): string | null => null;

/**
 * The cost reference tables, sorted by name in `locale`, following their changes in this tab and
 * the others. `loaded` is false until the browser's storage is read. `save` replaces the whole
 * list and throws when the browser refuses to store.
 */
export function useCostReferences(locale = "fr"): { tables: LibraryCostTable[]; loaded: boolean; save: (list: LibraryCostTable[]) => void } {
  const raw = useSyncExternalStore<string | null>(subscribe, read, readOnServer);
  const tables = useMemo(
    // Never stored: the tables installed by default.
    () => costLibraryOf(raw === null ? "" : raw === ABSENT ? null : raw).sort((a, b) => costTableName(a.table, locale).localeCompare(costTableName(b.table, locale), locale, { sensitivity: "base" })),
    [raw, locale],
  );
  const save = useCallback((list: LibraryCostTable[]) => saveCostLibrary(list), []);
  return { tables, loaded: raw !== null, save };
}
