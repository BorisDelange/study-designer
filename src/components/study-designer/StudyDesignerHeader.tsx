import { ArrowLeft, ClipboardList, Eye, Menu, MoreHorizontal, Pencil } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectMenu from "./ProjectMenu";
import { cn } from "@/lib/utils";
import { protocolTemplate, templateSection } from "@/lib/study-designer/protocol-template";
import { projectDisplayName as displayName } from "@/lib/study-designer/project-names";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { LUCIDE_ICONS } from "./icons";
import { useEffect } from "react";
import { Users } from "lucide-react";
import { useServerProtocols } from "@/hooks/use-server-protocols";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** Who else has this protocol open (server mode): their count, their names on hover. */
function PresentBadge({ names, t }: { names: string[]; t: (key: string) => string }) {
  return (
    <TooltipProvider delayDuration={200}>
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" tabIndex={0} className="shrink-0 gap-1 text-[11px]" aria-label={t("sd.presence.label").replace("{names}", names.join(", "))}>
          <Users size={12} />
          {names.length}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {t("sd.presence.label").replace("{names}", names.join(", "))}
      </TooltipContent>
    </Tooltip>
    </TooltipProvider>
  );
}

/**
 * The open protocol's part of the page header (rendered into the header's slot,
 * Linkr's layout): back to the protocols, the protocol's name as a chip that opens
 * its actions menu (edit, duplicate, backup, delete), the section, then the
 * read / edit switch and the save state.
 */
export default function StudyDesignerHeader({ onToggleMobile }: { onToggleMobile?: () => void }) {
  const { state, dispatch, t, locale, activeProject } = useStudyDesigner();
  const server = useServerProtocols();
  const readOnly = !!activeProject && server.meta.get(activeProject.id)?.role === "viewer";
  const present = server.present;
  // A protocol this account reads only never opens for editing.
  useEffect(() => {
    if (readOnly && state.editMode) dispatch({ type: "TOGGLE_EDIT_MODE" });
  }, [readOnly, state.editMode, dispatch]);

  const currentSection = templateSection(protocolTemplate(activeProject), state.activeSectionId, t, locale);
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
      <div className="flex min-w-0 items-center gap-1.5 max-sm:invisible">
        {SectionIcon && <SectionIcon className={cn("size-3.5 shrink-0", currentSection?.hue.text)} />}
        <h1 className="truncate text-[13px] font-medium text-foreground">{currentSection?.label ?? ""}</h1>
      </div>

      {/* Read / edit, beside the page it applies to. Changes are saved as they are made: no "saved" mark.
          A protocol this account only reads (server mode) has no edit. */}
      {readOnly ? (
        <Badge variant="secondary" className="shrink-0 text-[11px]">{t("sd.members.readOnly")}</Badge>
      ) : (
      <button
        type="button"
        onClick={() => dispatch({ type: "TOGGLE_EDIT_MODE" })}
        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
          state.editMode
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        }`}
        title={state.editMode ? t("sd.viewMode") : t("sd.editMode")}
      >
        {state.editMode ? <Eye className="size-3" /> : <Pencil className="size-3" />}
        <span className="hidden sm:inline">{state.editMode ? t("sd.view") : t("sd.edit")}</span>
      </button>
      )}
      <div className="flex-1" />
      {present.length > 0 && <PresentBadge names={present.map((p) => p.displayName)} t={t} />}
    </>
  );
}
