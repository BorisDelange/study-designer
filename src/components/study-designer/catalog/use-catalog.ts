import { useCallback, useEffect, useState } from "react";
import {
  loadCachedCatalog,
  catalogSettingsStore,
  storeCachedCatalog,
  forgetCachedCatalog,
  installableEntries,
  type CachedCatalog,
  type CatalogSettings,
  type CatalogSource,
} from "@/lib/study-designer/catalog-sources";
import { CatalogError, fetchCatalogEntries, parseGitUrl } from "@/lib/study-designer/linkr-catalog";

export interface CatalogState {
  /** Null until read from this browser (after the first render). */
  settings: CatalogSettings | null;
  active: CatalogSource | null;
  /** The active catalog's last load; null when it was never loaded. */
  catalog: CachedCatalog | null;
  loading: boolean;
  /** Why the last load failed, as a label key. */
  error: string | null;
  load: () => Promise<void>;
  setActive: (id: string) => void;
  /** Stores the catalogs; `reload` names one whose address changed (or a new one): loaded at once, as in Linkr. */
  update: (next: CatalogSettings, reload?: string) => void;
}

/**
 * The catalogs of this browser and the one shown, its last load, and loading it. Nothing is
 * fetched until the user asks (a button, or a catalog just added or pointed elsewhere).
 */
export function useCatalog(): CatalogState {
  const [settings, setSettings] = useState<CatalogSettings | null>(null);
  const [catalogs, setCatalogs] = useState<Record<string, CachedCatalog | null>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void catalogSettingsStore.read().then(setSettings);
  }, []);

  const active = settings?.sources.find((s) => s.id === settings.activeId) ?? null;

  useEffect(() => {
    if (!active || active.id in catalogs) return;
    setCatalogs((c) => ({ ...c, [active.id]: loadCachedCatalog(active) }));
  }, [active, catalogs]);

  const fetchInto = useCallback(async (source: CatalogSource, hadOne: boolean) => {
    const git = parseGitUrl(source.url, source.branch);
    if (!git) return;
    setLoading(true);
    setError(null);
    try {
      const entries = installableEntries(await fetchCatalogEntries(git));
      const next = { fetchedAt: new Date().toISOString(), entries };
      storeCachedCatalog(source, next);
      setCatalogs((c) => ({ ...c, [source.id]: next }));
    } catch (err) {
      const kind = err instanceof CatalogError ? err.kind : "network";
      setError(kind === "unsupported-version" ? "sd.catalog.tooNew" : kind === "not-found" || kind === "malformed" ? "sd.catalog.notACatalog" : hadOne ? "sd.catalog.refreshError" : "sd.catalog.loadError");
    } finally {
      setLoading(false);
    }
  }, []);

  const catalog = active ? (catalogs[active.id] ?? null) : null;

  return {
    settings,
    active,
    catalog,
    loading,
    error,
    load: async () => {
      if (active) await fetchInto(active, catalog !== null);
    },
    setActive: (id) => {
      if (!settings) return;
      const next = { ...settings, activeId: id };
      // Refused (private browsing): the change lasts the page's time.
      catalogSettingsStore.write(next).catch(() => {});
      setSettings(next);
      setError(null);
    },
    update: (next, reload) => {
      const removed = settings?.sources.filter((s) => !next.sources.some((n) => n.id === s.id)) ?? [];
      for (const s of removed) forgetCachedCatalog(s.id);
      if (reload) forgetCachedCatalog(reload);
      // Refused (private browsing): the change lasts the page's time.
      catalogSettingsStore.write(next).catch(() => {});
      setSettings(next);
      setError(null);
      setCatalogs((c) => {
        const out = { ...c };
        for (const s of removed) delete out[s.id];
        if (reload) out[reload] = null;
        return out;
      });
      const source = reload ? next.sources.find((s) => s.id === reload) : undefined;
      if (source) void fetchInto(source, false);
    },
  };
}
