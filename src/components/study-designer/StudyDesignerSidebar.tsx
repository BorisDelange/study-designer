import { useState, useEffect } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { SECTIONS } from "@/lib/study-designer/sections-config";
import { LUCIDE_ICONS } from "./icons";
import { cn } from "@/lib/utils";
import ProjectSelector from "./ProjectSelector";

export default function StudyDesignerSidebar({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const { state, dispatch, t } = useStudyDesigner();
  const [advancedMode, setAdvancedMode] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("linkr-sd-advanced-mode") === "true";
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem("linkr-sd-advanced-mode", String(advancedMode));
  }, [advancedMode]);

  const visibleSections = advancedMode
    ? SECTIONS
    : SECTIONS.filter((s) => s.mode !== "advanced");

  return (
    <nav className="flex h-full flex-col py-4 px-3 text-sm">
      <ProjectSelector />

      <div className="my-3 border-t border-border" />

      {/* Simple / Advanced mode toggle */}
      <div className="flex rounded-md bg-muted/50 p-0.5 mb-3">
        <button
          onClick={() => setAdvancedMode(false)}
          className={cn(
            "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
            !advancedMode
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("sd.sidebar.simpleMode")}
        </button>
        <button
          onClick={() => setAdvancedMode(true)}
          className={cn(
            "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
            advancedMode
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("sd.sidebar.advancedMode")}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5 scrollbar-none">
        {visibleSections.map((section) => {
          const isActive = state.activeSectionId === section.id;
          const Icon = LUCIDE_ICONS[section.icon];

          return (
            <button
              key={section.id}
              onClick={() => {
                dispatch({
                  type: "SET_ACTIVE_SECTION",
                  sectionId: section.id,
                });
                onNavigate?.();
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors text-left",
                isActive
                  ? "font-medium text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent",
              )}
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" />}
              <span className="truncate">{t(section.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
