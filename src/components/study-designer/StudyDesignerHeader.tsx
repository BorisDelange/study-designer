import { ArrowLeft, Check, ClipboardList, Eye, Menu, MoreHorizontal, Pencil } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectMenu from "./ProjectMenu";
import { cn } from "@/lib/utils";
import { SECTIONS, sectionGroup } from "@/lib/study-designer/sections-config";
import { projectDisplayName as displayName } from "@/lib/study-designer/project-names";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { LUCIDE_ICONS } from "./icons";

/**
 * The open protocol's part of the page header (rendered into the header's slot,
 * Linkr's layout): back to the protocols, the protocol's name as a chip that opens
 * its actions menu (edit, duplicate, backup, delete), the section, then the
 * read / edit switch and the save state.
 */
export default function StudyDesignerHeader({ onToggleMobile }: { onToggleMobile?: () => void }) {
  const { state, dispatch, t, activeProject } = useStudyDesigner();

  const currentSection = SECTIONS.find((s) => s.id === state.activeSectionId);
  const SectionIcon = currentSection ? LUCIDE_ICONS[currentSection.icon] : null;
  const name = activeProject ? displayName(activeProject, t("sd.project.untitled")) : "";

  return (
    <>
      {/* Small screens: the protocol's sections (with the way back), in place of the site's menu, hidden by global.css. */}
      <button
        type="button"
        onClick={onToggleMobile}
        aria-label={t("sd.nav.menu")}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
      >
        <Menu size={16} />
      </button>

      <button
        type="button"
        onClick={() => dispatch({ type: "SET_VIEW", view: "dashboard" })}
        className="hidden size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:flex"
        title={t("sd.dashboard.backToDashboard")}
        aria-label={t("sd.dashboard.backToDashboard")}
      >
        <ArrowLeft size={15} />
      </button>

      {activeProject && (
        <>
          <ProjectMenu
            project={activeProject}
            align="start"
            isOpen
            trigger={
              // Linkr's header entity chip (HeaderEntityBadge): grey, the name, then "…".
              <Badge
                variant="outline"
                asChild
                className="min-w-0 max-w-48 shrink translate-y-px cursor-pointer justify-start gap-1 border-border bg-muted py-0 text-xs text-foreground/80 transition-colors hover:bg-foreground/10 data-[state=open]:bg-foreground/10"
              >
                <button type="button" aria-label={t("sd.project.menuLabel").replace("{name}", name)}>
                  <ClipboardList size={10} className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">{name}</span>
                  <MoreHorizontal size={12} className="shrink-0 text-muted-foreground" />
                </button>
              </Badge>
            }
          />
          <Separator orientation="vertical" className="hidden !h-4 sm:block" />
        </>
      )}

      {/* Phones: the section is the page's own title; the room goes to the chip. */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 max-sm:invisible">
        {SectionIcon && <SectionIcon className={cn("size-3.5 shrink-0", sectionGroup(state.activeSectionId)?.color)} />}
        <h1 className="truncate text-[13px] font-medium text-foreground">{currentSection ? t(currentSection.labelKey) : ""}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => dispatch({ type: "TOGGLE_EDIT_MODE" })}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
            state.editMode
              ? "bg-violet-50 text-violet-600 dark:bg-violet-950/30 dark:text-violet-400"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
          title={state.editMode ? t("sd.viewMode") : t("sd.editMode")}
        >
          {state.editMode ? <Eye className="size-3" /> : <Pencil className="size-3" />}
          <span className="hidden sm:inline">{state.editMode ? t("sd.view") : t("sd.edit")}</span>
        </button>

        <span className="hidden items-center gap-1 text-xs text-muted-foreground md:inline-flex">
          <Check className="size-3" />
          {t("sd.saved")}
        </span>
      </div>
    </>
  );
}
