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
// The server cannot read the browser's storage: null says "not read yet", so a page
// shows nothing rather than an empty state that the stored list then replaces.
const readOnServer = (): string | null => null;

/**
 * The author directory, sorted, following its changes in this tab and the others.
 * `loaded` is false until the browser's storage is read (the server render and hydration).
 * `save` replaces the whole directory and throws when the browser refuses to store.
 */
export function useAuthorLibrary(): { authors: LibraryAuthor[]; loaded: boolean; save: (authors: LibraryAuthor[]) => void } {
  const raw = useSyncExternalStore<string | null>(subscribe, read, readOnServer);
  const authors = useMemo(() => sortLibraryAuthors(parseAuthorLibrary(raw || null)), [raw]);
  const save = useCallback((list: LibraryAuthor[]) => saveAuthorLibrary(list), []);
  return { authors, loaded: raw !== null, save };
}
