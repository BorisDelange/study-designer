import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import StudyDesignerSidebar from "./StudyDesignerSidebar";
import StudyDesignerHeader from "./StudyDesignerHeader";
import StudyDesignerMobileSidebar from "./StudyDesignerMobileSidebar";
import SectionRouter from "./SectionRouter";
import ProjectDashboard from "./ProjectDashboard";
import { cn } from "@/lib/utils";
import { FILL_SECTIONS } from "@/lib/study-designer/sections-config";
import { useAppSidebar } from "@/hooks/use-app-sidebar";
import { HEADER_SLOT_ID, SIDEBAR_SLOT_ID, isRail, setSidebarState } from "@/lib/app-sidebar-store";

/**
 * The protocol app inside the page's layout (BaseLayout): the dashboard, or an open
 * protocol. An open protocol takes over the app sidebar (its sections, rendered into
 * the sidebar's slot) and the header (its breadcrumb and actions), as a project
 * does in Linkr.
 */
export default function AppContent({ locale }: { locale: string }) {
  const { state, dispatch, t, hydrated } = useStudyDesigner();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebar = useAppSidebar();
  const inProject = hydrated && state.view !== "dashboard";

  useEffect(() => {
    setSidebarState({ mode: inProject ? "project" : "app" });
  }, [inProject]);

  // Nothing until the saved protocols are loaded: the server-rendered state is empty,
  // and showing it would flash an empty dashboard before a protocol URL opens.
  if (!hydrated) return null;

  if (state.view === "dashboard") {
    return <ProjectDashboard locale={locale} />;
  }

  const isFullHeight = state.activeSectionId === "scripts";
  // Sections whose editor takes the whole height of the page while editing.
  const fills = state.editMode && FILL_SECTIONS.has(state.activeSectionId);
  const rail = isRail(sidebar.width);
  // The slots are found once their islands are on the page: the sidebar's only after
  // it has hydrated, so React never hydrates over what the portal put there.
  const sidebarSlot = sidebar.ready ? document.getElementById(SIDEBAR_SLOT_ID) : null;
  const headerSlot = document.getElementById(HEADER_SLOT_ID);

  return (
    <>
      {sidebarSlot &&
        createPortal(
          <div className="flex min-h-0 flex-1 flex-col">
            {!rail && (
              <button
                type="button"
                onClick={() => dispatch({ type: "SET_VIEW", view: "dashboard" })}
                className="mx-3 mb-1 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ArrowLeft size={12} />
                {t("sd.dashboard.backToDashboard")}
              </button>
            )}
            <StudyDesignerSidebar collapsed={rail} />
          </div>,
          sidebarSlot,
        )}
      {headerSlot && createPortal(<StudyDesignerHeader onToggleMobile={() => setMobileOpen((v) => !v)} />, headerSlot)}

      <StudyDesignerMobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className={cn("flex-1", isFullHeight ? "min-h-0 overflow-hidden" : "flex flex-col overflow-y-auto px-4 py-6 lg:px-8")}>
        {isFullHeight ? (
          <SectionRouter locale={locale} />
        ) : (
          <div className={cn("mx-auto w-full max-w-5xl", fills && "flex flex-1 flex-col")}>
            <SectionRouter locale={locale} />
          </div>
        )}
      </div>
    </>
  );
}
