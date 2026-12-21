import { useMemo } from "react";
import { authorStore, sortLibraryAuthors, type LibraryAuthor } from "@/lib/study-designer/author-library";
import { useStoredValue } from "./use-stored-value";

/**
 * The author directory, sorted, following its changes in this tab and the others.
 * `loaded` is false until it is read (the server render and hydration).
 * `save` replaces the whole directory and rejects when the storage refuses.
 */
export function useAuthorLibrary(): { authors: LibraryAuthor[]; loaded: boolean; save: (authors: LibraryAuthor[]) => Promise<void> } {
  const { value, save } = useStoredValue(authorStore);
  const authors = useMemo(() => sortLibraryAuthors(value ?? []), [value]);
  return { authors, loaded: value !== undefined, save };
}
