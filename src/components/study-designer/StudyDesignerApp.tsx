import { StudyDesignerProvider } from "./context/StudyDesignerContext";
import { AttachmentsProvider } from "./context/AttachmentsContext";
import AppContent from "./AppContent";
import StudyDesignerAppErrorBoundary from "./StudyDesignerAppErrorBoundary";
import StudyDesignerAppNotices from "./StudyDesignerAppNotices";

interface StudyDesignerAppProps {
  labels: Record<string, string>;
  locale: string;
}

export default function StudyDesignerApp({
  labels,
  locale,
}: StudyDesignerAppProps) {
  return (
    <StudyDesignerAppErrorBoundary t={(key) => labels[key] || key}>
      <StudyDesignerProvider labels={labels} locale={locale}>
        <AttachmentsProvider>
          <StudyDesignerAppNotices />
          <AppContent locale={locale} />
        </AttachmentsProvider>
      </StudyDesignerProvider>
    </StudyDesignerAppErrorBoundary>
  );
}
