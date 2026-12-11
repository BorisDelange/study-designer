import { TooltipProvider } from "@/components/ui/tooltip";
import { useLocation } from "@/hooks/use-location";
import { VocabLabelsProvider } from "./labels";
import { sectionOf } from "./vocab-routes";
import VocabulariesHome from "./VocabulariesHome";
import VocabularySection from "./VocabularySection";

interface VocabulariesAppProps {
  labels: Record<string, string>;
  locale: string;
}

/**
 * The Vocabularies page (Linkr's model): a landing with one card per kind of
 * terminology, OHDSI vocabularies and data dictionaries, each opening a section
 * with a browse tab and a manage tab. The section is `?section=`, the tab `?tab=`.
 * Everything it holds lives in this browser's IndexedDB (`vocab-db.ts`).
 */
export default function VocabulariesApp({ labels, locale }: VocabulariesAppProps) {
  const section = sectionOf(useLocation());
  return (
    <VocabLabelsProvider labels={labels} locale={locale}>
      <TooltipProvider>
        {section === "home" ? <VocabulariesHome /> : <VocabularySection key={section} section={section} />}
      </TooltipProvider>
    </VocabLabelsProvider>
  );
}
