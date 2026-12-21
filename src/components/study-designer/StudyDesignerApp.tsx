import { getStudyDesignerLabels } from "@/lib/i18n";
import { StudyDesignerProvider } from "./context/StudyDesignerContext";
import { AttachmentsProvider } from "./context/AttachmentsContext";
import AppContent from "./AppContent";

interface StudyDesignerAppProps {
  locale: string;
}

export default function StudyDesignerApp({ locale }: StudyDesignerAppProps) {
  const labels = getStudyDesignerLabels(locale);
  return (
    <StudyDesignerProvider labels={labels} locale={locale}>
      <AttachmentsProvider>
        <AppContent locale={locale} />
      </AttachmentsProvider>
    </StudyDesignerProvider>
  );
}
