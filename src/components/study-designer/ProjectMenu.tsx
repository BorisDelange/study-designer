import { useState } from "react";
import { ChevronDown, ClipboardList, Copy, Pencil, Trash2 } from "lucide-react";
import { stampAuthored } from "@/lib/user-profile";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectEditDialog from "./ProjectEditDialog";
import ConfirmDialog from "./ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { projectDisplayName } from "@/lib/study-designer/project-names";
import { cn } from "@/lib/utils";

/**
 * The open protocol's name at the top of the sidebar, and the menu of what can be
 * done to it as a whole: edit its name and description, duplicate it, delete it.
 * Switching protocol goes through the dashboard (the back arrow in the header).
 *
 * `collapsed` is the icon-only sidebar: the name becomes an icon with a tooltip.
 */
export default function ProjectMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { activeProject, dispatch, t } = useStudyDesigner();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  if (!activeProject) return null;

  const name = projectDisplayName(activeProject, t("sd.project.untitled"));
  const title = activeProject.generalInfo?.title;

  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        data-testid="project-menu"
        aria-label={collapsed ? name : undefined}
        className={cn(
          "group flex items-center rounded-md text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent",
          collapsed ? "size-9 justify-center" : "w-full gap-2.5 px-2 py-1.5",
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
          <ClipboardList size={16} className="text-violet-600 dark:text-violet-400" />
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-foreground">{name}</span>
              {title && title !== name && <span className="block truncate text-xs text-muted-foreground">{title}</span>}
            </span>
            <ChevronDown size={16} className="shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </>
        )}
      </button>
    </DropdownMenuTrigger>
  );

  return (
    <>
      <DropdownMenu>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{trigger}</TooltipTrigger>
            <TooltipContent side="right">{name}</TooltipContent>
          </Tooltip>
        ) : (
          trigger
        )}
        <DropdownMenuContent align="start" side={collapsed ? "right" : "bottom"} className="min-w-52">
          <DropdownMenuItem onClick={() => setEditOpen(true)}>
            <Pencil size={14} />
            {t("sd.project.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => dispatch({ type: "DUPLICATE_PROJECT", projectId: activeProject.id, copyLabel: t("sd.project.copyLabel"), authored: stampAuthored(), open: true })}>
            <Copy size={14} />
            {t("sd.project.duplicate")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={14} />
            {t("sd.project.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ProjectEditDialog project={activeProject} open={editOpen} onOpenChange={setEditOpen} />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          dispatch({ type: "DELETE_PROJECT", projectId: activeProject.id });
          dispatch({ type: "SET_VIEW", view: "dashboard" });
        }}
        title={t("sd.project.delete")}
        message={t("sd.dashboard.deleteConfirm")}
        confirmLabel={t("sd.project.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </>
  );
}
