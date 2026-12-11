import { useState } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import StudyDesignerSidebar from "./StudyDesignerSidebar";
import StudyDesignerHeader from "./StudyDesignerHeader";
import StudyDesignerMobileSidebar from "./StudyDesignerMobileSidebar";
import SectionRouter from "./SectionRouter";
import ProjectDashboard from "./ProjectDashboard";
import { cn } from "@/lib/utils";
import { RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS, useResizableSidebar } from "@/hooks/use-resizable-sidebar";
import { FILL_SECTIONS } from "@/lib/study-designer/sections-config";

/** Desktop sidebar widths, in px. Narrower than COLLAPSE_BELOW, it snaps to the icon rail. */
const SIDEBAR_ICON_WIDTH = 52;
const SIDEBAR_DEFAULT_WIDTH = 272;
const SIDEBAR_MAX_WIDTH = 440;
const COLLAPSE_BELOW = 180;

export default function AppContent({ locale }: { locale: string }) {
  const { state, hydrated } = useStudyDesigner();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebar = useResizableSidebar({
    defaultWidth: SIDEBAR_DEFAULT_WIDTH,
    minWidth: SIDEBAR_ICON_WIDTH,
    maxWidth: SIDEBAR_MAX_WIDTH,
    storageKey: "linkr-sd-sidebar-width",
    anchor: "left",
    onResizeEnd: (width) => {
      if (width < COLLAPSE_BELOW) sidebar.setWidth(SIDEBAR_ICON_WIDTH);
      else setExpandedWidth(width);
    },
  });
  // Width to come back to when the rail is expanded again.
  const [expandedWidth, setExpandedWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const collapsed = sidebar.width < COLLAPSE_BELOW;

  // Nothing until the saved protocols are loaded: the server-rendered state is empty,
  // and showing it would flash an empty dashboard before a protocol URL opens.
  if (!hydrated) return null;

  if (state.view === "dashboard") {
    return <ProjectDashboard locale={locale} />;
  }

  const isFullHeight = state.activeSectionId === "scripts";
  // Sections whose editor takes the whole height of the page while editing.
  const fills = state.editMode && FILL_SECTIONS.has(state.activeSectionId);

  function toggleCollapsed() {
    if (collapsed) {
      sidebar.setWidth(Math.max(expandedWidth, COLLAPSE_BELOW));
    } else {
      setExpandedWidth(sidebar.width);
      sidebar.setWidth(SIDEBAR_ICON_WIDTH);
    }
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Desktop sidebar */}
      <aside
        className="relative hidden shrink-0 border-r border-border bg-card lg:flex"
        // While dragging the panel follows the pointer; released narrow, it snaps to the rail.
        style={{ width: collapsed && !sidebar.resizing ? SIDEBAR_ICON_WIDTH : sidebar.width }}
        data-collapsed={collapsed || undefined}
      >
        <div className="flex min-h-0 w-full overflow-y-auto overflow-x-hidden">
          <StudyDesignerSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
        </div>
        {/* Drag to resize; narrow enough and it becomes the icon rail. A double click
            returns to the default width. */}
        <div
          aria-hidden
          data-testid="sidebar-resize-handle"
          className={cn(RESIZE_HANDLE_CLASS, "left-full", sidebar.resizing && RESIZE_HANDLE_ACTIVE)}
          {...sidebar.handleProps}
          onDoubleClick={() => sidebar.setWidth(SIDEBAR_DEFAULT_WIDTH)}
        />
      </aside>

      {/* Mobile sidebar */}
      <StudyDesignerMobileSidebar
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <StudyDesignerHeader
          onToggleMobile={() => setMobileOpen((v) => !v)}
        />
        <main className={cn("flex-1", isFullHeight ? "overflow-hidden" : "flex flex-col overflow-y-auto px-4 py-6 lg:px-8")}>
          {isFullHeight ? (
            <SectionRouter locale={locale} />
          ) : (
            <div className={cn("mx-auto w-full max-w-5xl", fills && "flex flex-1 flex-col")}>
              <SectionRouter locale={locale} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
