import { uiLabel } from "@/lib/ui-labels";
import { createContext, useContext, useReducer, useEffect, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { StudyDesignerState, StudyDesignerAction, StudyProtocol } from "@/lib/study-designer/types";
import { downloadFile, mayOverwriteStored, type StateLoad } from "@/lib/study-designer/persistence";
import { protocolStore } from "@/lib/study-designer/storage/protocol-store";
import { setOpenProtocol } from "@/lib/study-designer/storage/server-protocols";
import { releasedAttachmentIds } from "@/lib/study-designer/attachments";
import { firstSection } from "@/lib/study-designer/protocol-template";
import { attachmentFileStore } from "@/lib/study-designer/attachment-store";
import { applyRoute, localeBase, parseRoute, pathForState, takeRedirectedPath, type Route } from "@/lib/study-designer/routes";
import { navigate } from "@/hooks/use-location";
import { reduceInLanguage, stateInLanguage } from "@/lib/study-designer/protocol-texts";
import { studyDesignerReducer } from "@/lib/study-designer/app-reducer";

/** What the page says about this browser's storage (`StudyDesignerAppNotices`). */
export interface StorageStatus {
  /** The stored state was not read whole, or a later Study Designer wrote it; null once dismissed. */
  load: Pick<StateLoad, "source" | "skipped" | "keptAside"> & { newer: boolean } | null;
  /** The last save was refused (quota, private browsing): retried on the next change. */
  saveFailed: boolean;
  /** Nothing is saved: the stored value could neither be read nor copied aside, and no copy was downloaded yet. */
  savingBlocked: boolean;
  /** Downloads the stored value as it was found; saving may then go on. */
  downloadStoredCopy: () => void;
  dismissLoadNotice: () => void;
}

interface StudyDesignerContextValue {
  state: StudyDesignerState;
  dispatch: React.Dispatch<StudyDesignerAction>;
  activeProject: StudyProtocol | null;
  /**
   * The open protocol as stored, each text in each language (`activeProject` is its view in the
   * page's language): what a backup writes.
   */
  storedProject: StudyProtocol | null;
  t: (key: string) => string;
  /** The page's language (`fr`, `en`): which translation of a label to show. */
  locale: string;
  /** False until the saved protocols are loaded (the first client render). */
  hydrated: boolean;
  /** Absent outside the protocol app (a preview). */
  storage?: StorageStatus;
}

const StudyDesignerContext =
  createContext<StudyDesignerContextValue | null>(null);

/** The route of an address; one that cannot be read opens the dashboard. */
function safeRoute(pathname: string, base: string): Route {
  try {
    return parseRoute(pathname, base);
  } catch {
    return { view: "dashboard" };
  }
}

/** A dated name for a downloaded copy of the stored data. */
const storedCopyName = () => `study-designer-stored-data-${new Date().toISOString().slice(0, 10)}.json`;

export function StudyDesignerProvider({
  children,
  labels,
  locale,
}: {
  children: ReactNode;
  labels: Record<string, string>;
  locale: string;
}) {
  const base = localeBase(locale);
  // The protocols as stored, each text in each language; the page shows and edits them in its
  // own (`protocol-texts.ts`): `state` is their view, and an edit is written in that language.
  const reducer = useCallback((s: StudyDesignerState, a: StudyDesignerAction) => reduceInLanguage(studyDesignerReducer, s, a, locale), [locale]);
  // Start with empty state (matches SSR), then hydrate from localStorage
  const [stored, dispatch] = useReducer(reducer, {
    projects: [],
    activeProjectId: null,
    activeSectionId: "summary",
    sidebarCollapsed: false,
    view: "dashboard",
    editMode: false,
  });
  const [hydrated, setHydrated] = useState(false);
  const state = useMemo(() => stateInLanguage(stored, locale), [stored, locale]);

  const [loadNotice, setLoadNotice] = useState<StorageStatus["load"]>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [savingBlocked, setSavingBlocked] = useState(false);
  // The stored value as found, when it was not read whole: what the user may download.
  const foundRaw = useRef<string | undefined>(undefined);
  // The protocols loaded from a value that could not be read: not saved until the user changes something.
  const unsavedFallback = useRef<StudyProtocol[] | null>(null);
  // The stored protocols as this tab last read or wrote them: the base of a merge with another tab.
  const syncBase = useRef<StudyProtocol[]>([]);

  // Load the stored protocols after mount (client-only) and open what the URL names (see
  // routes.ts). Whatever fails, the app hydrates.
  useEffect(() => {
    try {
      // Arriving through the 404 page: put the protocol URL back in the address bar.
      const redirected = takeRedirectedPath(window.location.search);
      if (redirected) window.history.replaceState(null, "", redirected);
    } catch {
      // An address that cannot be read: the one the browser shows stays.
    }
    let cancelled = false;
    void loadStored().then((load) => {
      if (!cancelled) hydrate(load);
    });
    return () => {
      cancelled = true;
    };
  }, [base]);

  /** The stored protocols, or, when they cannot be read at all, none and the stored data as found. */
  async function loadStored(): Promise<StateLoad> {
    try {
      return await protocolStore.load();
    } catch {
      const raw = (await protocolStore.storedText().catch(() => null)) ?? undefined;
      return { state: { projects: [], activeProjectId: null, activeSectionId: "summary", sidebarCollapsed: false, view: "dashboard", editMode: false }, source: "unreadable", skipped: 0, keptAside: null, raw };
    }
  }

  function hydrate(load: StateLoad) {
    foundRaw.current = load.raw;
    syncBase.current = load.state.projects;
    if (load.source === "unreadable") unsavedFallback.current = load.state.projects;
    if (!mayOverwriteStored(load)) setSavingBlocked(true);
    if (load.raw !== undefined) setLoadNotice({ source: load.source, skipped: load.skipped, keptAside: load.keptAside, newer: load.source === "stored" && !load.skipped });
    dispatch({ type: "LOAD_STATE", state: applyRoute(load.state, safeRoute(window.location.pathname, base)) });
    setHydrated(true);
  }

  // The URL follows the state: a page change adds a Back step; the first sync only
  // corrects the address (a protocol not found, a section left out).
  const firstSync = useRef(true);
  useEffect(() => {
    if (!hydrated) return;
    const path = pathForState(state, base);
    if (path !== window.location.pathname) {
      navigate(firstSync.current ? path + window.location.search : path, { replace: firstSync.current });
    }
    firstSync.current = false;
  }, [hydrated, base, state.view, state.activeProjectId, state.activeSectionId, state.projects]);

  // Back and Forward.
  useEffect(() => {
    const onPop = () => dispatch({ type: "APPLY_ROUTE", route: safeRoute(window.location.pathname, base) });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [base]);

  // Auto-save (skip until hydrated to avoid overwriting with initial state).
  // Never over a stored value that could not be read and was not kept (`savingBlocked`), nor
  // the empty state shown for an unreadable one until the user changes something. A refused
  // save is said, and tried again on the next change.
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The save the debounce still holds: made at once when the page closes (another page of the
  // site opens in its place, docs/planning/single-page-app-plan.md), as on `pagehide`.
  const pendingSave = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      clearTimeout(saveTimeoutRef.current);
      pendingSave.current?.();
    },
    [],
  );
  useEffect(() => {
    if (!hydrated || savingBlocked) return;
    if (unsavedFallback.current === stored.projects) return;
    unsavedFallback.current = null;
    const save = () => {
      pendingSave.current = null;
      protocolStore.save(stored).then(
        () => {
          syncBase.current = stored.projects;
          setSaveFailed(false);
        },
        (err: unknown) => {
          console.warn("Failed to save study designer state:", err);
          setSaveFailed(true);
        },
      );
    };
    clearTimeout(saveTimeoutRef.current);
    pendingSave.current = save;
    saveTimeoutRef.current = setTimeout(save, 300);
    // A reload or a closed tab inside the debounce window would otherwise lose the last edit.
    const flush = () => {
      clearTimeout(saveTimeoutRef.current);
      save();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(saveTimeoutRef.current);
      window.removeEventListener("pagehide", flush);
    };
  }, [stored, hydrated, savingBlocked]);

  // Saved elsewhere (another tab): those protocols are merged into this tab's (`tab-sync.ts`), so
  // that the next save here does not erase their edits. A reset of the protocols there removes them.
  useEffect(() => {
    if (!hydrated) return;
    return protocolStore.watch((theirs) => {
      dispatch({ type: "MERGE_STORED", theirs, base: syncBase.current });
      syncBase.current = theirs;
      // What this tab could not read is no longer stored: nothing left to protect.
      setSavingBlocked(false);
    });
  }, [hydrated]);

  // The protocol open here, for the server to say who else has it open (server mode).
  useEffect(() => {
    setOpenProtocol(state.view === "editor" ? state.activeProjectId : null);
  }, [state.view, state.activeProjectId]);

  // An attachment's bytes go once no protocol holds it: the attachment or its protocol
  // deleted, a protocol replaced by an import. A duplicate shares its source's.
  const heldProjects = useRef<StudyProtocol[] | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const before = heldProjects.current;
    heldProjects.current = stored.projects;
    if (!before) return;
    const released = releasedAttachmentIds(before, stored.projects);
    if (released.length) attachmentFileStore.remove(released).catch(() => {});
  }, [hydrated, stored.projects]);

  const t = useCallback((key: string) => labels[key] || key, [labels]);

  const downloadStoredCopy = useCallback(() => {
    if (foundRaw.current === undefined) return;
    downloadFile(foundRaw.current, storedCopyName(), "application/json");
    setSavingBlocked(false);
  }, []);
  const dismissLoadNotice = useCallback(() => setLoadNotice(null), []);
  const storage = useMemo<StorageStatus>(
    () => ({ load: loadNotice, saveFailed, savingBlocked, downloadStoredCopy, dismissLoadNotice }),
    [loadNotice, saveFailed, savingBlocked, downloadStoredCopy, dismissLoadNotice],
  );

  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) || null;
  const storedProject = stored.projects.find((p) => p.id === stored.activeProjectId) ?? null;

  return (
    <StudyDesignerContext.Provider
      value={{ state, dispatch, activeProject, storedProject, t, locale, hydrated, storage }}
    >
      {children}
    </StudyDesignerContext.Provider>
  );
}

/**
 * A protocol shown outside the app, held in memory only: the template editor previews the
 * app's blocks with it (the example study), read only. Nothing is saved, the address is left
 * alone, a change stays in this preview.
 */
export function StudyDesignerPreviewProvider({ protocol, t, locale, editMode = false, children }: { protocol: StudyProtocol; t: (key: string) => string; locale: string; editMode?: boolean; children: ReactNode }) {
  const [state, dispatch] = useReducer(studyDesignerReducer, {
    projects: [protocol],
    activeProjectId: protocol.id,
    activeSectionId: firstSection(),
    sidebarCollapsed: false,
    view: "editor",
    editMode,
  });
  const activeProject = state.projects.find((p) => p.id === state.activeProjectId) ?? null;
  return <StudyDesignerContext.Provider value={{ state, dispatch, activeProject, storedProject: activeProject, t, locale, hydrated: true }}>{children}</StudyDesignerContext.Provider>;
}

/**
 * The label function, inside the protocol app or out of it: shared components
 * (fields, info icons) also serve the templates and author pages, which have no
 * StudyDesignerProvider. Outside the app they read the page's language.
 */
export function useLabels(): (key: string) => string {
  return useContext(StudyDesignerContext)?.t ?? uiLabel;
}

/** The page's language, inside the protocol app or out of it (the document's `lang`). */
export function useLocale(): string {
  const ctx = useContext(StudyDesignerContext);
  if (ctx) return ctx.locale;
  return typeof document !== "undefined" && document.documentElement.lang.startsWith("en") ? "en" : "fr";
}

export function useStudyDesigner() {
  const ctx = useContext(StudyDesignerContext);
  if (!ctx)
    throw new Error(
      "useStudyDesigner must be used within StudyDesignerProvider",
    );
  return ctx;
}
