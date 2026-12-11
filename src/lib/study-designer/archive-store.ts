import { emptyContents, type ArchiveContents } from "./archive";
import { upsertContents } from "./archive-import";
import { loadAuthorLibrary, saveAuthorLibrary } from "./author-library";
import { loadBadgeCategories, saveBadgeCategories } from "./badge-categories";
import { loadDataModelLibrary, saveDataModelLibrary } from "./data-model-library";
import { loadState, storeState } from "./persistence";
import { listTemplates, saveTemplates } from "./template-store";

/**
 * Where each kind lives in this browser, for the versioning page (its own island,
 * outside the protocol app): protocols in the app's state (`persistence.ts`), the
 * author directory, the data models and the badge categories in their own keys,
 * templates in IndexedDB.
 * Thin on purpose: the logic is in `archive.ts` and `archive-import.ts`.
 */

/** Everything the archive can hold, as stored now. */
export async function loadLocalContents(): Promise<ArchiveContents> {
  const state = loadState();
  return {
    protocols: state.projects,
    authors: loadAuthorLibrary(),
    templates: await listTemplates(),
    schemas: loadDataModelLibrary(),
    badgeCategories: loadBadgeCategories(),
  };
}

/** Writes the elements (same id: replaced, else added). Throws when the browser refuses to store. */
export async function writeLocalChanges(changes: ArchiveContents): Promise<void> {
  if (changes.protocols.length) {
    const state = loadState();
    storeState({ ...state, projects: upsertContents({ ...emptyContents(), protocols: state.projects }, changes).protocols });
  }
  if (changes.schemas.length) {
    saveDataModelLibrary(upsertContents({ ...emptyContents(), schemas: loadDataModelLibrary() }, changes).schemas);
  }
  if (changes.authors.length) {
    saveAuthorLibrary(upsertContents({ ...emptyContents(), authors: loadAuthorLibrary() }, changes).authors);
  }
  if (changes.badgeCategories.length) {
    saveBadgeCategories(upsertContents({ ...emptyContents(), badgeCategories: loadBadgeCategories() }, changes).badgeCategories);
  }
  if (changes.templates.length) await saveTemplates(changes.templates);
}
