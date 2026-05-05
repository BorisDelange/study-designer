import { useState, useRef, useEffect } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import {
  ChevronDown,
  Copy,
  Trash2,
} from "lucide-react";

export default function ProjectSelector() {
  const { state, dispatch, activeProject, t } = useStudyDesigner();
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const displayName =
    activeProject?.generalInfo?.acronym || activeProject?.name || t("sd.project.untitled");
  const fullName =
    activeProject?.generalInfo?.title || activeProject?.name || "";

  function handleDuplicate() {
    if (activeProject) {
      dispatch({ type: "DUPLICATE_PROJECT", projectId: activeProject.id });
    }
    setOpen(false);
  }

  function handleDelete() {
    if (activeProject && confirm(t("sd.project.deleteConfirm"))) {
      dispatch({ type: "DELETE_PROJECT", projectId: activeProject.id });
    }
    setOpen(false);
  }

  return (
    <div ref={dropdownRef} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="group/sel flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors relative"
        title={fullName ? `${displayName}\n${fullName}` : displayName}
      >
        <span className="truncate flex-1 text-left">{displayName}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-md border border-border bg-popover shadow-md">
          {/* Project list */}
          <div className="max-h-48 overflow-y-auto py-1">
            {state.projects.map((project) => (
              <button
                key={project.id}
                onClick={() => {
                  dispatch({
                    type: "SET_ACTIVE_PROJECT",
                    projectId: project.id,
                  });
                  setOpen(false);
                }}
                className={`flex w-full items-center px-3 py-1.5 text-sm transition-colors ${
                  project.id === state.activeProjectId
                    ? "bg-violet-50 dark:bg-violet-950/30 text-violet-600 dark:text-violet-400 font-medium"
                    : "text-foreground hover:bg-accent"
                }`}
                title={project.generalInfo?.title || project.name || ""}
              >
                <span className="truncate">
                  {project.generalInfo?.acronym || project.name || t("sd.project.untitled")}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-border py-1">
            <button
              onClick={handleDuplicate}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Copy className="h-3.5 w-3.5" />
              {t("sd.project.duplicate")}
            </button>
            <button
              onClick={handleDelete}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("sd.project.delete")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
