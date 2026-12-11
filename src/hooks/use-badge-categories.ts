import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  BADGE_CATEGORIES_CHANGED_EVENT,
  BADGE_CATEGORIES_KEY,
  parseBadgeCategories,
  saveBadgeCategories,
  type BadgeCategory,
} from "@/lib/study-designer/badge-categories";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === BADGE_CATEGORIES_KEY) onChange();
  };
  window.addEventListener(BADGE_CATEGORIES_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(BADGE_CATEGORIES_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
const read = () => {
  try {
    return localStorage.getItem(BADGE_CATEGORIES_KEY) ?? "";
  } catch {
    return "";
  }
};
// The server cannot read the browser's storage: null says "not read yet", so a page
// shows nothing rather than an empty state that the stored list then replaces.
const readOnServer = (): string | null => null;

/**
 * The badge categories, in declared order, following their changes in this tab and
 * the others: the settings page and the protocol app read the same store.
 * `loaded` is false until the browser's storage is read (the server render and hydration).
 * `save` replaces the whole list and throws when the browser refuses to store.
 */
export function useBadgeCategories(): { categories: BadgeCategory[]; loaded: boolean; save: (categories: BadgeCategory[]) => void } {
  const raw = useSyncExternalStore<string | null>(subscribe, read, readOnServer);
  const categories = useMemo(() => parseBadgeCategories(raw || null), [raw]);
  const save = useCallback((list: BadgeCategory[]) => saveBadgeCategories(list), []);
  return { categories, loaded: raw !== null, save };
}

/** The page's language (`<html lang>`), for components that render badges outside the panel. */
export function pageLanguage(): string {
  return typeof document !== "undefined" ? document.documentElement.lang || "fr" : "fr";
}
