import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  AUTHOR_LIBRARY_CHANGED_EVENT,
  AUTHOR_LIBRARY_KEY,
  parseAuthorLibrary,
  saveAuthorLibrary,
  sortLibraryAuthors,
  type LibraryAuthor,
} from "@/lib/study-designer/author-library";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === AUTHOR_LIBRARY_KEY) onChange();
  };
  window.addEventListener(AUTHOR_LIBRARY_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(AUTHOR_LIBRARY_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
const read = () => {
  try {
    return localStorage.getItem(AUTHOR_LIBRARY_KEY) ?? "";
  } catch {
    return "";
  }
};
const readOnServer = () => "";

/**
 * The author directory, sorted, following its changes in this tab and the others.
 * `save` replaces the whole directory and throws when the browser refuses to store.
 */
export function useAuthorLibrary(): { authors: LibraryAuthor[]; save: (authors: LibraryAuthor[]) => void } {
  const raw = useSyncExternalStore(subscribe, read, readOnServer);
  const authors = useMemo(() => sortLibraryAuthors(parseAuthorLibrary(raw || null)), [raw]);
  const save = useCallback((list: LibraryAuthor[]) => saveAuthorLibrary(list), []);
  return { authors, save };
}
