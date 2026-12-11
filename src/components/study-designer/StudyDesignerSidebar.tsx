import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { SECTION_GROUPS, SECTIONS } from "@/lib/study-designer/sections-config";
import { LUCIDE_ICONS } from "./icons";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarGroupLabel, SidebarMenuList, sidebarItemClass } from "@/components/layout/sidebar-parts";
import type { SectionNavItem } from "@/lib/study-designer/types";
import { projectDisplayName } from "@/lib/study-designer/project-names";

const ADVANCED_MODE_KEY = "linkr-sd-advanced-mode";

/**
 * The open protocol's navigation, laid out as Linkr's project sidebar: back to the
 * protocols, the Simple / Advanced switch, the protocol's name (its acronym, else its
 * title), as Linkr heads a project's menu with the project, then the sections in the
 * same rows as the site's pages, grouped by stage (`SECTION_GROUPS`: study, population
 * and data, analysis, conduct, outputs). Each group has a hue, on its label's dot and
 * its sections' icons. Its actions are in the header's chip (`StudyDesignerHeader`).
 * The switch sits halfway between the back link and the name.
 *
 * `collapsed` is the icon-only rail the desktop sidebar becomes when dragged narrow:
 * each entry keeps its icon, and its label moves to a tooltip. The back link, the
 * mode switch and the label are hidden there (no icon form, as in Linkr); the
 * sections shown still follow the mode.
 */
export default function StudyDesignerSidebar({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { state, dispatch, t, activeProject } = useStudyDesigner();
  const projectName = activeProject ? projectDisplayName(activeProject, t("sd.project.untitled")) : "";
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

  const groups = SECTION_GROUPS.map((g) => ({ ...g, sections: visibleSections.filter((s) => s.group === g.id) })).filter((g) => g.sections.length);

  const sectionItem = (section: SectionNavItem, color: string) => {
    const isActive = state.activeSectionId === section.id;
    const Icon = LUCIDE_ICONS[section.icon];
    const label = t(section.labelKey);
    const button = (
      <button
        type="button"
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        onClick={() => {
          dispatch({ type: "SET_ACTIVE_SECTION", sectionId: section.id });
          onNavigate?.();
        }}
        className={sidebarItemClass(isActive, collapsed)}
      >
        {Icon && <Icon className={color} />}
        {!collapsed && <span>{label}</span>}
      </button>
    );
    return (
      <li key={section.id}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ) : (
          button
        )}
      </li>
    );
  };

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
      <div className="flex min-h-0 w-full flex-1 flex-col">
        {!collapsed && (
          <>
            {/* Linkr's "back to projects" link, above the project's menu. */}
            <div className="mx-2 mb-1">
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "SET_VIEW", view: "dashboard" });
                  onNavigate?.();
                }}
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              >
                <ArrowLeft size={12} />
                {t("sd.dashboard.backToDashboard")}
              </button>
            </div>
            {/* As far below the back link's text as above the label's text. */}
            <div className="mt-1 flex justify-center px-2">
              <div className="inline-flex rounded-md bg-muted/60 p-0.5">
                {modeButton(false, t("sd.sidebar.simpleMode"))}
                {modeButton(true, t("sd.sidebar.advancedMode"))}
              </div>
            </div>
          </>
        )}

        <nav aria-label={t("sd.nav.menu")} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 scrollbar-none">
          {!collapsed && (
            <div title={projectName} className="flex h-8 shrink-0 items-center px-2 text-sm font-semibold text-sidebar-foreground">
              <span className="truncate">{projectName || t("sd.nav.menu")}</span>
            </div>
          )}
          {groups.map((group, gi) => (
            <div key={group.id} role="group" aria-label={t(group.labelKey)} className={cn(gi > 0 && (collapsed ? "mt-2 border-t border-sidebar-border pt-2" : "mt-2"))}>
              {!collapsed && (
                <SidebarGroupLabel>
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className={cn("size-1.5 rounded-full", group.dot)} />
                    {t(group.labelKey)}
                  </span>
                </SidebarGroupLabel>
              )}
              <SidebarMenuList rail={collapsed}>
                {group.sections.map((section) => sectionItem(section, group.color))}
              </SidebarMenuList>
            </div>
          ))}
        </nav>
      </div>
    </TooltipProvider>
  );
}
