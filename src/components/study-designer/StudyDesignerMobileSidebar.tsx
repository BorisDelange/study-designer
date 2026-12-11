import { useEffect } from "react";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { SidebarToggleButton } from "@/components/layout/sidebar-parts";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import StudyDesignerSidebar from "./StudyDesignerSidebar";

/**
 * The protocol's sidebar on small screens, sliding in from the left. Its top is the
 * desktop sidebar's (logo, name, Linkr's `PanelLeft` toggle, which closes it), as
 * Linkr's sidebar does in its mobile sheet.
 */
export default function StudyDesignerMobileSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useStudyDesigner();

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div
        data-testid="mobile-sidebar"
        className="absolute bottom-0 left-0 top-0 flex w-72 flex-col border-r border-border bg-sidebar text-sidebar-foreground shadow-xl animate-in slide-in-from-left duration-200"
      >
        <div className="flex h-12 shrink-0 items-center justify-between px-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <LinkrLogo size={28} />
            <span className="truncate text-[15px] font-semibold text-sidebar-foreground">Study Designer</span>
          </span>
          <SidebarToggleButton onClick={onClose} aria-label={t("sd.sidebar.collapse")} />
        </div>
        <StudyDesignerSidebar onNavigate={onClose} />
      </div>
    </div>
  );
}
