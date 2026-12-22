import type { StudyDesignerAction, StudyDesignerState, StudyProtocol } from "./types";
import { firstSection } from "./protocol-template";
import { copyAcronym } from "./project-names";
import { applyRoute } from "./routes";
import { generateId } from "./defaults";
import { mergeStoredProtocols } from "./tab-sync";
import { withStatusHistory } from "./protocol-statuses";
import { statusAuthor } from "./status-author";

/**
 * The protocol app's reducer, on the protocols as stored (the context runs it through
 * `reduceInLanguage`, `protocol-texts.ts`, for a page in one language). Pure but for the clock
 * and, when a status changes, who changes it (`statusAuthor`), for the status's history.
 */
export function studyDesignerReducer(
  state: StudyDesignerState,
  action: StudyDesignerAction,
): StudyDesignerState {
  switch (action.type) {
    case "SET_ACTIVE_PROJECT":
      // A protocol opens on its Summary, as a Linkr project does.
      return { ...state, activeProjectId: action.projectId, activeSectionId: firstSection(), view: "editor" };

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
        activeSectionId: firstSection(),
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

    case "UPDATE_SECTION": {
      const at = new Date().toISOString();
      return {
        ...state,
        projects: state.projects.map((p) => {
          if (p.id !== action.projectId) return p;
          const next = { ...p, [action.section]: action.data, updatedAt: at } as StudyProtocol;
          return action.section === "generalInfo" ? withStatusHistory(p, next, at, statusAuthor()) : next;
        }),
      };
    }

    case "REPLACE_PROJECT":
      return {
        ...state,
        projects: state.projects.map((p) => (p.id === action.project.id ? withStatusHistory(p, action.project, new Date().toISOString(), statusAuthor()) : p)),
      };

    case "IMPORT_PROJECTS":
      if (action.replace) {
        const first = action.projects[0];
        return {
          ...state,
          projects: action.projects,
          activeProjectId: first?.id || null,
          activeSectionId: firstSection(),
        };
      }
      return {
        ...state,
        projects: [...state.projects, ...action.projects],
      };

    case "TOGGLE_EDIT_MODE":
      return { ...state, editMode: !state.editMode };

    case "LOAD_STATE":
      return action.state;

    case "MERGE_STORED": {
      const projects = mergeStoredProtocols(state.projects, action.base, action.theirs);
      if (projects === state.projects) return state;
      // The protocol open here was deleted there: back to the dashboard.
      const open = projects.some((p) => p.id === state.activeProjectId);
      return { ...state, projects, ...(open ? {} : { activeProjectId: null, view: "dashboard" as const }) };
    }

    default:
      return state;
  }
}
