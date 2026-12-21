import { useState, useEffect, useId } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { protocolTemplate, summaryNav, templateCompletion, templateNav, type NavSection, protocolFieldValues } from "@/lib/study-designer/protocol-template";
import { LUCIDE_ICONS } from "./icons";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarMenuList, sidebarItemClass } from "@/components/layout/sidebar-parts";
import { projectDisplayName } from "@/lib/study-designer/project-names";

const ADVANCED_MODE_KEY = "linkr-sd-advanced-mode";
/** The section groups the user folded, as a JSON array of group ids. */
const CLOSED_GROUPS_KEY = "linkr-sd-sidebar-closed-groups";

function readClosedGroups(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOSED_GROUPS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The open protocol's navigation, laid out as Linkr's project sidebar: back to the
 * protocols, the Simple / Advanced switch, the protocol's name (its acronym, else its
 * title), as Linkr heads a project's menu with the project, then the sections in the
 * same rows as the site's pages, grouped by stage as the protocol's template says
 * (`protocol-template.ts`; the default: study, population and data, analysis, conduct,
 * outputs). Each group has a hue, on its label's dot and
 * its sections' icons. As Linkr's collapsible menu entries, a group's label folds and
 * unfolds it (a chevron turned down when open); all are open by default, and the folded
 * ones are remembered in the browser. Its actions are in the header's chip (`StudyDesignerHeader`).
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
  const { state, dispatch, t, locale, activeProject } = useStudyDesigner();
  const toDoId = useId();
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

  const [closedGroups, setClosedGroups] = useState<string[]>(readClosedGroups);
  const toggleGroup = (id: string) =>
    setClosedGroups((prev) => {
      const next = prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id];
      try {
        localStorage.setItem(CLOSED_GROUPS_KEY, JSON.stringify(next));
      } catch {
        // Site data blocked: the groups stay as they are until the page is left.
      }
      return next;
    });

  const template = protocolTemplate(activeProject);
  // A template without the Simple / Advanced option shows every page, and no switch.
  const modes = template.options?.modes ?? false;
  const groups = templateNav(template, t, locale, !modes || advancedMode);
  // The template's own pages with something left to do (a call's required fields, its limits).
  const toDo = new Map(templateCompletion(template, activeProject ? protocolFieldValues(template, activeProject) : undefined).map(({ page, completion }) => [page.id, completion.problems.length]));

  const sectionItem = (section: NavSection, color: string) => {
    const isActive = state.activeSectionId === section.id;
    const Icon = LUCIDE_ICONS[section.icon];
    const label = section.label;
    const pending = !collapsed && (toDo.get(section.id) ?? 0) > 0;
    const button = (
      <button
        type="button"
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        aria-describedby={pending ? `${toDoId}-${section.id}` : undefined}
        onClick={() => {
          dispatch({ type: "SET_ACTIVE_SECTION", sectionId: section.id });
          onNavigate?.();
        }}
        className={sidebarItemClass(isActive, collapsed)}
      >
        {Icon && <Icon className={color} />}
        {!collapsed && <span>{label}</span>}
        {pending && <span aria-hidden className="ml-auto size-1.5 shrink-0 rounded-full bg-amber-500" />}
      </button>
    );
    return (
      <li key={section.id}>
        {/* The dot's meaning, as the button's description (its name stays the page's). */}
        {pending && <span id={`${toDoId}-${section.id}`} hidden>{t("sd.fields.pageToDo").replace("{n}", String(toDo.get(section.id)))}</span>}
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
            {modes && (
              <div className="mt-1 flex justify-center px-2">
                <div className="inline-flex rounded-md bg-muted/60 p-0.5">
                  {modeButton(false, t("sd.sidebar.simpleMode"))}
                  {modeButton(true, t("sd.sidebar.advancedMode"))}
                </div>
              </div>
            )}
          </>
        )}

        <nav aria-label={t("sd.nav.menu")} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 scrollbar-none">
          {!collapsed && (
            <div title={projectName} className="flex h-8 shrink-0 items-center px-2 text-sm font-semibold text-sidebar-foreground">
              <span className="truncate">{projectName || t("sd.nav.menu")}</span>
            </div>
          )}
          {/* The Summary, every protocol's, above its template's groups. */}
          <div className={cn(collapsed ? "mb-2 border-b border-sidebar-border pb-2" : "mb-2")}>
            <SidebarMenuList rail={collapsed}>{sectionItem(summaryNav(t), summaryNav(t).hue.text)}</SidebarMenuList>
          </div>
          {groups.map((group, gi) => {
            // The rail has no labels to fold with: every section shows there.
            const open = collapsed || !closedGroups.includes(group.id);
            const listId = `sd-nav-group-${group.id}`;
            return (
              <div key={group.id} role="group" aria-label={group.label} className={cn(gi > 0 && (collapsed ? "mt-2 border-t border-sidebar-border pt-2" : "mt-2"))}>
                {!collapsed && (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggleGroup(group.id)}
                    className="flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[13px] font-medium text-sidebar-foreground/80 outline-hidden ring-sidebar-ring transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2"
                  >
                    <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", group.hue.dot)} />
                    <span className="truncate">{group.label}</span>
                    <ChevronRight aria-hidden size={14} className={cn("ml-auto shrink-0 transition-transform", open && "rotate-90")} />
                  </button>
                )}
                {open && (
                  <div id={listId}>
                    <SidebarMenuList rail={collapsed}>
                      {group.sections.map((section) => sectionItem(section, group.hue.text))}
                    </SidebarMenuList>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </TooltipProvider>
  );
}
