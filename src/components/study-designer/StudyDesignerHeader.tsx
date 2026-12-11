import { ArrowLeft, Check, ClipboardList, Eye, Menu, Pencil } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { SECTIONS } from "@/lib/study-designer/sections-config";
import { projectDisplayName as displayName } from "@/lib/study-designer/project-names";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { LUCIDE_ICONS } from "./icons";

/**
 * The open protocol's part of the page header (rendered into the header's slot,
 * Linkr's layout): back to the protocols, the protocol's name as a chip, the
 * section, then the read / edit switch and the save state.
 */
export default function StudyDesignerHeader({ onToggleMobile }: { onToggleMobile?: () => void }) {
  const { state, dispatch, t, activeProject } = useStudyDesigner();

  const currentSection = SECTIONS.find((s) => s.id === state.activeSectionId);
  const SectionIcon = currentSection ? LUCIDE_ICONS[currentSection.icon] : null;
  const name = activeProject ? displayName(activeProject, t("sd.project.untitled")) : "";

  return (
    <>
      <button
        type="button"
        onClick={() => dispatch({ type: "SET_VIEW", view: "dashboard" })}
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        title={t("sd.dashboard.backToDashboard")}
        aria-label={t("sd.dashboard.backToDashboard")}
      >
        <ArrowLeft size={15} />
      </button>

      <button
        type="button"
        onClick={onToggleMobile}
        aria-label={t("sd.nav.menu")}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
      >
        <Menu size={16} />
      </button>

      {name && (
        <>
          <Badge
            variant="outline"
            className="hidden max-w-48 translate-y-px gap-1 truncate border-border bg-muted py-0 text-xs text-foreground/80 sm:inline-flex"
            title={name}
          >
            <ClipboardList size={10} className="shrink-0 text-muted-foreground" />
            <span className="truncate">{name}</span>
          </Badge>
          <Separator orientation="vertical" className="hidden !h-4 sm:block" />
        </>
      )}

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {SectionIcon && <SectionIcon className="size-3.5 shrink-0 text-violet-600 dark:text-violet-400" />}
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
