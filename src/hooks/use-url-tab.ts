import { useCallback, useEffect, useState } from "react";
import { navigate, useLocation } from "./use-location";
import { resolveTab, restorableTab } from "./url-tab";

/*
 * Adapted from Linkr: apps/web/src/hooks/use-url-tab.ts. Same behaviour; it reads and
 * writes `?tab=` through `use-location` instead of react-router, and drops the
 * `pathname` option, which this app has no use for.
 */

/**
 * Active tab held in the URL (`?tab=`), so a tab is shareable, bookmarkable and
 * survives reload / browser Back. The default tab writes no param, keeping the
 * canonical URL clean.
 *
 * Landing on the page with no `?tab=` reopens the tab last left on for that key,
 * instead of always snapping back to the default. An explicit `?tab=` still wins, so
 * deep links keep working. The last tab is remembered in memory, not localStorage.
 */
const lastTabByKey = new Map<string, string>();

/** Opens a page on a given tab the next time it shows with no `?tab=`: a link to "the Variables tab" of another section. */
export function presetTab(key: string, tab: string): void {
  lastTabByKey.set(key, tab);
}

export function useUrlTab<T extends string>(options: {
  /** What the memory is scoped to, e.g. `objectives:${projectId}`. */
  key: string;
  tabs: readonly T[];
  defaultTab: T;
}): [T, (tab: T) => void] {
  const { key, tabs, defaultTab } = options;
  const location = useLocation();
  const search = location.includes("?") ? location.slice(location.indexOf("?")) : "";

  const [restored] = useState<T | null>(() => restorableTab(lastTabByKey.get(key), tabs, defaultTab));
  const [restorePending, setRestorePending] = useState(restored !== null);

  const { activeTab } = resolveTab<T>({
    fromUrl: new URLSearchParams(search).get("tab"),
    tabs,
    defaultTab,
    restored,
    restorePending,
  });

  const setActiveTab = useCallback(
    (tab: T) => {
      setRestorePending(false);
      lastTabByKey.set(key, tab);
      const params = new URLSearchParams(window.location.search);
      if (tab === defaultTab) params.delete("tab");
      else params.set("tab", tab);
      const query = params.toString();
      navigate(`${window.location.pathname}${query ? `?${query}` : ""}`, { replace: true });
    },
    [key, defaultTab],
  );

  useEffect(() => {
    lastTabByKey.set(key, activeTab);
  }, [key, activeTab]);

  return [activeTab, setActiveTab];
}
