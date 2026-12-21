import { badgeCategoryStore, type BadgeCategory } from "@/lib/study-designer/badge-categories";
import { useStoredValue } from "./use-stored-value";

const NONE: BadgeCategory[] = [];

/**
 * The badge categories, in declared order, following their changes in this tab and
 * the others: the settings page and the protocol app read the same store.
 * `loaded` is false until they are read (the server render and hydration).
 * `save` replaces the whole list and rejects when the storage refuses.
 */
export function useBadgeCategories(): { categories: BadgeCategory[]; loaded: boolean; save: (categories: BadgeCategory[]) => Promise<void> } {
  const { value, save } = useStoredValue(badgeCategoryStore);
  return { categories: value ?? NONE, loaded: value !== undefined, save };
}

/** The page's language (`<html lang>`), for components that render badges outside the panel. */
export function pageLanguage(): string {
  return typeof document !== "undefined" ? document.documentElement.lang || "fr" : "fr";
}
