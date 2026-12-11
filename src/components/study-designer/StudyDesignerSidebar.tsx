import { useState, useEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { SECTIONS } from "@/lib/study-designer/sections-config";
import { LUCIDE_ICONS } from "./icons";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import ProjectMenu from "./ProjectMenu";

const ADVANCED_MODE_KEY = "linkr-sd-advanced-mode";

/**
 * The protocol's navigation: its name and menu, the Simple / Advanced switch, and
 * one entry per section.
 *
 * `collapsed` is the icon-only rail the desktop sidebar becomes when dragged narrow:
 * each entry keeps its icon, and its label moves to a tooltip. The mode switch is
 * hidden there (it has no icon form); the sections shown still follow it.
 * `onToggleCollapsed` adds the button that collapses or expands the rail, the
 * keyboard-reachable twin of dragging the edge.
 */
export default function StudyDesignerSidebar({
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const { state, dispatch, t } = useStudyDesigner();
  const [advancedMode, setAdvancedMode] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(ADVANCED_MODE_KEY) === "true";
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem(ADVANCED_MODE_KEY, String(advancedMode));
  }, [advancedMode]);

  const visibleSections = advancedMode
    ? SECTIONS
    : SECTIONS.filter((s) => s.mode !== "advanced");

  const modeButton = (advanced: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={advancedMode === advanced}
      onClick={() => setAdvancedMode(advanced)}
      className={cn(
        "rounded px-3 py-1 text-xs font-medium transition-colors",
        advancedMode === advanced
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <nav className={cn("flex h-full w-full flex-col py-3", collapsed ? "items-center px-2" : "px-3")}>
        <ProjectMenu collapsed={collapsed} />

        <div className={cn("my-3 border-t border-border", collapsed ? "w-8" : "w-full")} />

        {!collapsed && (
          <div className="mb-3 flex justify-center">
            <div className="inline-flex rounded-md bg-muted/60 p-0.5">
              {modeButton(false, t("sd.sidebar.simpleMode"))}
              {modeButton(true, t("sd.sidebar.advancedMode"))}
            </div>
          </div>
        )}

        <div className={cn("flex-1 space-y-0.5 overflow-y-auto scrollbar-none", collapsed && "flex flex-col items-center")}>
          {visibleSections.map((section) => {
            const isActive = state.activeSectionId === section.id;
            const Icon = LUCIDE_ICONS[section.icon];
            const label = t(section.labelKey);

            const button = (
              <button
                key={section.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                onClick={() => {
                  dispatch({ type: "SET_ACTIVE_SECTION", sectionId: section.id });
                  onNavigate?.();
                }}
                className={cn(
                  "flex items-center rounded-md transition-colors",
                  collapsed ? "size-9 justify-center" : "w-full gap-2.5 px-2.5 py-2 text-left text-[15px] leading-snug",
                  isActive
                    ? "bg-violet-50 font-medium text-violet-700 dark:bg-violet-950/30 dark:text-violet-300"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {Icon && <Icon className="size-[18px] shrink-0" />}
                {!collapsed && <span className="min-w-0">{label}</span>}
              </button>
            );

            return collapsed ? (
              <Tooltip key={section.id}>
                <TooltipTrigger asChild>{button}</TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            ) : (
              button
            );
          })}
        </div>

        {onToggleCollapsed && (
          <div className={cn("mt-2 flex border-t border-border pt-2", collapsed ? "justify-center" : "justify-end")}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleCollapsed}
                  aria-label={collapsed ? t("sd.sidebar.expand") : t("sd.sidebar.collapse")}
                  className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{collapsed ? t("sd.sidebar.expand") : t("sd.sidebar.collapse")}</TooltipContent>
            </Tooltip>
          </div>
        )}
      </nav>
    </TooltipProvider>
  );
}
