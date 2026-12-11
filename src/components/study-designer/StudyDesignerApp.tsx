import { StudyDesignerProvider } from "./context/StudyDesignerContext";
import { AttachmentsProvider } from "./context/AttachmentsContext";
import AppContent from "./AppContent";

interface StudyDesignerAppProps {
  labels: Record<string, string>;
  locale: string;
}

export default function StudyDesignerApp({
  labels,
  locale,
}: StudyDesignerAppProps) {
  return (
    <StudyDesignerProvider labels={labels} locale={locale}>
      <AttachmentsProvider>
        <AppContent locale={locale} />
      </AttachmentsProvider>
    </StudyDesignerProvider>
  );
}
