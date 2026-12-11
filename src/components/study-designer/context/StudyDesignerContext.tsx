import { uiLabel } from "@/lib/ui-labels";
import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  StudyDesignerState,
  StudyDesignerAction,
  StudyProtocol,
} from "@/lib/study-designer/types";
import { clearState, downloadFile, exportProjectsJson, loadState, saveState } from "@/lib/study-designer/persistence";
import { STUDY_DESIGNER_EVENTS } from "@/lib/study-designer/app-events";
import { allBackupFileName } from "@/lib/study-designer/backup";
import { copyAcronym } from "@/lib/study-designer/project-names";
import { applyRoute, localeBase, parseRoute, pathForState, takeRedirectedPath } from "@/lib/study-designer/routes";
import { navigate } from "@/hooks/use-location";
import {
  createInitialState,
  generateId,
} from "@/lib/study-designer/defaults";

function studyDesignerReducer(
  state: StudyDesignerState,
  action: StudyDesignerAction,
): StudyDesignerState {
  switch (action.type) {
    case "SET_ACTIVE_PROJECT":
      return { ...state, activeProjectId: action.projectId, view: "editor" };

    case "SET_ACTIVE_SECTION":
      return { ...state, activeSectionId: action.sectionId };

    case "SET_VIEW":
      return { ...state, view: action.view };

    case "APPLY_ROUTE":
      return applyRoute(state, action.route);

    case "TOGGLE_SIDEBAR":
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };

    case "CREATE_PROJECT": {
      return {
        ...state,
        projects: [...state.projects, action.project],
        activeProjectId: action.project.id,
        activeSectionId: "general-info",
        view: "editor",
        editMode: true,
      };
    }

    case "DELETE_PROJECT": {
      const remaining = state.projects.filter(
        (p) => p.id !== action.projectId,
      );
      return {
        ...state,
        projects: remaining,
        activeProjectId: remaining.length > 0
          ? (state.activeProjectId === action.projectId ? remaining[0].id : state.activeProjectId)
          : null,
        view: remaining.length === 0 ? "dashboard" : state.view,
      };
    }

    case "RENAME_PROJECT":
      return {
        ...state,
        projects: state.projects.map((p) =>
          p.id === action.projectId ? { ...p, name: action.name, updatedAt: new Date().toISOString() } : p,
        ),
      };

    case "DUPLICATE_PROJECT": {
      const source = state.projects.find((p) => p.id === action.projectId);
      if (!source) return state;
      const displayLabel =
        source.generalInfo?.acronym || source.generalInfo?.title || source.name || "Protocol";
      const copy: StudyProtocol = JSON.parse(JSON.stringify(source));
      // A copy is a new creation: it is signed by whoever made it, as in Linkr.
      delete copy.createdBy;
      delete copy.createdByDetails;
      const dup: StudyProtocol = {
        ...copy,
        ...action.authored,
        id: generateId(),
        lineageId: generateId(),
        parentLineageId: copy.lineageId,
        name: `${displayLabel} (${action.copyLabel})`,
        generalInfo: { ...copy.generalInfo, acronym: copyAcronym(state.projects, copy.generalInfo?.acronym ?? "", action.copyLabel) },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return {
        ...state,
        projects: [...state.projects, dup],
        ...(action.open ? { activeProjectId: dup.id, view: "editor" as const } : {}),
      };
    }

    case "UPDATE_SECTION":
      return {
        ...state,
        projects: state.projects.map((p) =>
          p.id === action.projectId
            ? {
                ...p,
                [action.section]: action.data,
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
      };

    case "REPLACE_PROJECT":
      return {
        ...state,
        projects: state.projects.map((p) => (p.id === action.project.id ? action.project : p)),
      };

    case "IMPORT_PROJECTS":
      if (action.replace) {
        const first = action.projects[0];
        return {
          ...state,
          projects: action.projects,
          activeProjectId: first?.id || null,
          activeSectionId: "general-info",
        };
      }
      return {
        ...state,
        projects: [...state.projects, ...action.projects],
      };

    case "TOGGLE_EDIT_MODE":
      return { ...state, editMode: !state.editMode };

    case "RESET_ALL":
      return createInitialState();

    case "LOAD_STATE":
      return action.state;

    case "ADD_SCHEMA_PRESET":
      return { ...state, customSchemaPresets: [...state.customSchemaPresets, action.preset] };

    case "UPDATE_SCHEMA_PRESET":
      return {
        ...state,
        customSchemaPresets: state.customSchemaPresets.map((p) =>
          p.id === action.id ? { ...p, label: action.label } : p,
        ),
      };

    case "REPLACE_SCHEMA_PRESET":
      return {
        ...state,
        customSchemaPresets: state.customSchemaPresets.map((p) => (p.id === action.preset.id ? action.preset : p)),
      };

    case "DELETE_SCHEMA_PRESET":
      return {
        ...state,
        customSchemaPresets: state.customSchemaPresets.filter((p) => p.id !== action.id),
      };

    default:
      return state;
  }
}

interface StudyDesignerContextValue {
  state: StudyDesignerState;
  dispatch: React.Dispatch<StudyDesignerAction>;
  activeProject: StudyProtocol | null;
  t: (key: string) => string;
  /** False until the saved protocols are loaded (the first client render). */
  hydrated: boolean;
}

const StudyDesignerContext =
  createContext<StudyDesignerContextValue | null>(null);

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
  // Start with empty state (matches SSR), then hydrate from localStorage
  const [state, dispatch] = useReducer(studyDesignerReducer, {
    projects: [],
    activeProjectId: null,
    activeSectionId: "general-info",
    sidebarCollapsed: false,
    view: "dashboard",
    editMode: false,
    customSchemaPresets: [],
  });
  const [hydrated, setHydrated] = useState(false);

  // Load persisted state from localStorage after mount (client-only)
  // and open what the URL names (see routes.ts).
  useEffect(() => {
    // Arriving through the 404 page: put the protocol URL back in the address bar.
    const redirected = takeRedirectedPath(window.location.search);
    if (redirected) window.history.replaceState(null, "", redirected);
    const persisted = loadState();
    dispatch({ type: "LOAD_STATE", state: applyRoute(persisted, parseRoute(window.location.pathname, base)) });
    setHydrated(true);
  }, [base]);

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
    const onPop = () => dispatch({ type: "APPLY_ROUTE", route: parseRoute(window.location.pathname, base) });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [base]);

  // Auto-save to localStorage (skip until hydrated to avoid overwriting with initial state)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!hydrated) return;
    clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => saveState(state), 300);
    // A reload or a closed tab inside the debounce window would otherwise lose the last edit.
    const flush = () => {
      clearTimeout(saveTimeoutRef.current);
      saveState(state);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(saveTimeoutRef.current);
      window.removeEventListener("pagehide", flush);
    };
  }, [state, hydrated]);

  // Actions sent by the footer's settings menu (see app-events.ts).
  const projectsRef = useRef(state.projects);
  projectsRef.current = state.projects;
  useEffect(() => {
    const backupAll = () =>
      downloadFile(exportProjectsJson(projectsRef.current), allBackupFileName(), "application/json");
    const resetAll = () => {
      clearState();
      dispatch({ type: "RESET_ALL" });
    };
    window.addEventListener(STUDY_DESIGNER_EVENTS.backupAll, backupAll);
    window.addEventListener(STUDY_DESIGNER_EVENTS.resetAll, resetAll);
    return () => {
      window.removeEventListener(STUDY_DESIGNER_EVENTS.backupAll, backupAll);
      window.removeEventListener(STUDY_DESIGNER_EVENTS.resetAll, resetAll);
    };
  }, []);

  const t = useCallback((key: string) => labels[key] || key, [labels]);

  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) || null;

  return (
    <StudyDesignerContext.Provider
      value={{ state, dispatch, activeProject, t, hydrated }}
    >
      {children}
    </StudyDesignerContext.Provider>
  );
}

/**
 * The label function, inside the protocol app or out of it: shared components
 * (fields, info icons) also serve the templates and author pages, which have no
 * StudyDesignerProvider. Outside the app they read the page's language.
 */
export function useLabels(): (key: string) => string {
  return useContext(StudyDesignerContext)?.t ?? uiLabel;
}

export function useStudyDesigner() {
  const ctx = useContext(StudyDesignerContext);
  if (!ctx)
    throw new Error(
      "useStudyDesigner must be used within StudyDesignerProvider",
    );
  return ctx;
}
