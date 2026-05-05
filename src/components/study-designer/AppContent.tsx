import { useState } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import StudyDesignerSidebar from "./StudyDesignerSidebar";
import StudyDesignerHeader from "./StudyDesignerHeader";
import StudyDesignerMobileSidebar from "./StudyDesignerMobileSidebar";
import SectionRouter from "./SectionRouter";
import ProjectDashboard from "./ProjectDashboard";
import { cn } from "@/lib/utils";

export default function AppContent({ locale }: { locale: string }) {
  const { state } = useStudyDesigner();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (state.view === "dashboard") {
    return <ProjectDashboard locale={locale} />;
  }

  const isFullHeight = state.activeSectionId === "scripts";

  return (
    <div className="flex h-full overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 border-r border-border bg-card overflow-y-auto">
        <StudyDesignerSidebar />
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
        <main className={cn("flex-1", isFullHeight ? "overflow-hidden" : "overflow-y-auto px-4 py-6 lg:px-8")}>
          {isFullHeight ? (
            <SectionRouter locale={locale} />
          ) : (
            <div className="mx-auto max-w-5xl">
              <SectionRouter locale={locale} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
