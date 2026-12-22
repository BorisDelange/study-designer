import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import StudyDesignerSidebar from "./StudyDesignerSidebar";
import StudyDesignerHeader from "./StudyDesignerHeader";
import StudyDesignerMobileSidebar from "./StudyDesignerMobileSidebar";
import SectionRouter from "./SectionRouter";
import ProjectDashboard from "./ProjectDashboard";
import { cn } from "@/lib/utils";
import { isWidePage } from "@/lib/study-designer/sections-config";
import { fieldsPage, pageWholeBlock, protocolTemplate } from "@/lib/study-designer/protocol-template";
import { useAppSidebar } from "@/hooks/use-app-sidebar";
import { HEADER_SLOT_ID, SIDEBAR_SLOT_ID, isRail, setSidebarState } from "@/lib/app-sidebar-store";

/**
 * The protocol app inside the page's layout (BaseLayout): the dashboard, or an open
 * protocol. An open protocol takes over the app sidebar (its sections, rendered into
 * the sidebar's slot) and the header (its breadcrumb and actions), as a project
 * does in Linkr.
 */
export default function AppContent({ locale }: { locale: string }) {
  const { state, hydrated, activeProject } = useStudyDesigner();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebar = useAppSidebar();
  const inProject = hydrated && state.view !== "dashboard";

  useEffect(() => {
    setSidebarState({ mode: inProject ? "project" : "app" });
  }, [inProject]);
  // Another page of the site opens: the sidebar shows the site's pages again.
  useEffect(() => () => setSidebarState({ mode: "app" }), []);

  // Loaded, the protocol (or the dashboard) shows: the site's page list may show again (hidden
  // while a protocol's address opens, BaseLayout), once the sidebar has taken its mode.
  useEffect(() => {
    if (!hydrated) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.removeAttribute("data-sd-opening")));
    return () => cancelAnimationFrame(id);
  }, [hydrated]);

  // Nothing until the saved protocols are loaded: the server-rendered state is empty,
  // and showing it would flash an empty dashboard before a protocol URL opens.
  if (!hydrated) return null;

  if (state.view === "dashboard") {
    return <ProjectDashboard locale={locale} />;
  }

  // The scripts' editor takes the window's height; a page's long texts fill it while editing.
  const page = activeProject ? fieldsPage(protocolTemplate(activeProject), state.activeSectionId) : undefined;
  const isFullHeight = !!page && pageWholeBlock(page) === "scripts";
  const fills = state.editMode;
  // The Summary: the page's whole width and height, as a Linkr project's.
  const wide = isWidePage(state.activeSectionId);
  const rail = isRail(sidebar.width);
  // The slots are found once the frame is on the page: the sidebar's only after it has
  // hydrated, so React never hydrates over what the portal put there.
  const sidebarSlot = sidebar.ready ? document.getElementById(SIDEBAR_SLOT_ID) : null;
  const headerSlot = document.getElementById(HEADER_SLOT_ID);

  return (
    <>
      {sidebarSlot && createPortal(<StudyDesignerSidebar collapsed={rail} />, sidebarSlot)}
      {headerSlot && createPortal(<StudyDesignerHeader onToggleMobile={() => setMobileOpen((v) => !v)} />, headerSlot)}

      <StudyDesignerMobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div
        className={cn(
          "flex-1",
          isFullHeight
            ? "min-h-0 overflow-hidden"
            : // The Summary keeps Linkr's margins: 24px at the sides and on top, 8px above the footer.
              cn("flex flex-col overflow-y-auto", wide ? "px-6 pt-6 pb-2" : "px-4 py-6 lg:px-8"),
        )}
      >
        {isFullHeight ? (
          <SectionRouter locale={locale} />
        ) : (
          <div className={cn("mx-auto w-full", wide ? "flex min-h-0 flex-1 flex-col" : "max-w-5xl", fills && "flex flex-1 flex-col")}>
            <SectionRouter locale={locale} />
          </div>
        )}
      </div>
    </>
  );
}
