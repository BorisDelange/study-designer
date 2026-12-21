import { getStudyDesignerLabels } from "@/lib/i18n";
import { StudyDesignerProvider } from "./context/StudyDesignerContext";
import { AttachmentsProvider } from "./context/AttachmentsContext";
import AppContent from "./AppContent";
import StudyDesignerAppErrorBoundary from "./StudyDesignerAppErrorBoundary";
import StudyDesignerAppNotices from "./StudyDesignerAppNotices";

interface StudyDesignerAppProps {
  locale: string;
}

export default function StudyDesignerApp({ locale }: StudyDesignerAppProps) {
  const labels = getStudyDesignerLabels(locale);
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
