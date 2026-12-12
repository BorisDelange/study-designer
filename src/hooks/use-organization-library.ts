import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  ORGANIZATION_LIBRARY_CHANGED_EVENT,
  ORGANIZATION_LIBRARY_KEY,
  parseOrganizationLibrary,
  saveOrganizationLibrary,
  sortOrganizations,
  type Organization,
} from "@/lib/study-designer/organization-library";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === ORGANIZATION_LIBRARY_KEY) onChange();
  };
  window.addEventListener(ORGANIZATION_LIBRARY_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ORGANIZATION_LIBRARY_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
const read = () => {
  try {
    return localStorage.getItem(ORGANIZATION_LIBRARY_KEY) ?? "";
  } catch {
    return "";
  }
};
// The server cannot read the browser's storage: null says "not read yet", so a page
// shows nothing rather than an empty state that the stored list then replaces.
const readOnServer = (): string | null => null;

/**
 * The directory's organisations, sorted by name in `locale`, following their changes in this tab
 * and the others. `loaded` is false until the browser's storage is read. `save` replaces the whole
 * list and throws when the browser refuses to store.
 */
export function useOrganizationLibrary(locale = "fr"): { organizations: Organization[]; loaded: boolean; save: (list: Organization[]) => void } {
  const raw = useSyncExternalStore<string | null>(subscribe, read, readOnServer);
  const organizations = useMemo(() => sortOrganizations(parseOrganizationLibrary(raw || null), locale), [raw, locale]);
  const save = useCallback((list: Organization[]) => saveOrganizationLibrary(list), []);
  return { organizations, loaded: raw !== null, save };
}
