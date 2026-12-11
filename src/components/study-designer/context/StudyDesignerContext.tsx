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
      const dup: StudyProtocol = {
        ...copy,
        id: generateId(),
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
}

const StudyDesignerContext =
  createContext<StudyDesignerContextValue | null>(null);

export function StudyDesignerProvider({
  children,
  labels,
}: {
  children: ReactNode;
  labels: Record<string, string>;
}) {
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
  useEffect(() => {
    const persisted = loadState();
    dispatch({ type: "LOAD_STATE", state: persisted });
    setHydrated(true);
  }, []);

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
      value={{ state, dispatch, activeProject, t }}
    >
      {children}
    </StudyDesignerContext.Provider>
  );
}

export function useStudyDesigner() {
  const ctx = useContext(StudyDesignerContext);
  if (!ctx)
    throw new Error(
      "useStudyDesigner must be used within StudyDesignerProvider",
    );
  return ctx;
}
