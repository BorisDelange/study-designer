import { useStudyDesigner } from "./context/StudyDesignerContext";
import { SECTIONS } from "@/lib/study-designer/sections-config";
import {
  Menu,
  Check,
  ArrowLeft,
  Pencil,
  Eye,
} from "lucide-react";
import { LUCIDE_ICONS } from "./icons";

export default function StudyDesignerHeader({
  onToggleMobile,
}: {
  onToggleMobile?: () => void;
}) {
  const { state, dispatch, t } = useStudyDesigner();

  const currentSection = SECTIONS.find(
    (s) => s.id === state.activeSectionId,
  );
  const SectionIcon = currentSection
    ? LUCIDE_ICONS[currentSection.icon]
    : null;

  return (
    <div className="flex items-center gap-3 border-b border-border bg-background px-4 py-2.5 lg:px-6 shrink-0">
      {/* Back to dashboard */}
      <button
        onClick={() => dispatch({ type: "SET_VIEW", view: "dashboard" })}
        className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        title={t("sd.dashboard.backToDashboard")}
      >
        <ArrowLeft className="h-4 w-4" />
      </button>

      {/* Mobile menu toggle */}
      <button
        onClick={onToggleMobile}
        className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Section breadcrumb */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        {SectionIcon && (
          <SectionIcon className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
        )}
        <h1 className="text-sm font-medium text-foreground truncate">
          {currentSection ? t(currentSection.labelKey) : ""}
        </h1>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1">
        {/* Edit mode toggle */}
        <button
          onClick={() => dispatch({ type: "TOGGLE_EDIT_MODE" })}
          className={`hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
            state.editMode
              ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/30"
              : "text-muted-foreground hover:text-foreground hover:bg-accent"
          }`}
          title={state.editMode ? t("sd.viewMode") : t("sd.editMode")}
        >
          {state.editMode ? (
            <>
              <Eye className="h-3 w-3" />
              {t("sd.view")}
            </>
          ) : (
            <>
              <Pencil className="h-3 w-3" />
              {t("sd.edit")}
            </>
          )}
        </button>

        {/* Mobile edit toggle (icon only) */}
        <button
          onClick={() => dispatch({ type: "TOGGLE_EDIT_MODE" })}
          className="sm:hidden rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          {state.editMode ? <Eye className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
        </button>

        {/* Save indicator */}
        <span className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Check className="h-3 w-3" />
          {t("sd.saved")}
        </span>
      </div>
    </div>
  );
}
