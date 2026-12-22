import type { ComponentType } from "react";
import type { AppPage } from "@/lib/app-pages";

/**
 * Each page's component, loaded the first time it opens (docs/planning/single-page-app-plan.md):
 * the shell's code holds none; the page's HTML file fetches its own beside the shell's (its
 * `<script>`), and a link the pointer rests on fetches its page ahead (`preloadPage`). The names
 * are the components', which the end-to-end journeys wait for (`data-sd-ready`, `waitForIsland`
 * in e2e/fixtures.ts).
 */
type PageModule = { default: ComponentType<{ locale: string }> };

const LOADERS: Record<AppPage, () => Promise<PageModule>> = {
  protocols: () => import("@/components/study-designer/StudyDesignerApp"),
  summary: () => import("@/components/summary/SummaryApp"),
  statistics: () => import("@/components/statistics/StatisticsApp"),
  templates: () => import("@/components/study-designer/protocol-templates/ProtocolTemplatesApp"),
  people: () => import("@/components/study-designer/authors/AuthorLibraryApp"),
  "cost-references": () => import("@/components/study-designer/cost-references/CostReferencesApp"),
  vocabularies: () => import("@/components/study-designer/vocabularies/VocabulariesApp"),
  "data-models": () => import("@/components/study-designer/data-models/DataModelsApp"),
  catalog: () => import("@/components/study-designer/catalog/CatalogApp"),
  versioning: () => import("@/components/study-designer/versioning/VersioningApp"),
  settings: () => import("@/components/settings/SettingsApp"),
  about: () => import("@/components/about/AboutPage"),
  profile: () => import("@/components/profile/ProfilePage"),
};

export const PAGE_COMPONENT_NAMES: Record<AppPage, string> = {
  protocols: "StudyDesignerApp",
  summary: "SummaryApp",
  statistics: "StatisticsApp",
  templates: "ProtocolTemplatesApp",
  people: "AuthorLibraryApp",
  "cost-references": "CostReferencesApp",
  vocabularies: "VocabulariesApp",
  "data-models": "DataModelsApp",
  catalog: "CatalogApp",
  versioning: "VersioningApp",
  settings: "SettingsApp",
  about: "AboutPage",
  profile: "ProfilePage",
};

type PageComponent = ComponentType<{ locale: string }>;

const loaded = new Map<AppPage, PageComponent>();
const loading = new Map<AppPage, Promise<PageComponent>>();

/** The page's component once its code is here, else `undefined` (`loadPage` brings it). */
export function loadedPage(page: AppPage): PageComponent | undefined {
  return loaded.get(page);
}

/**
 * Fetches a page's code, once. Not through `React.lazy`: React holds a suspended page back for a
 * moment before showing it (it groups what Suspense reveals), which every page change would wait.
 */
export function loadPage(page: AppPage): Promise<PageComponent> {
  let promise = loading.get(page);
  if (!promise) {
    promise = LOADERS[page]().then(
      (module) => {
        loaded.set(page, module.default);
        return module.default;
      },
      (error: unknown) => {
        // Tried again on the next opening (the network back, say).
        loading.delete(page);
        throw error;
      },
    );
    loading.set(page, promise);
  }
  return promise;
}

/** Fetches a page's code ahead, as the pointer rests on a link to it (a failure shows when it opens). */
export function preloadPage(page: AppPage): void {
  loadPage(page).catch(() => undefined);
}
